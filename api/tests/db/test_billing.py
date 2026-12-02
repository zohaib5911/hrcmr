"""T16.1: Stripe Checkout and the webhook, with Stripe replaced by a fake transport.

The webhook checks Stripe's signature on the raw body, applies each event id once (a replay changes
nothing), starts the annual plan from the live subscription and the 10-year plan from the payment,
and ends a refunded 10-year plan. Only a role with billing.manage may start Checkout.
"""

from __future__ import annotations

import asyncio
import json
import time
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import parse_qsl

import httpx
import pytest
from pydantic import SecretStr
from sqlalchemy import column, table, text, update

from app.core.config import AppEnv
from app.integrations.stripe import Stripe, sign
from app.modules.billing.plans import PLAN_KEYS
from tests.db.test_careers import anonymous
from tests.db.test_employee_documents import _keys as _keys
from tests.db.test_employee_documents import rig as rig
from tests.db.test_exports import step_up

API = "/api/v1"
WEBHOOK_SECRET = "whsec_test"
START = 1_793_000_000  # 2026-10-26
END = START + 365 * 86400


class FakeStripe:
    """Answers the calls the app makes, and keeps every request it was sent."""

    def __init__(self) -> None:
        self.requests: list[httpx.Request] = []
        self.subscription: dict[str, Any] = {
            "id": "sub_1",
            "object": "subscription",
            "status": "active",
            "customer": "cus_1",
            "start_date": START,
            "cancel_at": None,
            "cancel_at_period_end": False,
            "latest_invoice": "in_1",
            "items": {
                "data": [
                    {
                        "price": {"id": "price_annual"},
                        "current_period_start": START,
                        "current_period_end": END,
                    }
                ]
            },
        }
        self.customer_company = ""
        self.checkout_status: dict[str, str] = {}
        self.checkout_operations: dict[str, str] = {}
        self.lose_checkout_response = False
        self.fail_cancel = False  # makes the immediate cancel (DELETE) refuse
        self.payment_intents: dict[str, dict[str, Any]] = {}

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        path = request.url.path
        if path == "/v1/customers":
            return httpx.Response(200, json={"id": "cus_1"})
        if path == "/v1/checkout/sessions":
            key = request.headers["Idempotency-Key"]
            ident = self.checkout_operations.setdefault(
                key, f"cs_{len(self.checkout_operations) + 1}"
            )
            self.checkout_status.setdefault(ident, "open")
            if self.lose_checkout_response:
                return httpx.Response(503)
            return self.checkout(ident)
        if path.startswith("/v1/checkout/sessions/"):
            ident = path.split("/")[4]
            if path.endswith("/expire"):
                self.checkout_status[ident] = "expired"
            return self.checkout(ident)
        if path == "/v1/billing_portal/sessions":
            return httpx.Response(200, json={"url": "https://billing.stripe.com/p"})
        if path == "/v1/subscriptions/sub_1" and request.method == "POST":  # cancel at period end
            end = self.subscription["items"]["data"][0]["current_period_end"]
            self.subscription |= {"cancel_at_period_end": True, "cancel_at": end}
            return httpx.Response(200, json=self.subscription)
        if path == "/v1/subscriptions/sub_1" and request.method == "DELETE":  # cancel now
            if self.fail_cancel:
                return httpx.Response(400, json={"error": {"message": "refused"}})
            self.subscription |= {"status": "canceled", "ended_at": int(time.time())}
            return httpx.Response(200, json=self.subscription)
        if path == "/v1/subscriptions/sub_1":
            return httpx.Response(200, json=self.subscription)
        if path == "/v1/invoices/in_1":
            return httpx.Response(200, json={"id": "in_1", "payment_intent": "pi_annual_1"})
        if path == "/v1/refunds":
            return httpx.Response(
                200, json={"id": "re_1", "object": "refund", "status": "succeeded"}
            )
        if path.startswith("/v1/payment_intents/"):
            ident = path.split("/")[3]
            if ident in self.payment_intents:
                return httpx.Response(200, json={"id": ident} | self.payment_intents[ident])
        if path == "/v1/customers/cus_1":
            return httpx.Response(200, json={"id": "cus_1", "metadata": self.customer_company})
        return httpx.Response(404, json={})

    def checkout(self, ident: str) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "id": ident,
                "url": "https://checkout.stripe.com/c",
                "status": self.checkout_status[ident],
            },
        )


@pytest.fixture(autouse=True)
async def free(rig: dict[str, Any]) -> None:
    """Both companies start on the free plan, as a new sign-up does."""
    async with rig["owner"].begin() as c:
        await c.execute(text("update companies set plan = 'free', subscription_status = null"))


@pytest.fixture
def fake(rig: dict[str, Any]) -> FakeStripe:
    fake = FakeStripe()
    rig["app"].state.stripe = Stripe(
        SecretStr("rk_test_x"),
        SecretStr(WEBHOOK_SECRET),
        {
            **{key: f"price_{key}" for key in PLAN_KEYS},
            "premium_1y": "price_annual",
            "premium_3y_once": "price_ten_year",
        },
        client=httpx.AsyncClient(transport=httpx.MockTransport(fake)),
    )
    return fake


def _event(event_id: str, kind: str, obj: dict[str, Any]) -> dict[str, Any]:
    return {"id": event_id, "type": kind, "created": START, "data": {"object": obj}}


async def _deliver(
    rig: dict[str, Any], event: dict[str, Any], secret: str = WEBHOOK_SECRET
) -> httpx.Response:
    body = json.dumps(event).encode()
    stripe = anonymous(rig)
    stripe.cookies.clear()  # Stripe has no browser: no cookie and no CSRF header
    stripe.headers.pop("X-CSRF-Token", None)
    async with stripe:
        return await stripe.post(
            f"{API}/webhooks/stripe",
            content=body,
            headers={
                "Stripe-Signature": sign(body, secret, int(time.time())),
                "Content-Type": "application/json",
            },
        )


async def _company(rig: dict[str, Any]) -> dict[str, Any]:
    async with rig["owner"].connect() as c:
        row = (
            await c.execute(
                text(
                    "select plan, subscription_status, subscription_started_at, "
                    "subscription_ends_at, cooling_off_ends_at, stripe_customer_id, "
                    "stripe_subscription_id from companies where id = :c"
                ),
                {"c": rig["a"]},
            )
        ).one()
    return dict(row._mapping)


async def _count(rig: dict[str, Any], sql: str) -> int:
    async with rig["owner"].connect() as c:
        return int((await c.execute(text(sql), {"c": rig["a"]})).scalar_one())


async def _clear_events(rig: dict[str, Any]) -> None:
    async with rig["owner"].begin() as c:
        await c.execute(text("truncate stripe_events"))


async def test_checkout_makes_one_customer_and_a_session_for_the_plan(
    rig: dict[str, Any], fake: FakeStripe
) -> None:
    hr = await rig["person"]("hr_admin", rig["a"])
    refused = await hr.post(f"{API}/billing/checkout-session", json={"plan": "premium_1y"})
    assert refused.status_code == 403

    admin = await rig["person"]("company_admin", rig["a"])
    await step_up(rig, admin)
    made = await admin.post(f"{API}/billing/checkout-session", json={"plan": "premium_1y"})
    assert made.status_code == 200, made.text
    assert made.json() == {"url": "https://checkout.stripe.com/c"}
    customer, session = fake.requests
    assert customer.headers["Idempotency-Key"] == f"customer-{rig['a']}"
    form = dict(parse_qsl(session.content.decode()))
    assert form["mode"] == "subscription"
    assert form["line_items[0][price]"] == "price_annual"
    assert form["client_reference_id"] == str(rig["a"])
    assert form["subscription_data[metadata][company_id]"] == str(rig["a"])
    assert form["success_url"] == "http://localhost:3000/company/billing?checkout=success"
    assert session.headers["Idempotency-Key"].startswith(f"checkout-{rig['a']}-")
    assert (await _company(rig))["stripe_customer_id"] == "cus_1"

    again = await admin.post(f"{API}/billing/checkout-session", json={"plan": "premium_3y_once"})
    assert again.status_code == 200
    assert [r.url.path for r in fake.requests[2:]] == [
        "/v1/checkout/sessions/cs_1",
        "/v1/checkout/sessions/cs_1/expire",
        "/v1/checkout/sessions",
    ]
    assert fake.checkout_status == {"cs_1": "expired", "cs_2": "open"}
    assert (
        await _count(
            rig,
            "select count(*) from audit_events where company_id = :c "
            "and action = 'billing.checkout_started'",
        )
        == 2
    )
    portal = await admin.post(f"{API}/billing/portal-session")
    assert portal.json() == {"url": "https://billing.stripe.com/p"}


async def test_concurrent_checkout_reuses_one_open_session(
    rig: dict[str, Any], fake: FakeStripe
) -> None:
    admins = [await rig["person"]("company_admin", rig["a"]) for _ in range(2)]
    for admin in admins:
        await step_up(rig, admin)
    url = f"{API}/billing/checkout-session"
    results = await asyncio.gather(
        *(admin.post(url, json={"plan": "premium_1y"}) for admin in admins)
    )
    assert [result.status_code for result in results] == [200, 200]
    assert len(fake.checkout_operations) == 1
    fake.checkout_status["cs_1"] = "complete"
    blocked = await admins[0].post(url, json={"plan": "premium_3y_once"})
    assert blocked.status_code == 409
    assert blocked.json()["error"]["code"] == "CHECKOUT_PENDING"
    assert len(fake.checkout_operations) == 1


async def test_checkout_timeout_retries_same_reservation(
    rig: dict[str, Any], fake: FakeStripe
) -> None:
    admin = await rig["person"]("company_admin", rig["a"])
    await step_up(rig, admin)
    url = f"{API}/billing/checkout-session"
    fake.lose_checkout_response = True
    assert (await admin.post(url, json={"plan": "premium_1y"})).status_code == 502
    fake.lose_checkout_response = False
    assert (await admin.post(url, json={"plan": "premium_1y"})).status_code == 200
    assert len(fake.checkout_operations) == 1


async def test_refund_before_checkout_never_grants_entitlement(
    rig: dict[str, Any], fake: FakeStripe
) -> None:
    await _clear_events(rig)
    payment = {
        "customer": "cus_1",
        "payment_intent": "pi_refunded_first",
        "metadata": {"company_id": str(rig["a"])},
    }
    refunded = _event("evt_refunded_first", "charge.refunded", {**payment, "refunded": True})
    completed = _event(
        "evt_paid_after_refund",
        "checkout.session.completed",
        {
            **payment,
            "object": "checkout.session",
            "mode": "payment",
            "payment_status": "paid",
        },
    )
    for event in (refunded, completed, refunded):
        assert (await _deliver(rig, event)).status_code == 200
        assert (await _company(rig))["plan"] == "free"


async def test_payments_not_set_up_say_so_when_deployed(rig: dict[str, Any]) -> None:
    """Staging and production refuse to start without Stripe; if Stripe were still missing, buying
    must fail, never switch a plan on for free."""
    rig["app"].state.stripe = Stripe(None, None, dict.fromkeys(PLAN_KEYS))
    settings = rig["app"].state.settings
    rig["app"].state.settings = settings.model_copy(update={"app_env": AppEnv.PRODUCTION})
    try:
        admin = await rig["person"]("company_admin", rig["a"])
        await step_up(rig, admin)
        response = await admin.post(f"{API}/billing/checkout-session", json={"plan": "premium_1y"})
        assert response.status_code == 503
        billing = (await admin.get(f"{API}/billing/subscription")).json()
        assert billing["payments_enabled"] is False
        assert billing["simulated_checkout"] is False
        assert (await _company(rig))["plan"] == "free"
        assert (await _deliver(rig, _event("evt_x", "invoice.paid", {}))).status_code == 503
    finally:
        rig["app"].state.settings = settings


async def test_without_stripe_on_a_development_machine_buying_switches_the_plan_on(
    rig: dict[str, Any],
) -> None:
    rig["app"].state.stripe = Stripe(None, None, dict.fromkeys(PLAN_KEYS))
    admin = await rig["person"]("company_admin", rig["a"])
    await step_up(rig, admin)
    assert (await admin.get(f"{API}/billing/subscription")).json()["simulated_checkout"] is True
    response = await admin.post(f"{API}/billing/checkout-session", json={"plan": "basic_monthly"})
    assert response.status_code == 200
    assert response.json()["url"] == "/company/billing?checkout=success"
    billing = (await admin.get(f"{API}/billing/subscription")).json()
    assert (billing["plan"], billing["tier"], billing["renews"]) == ("basic_monthly", "basic", True)
    again = await admin.post(f"{API}/billing/checkout-session", json={"plan": "premium_monthly"})
    assert again.status_code == 409  # one live plan at a time, as with Stripe


async def test_a_bad_signature_changes_nothing(rig: dict[str, Any], fake: FakeStripe) -> None:
    await _clear_events(rig)
    event = _event(
        "evt_forged",
        "checkout.session.completed",
        {
            "object": "checkout.session",
            "mode": "payment",
            "payment_status": "paid",
            "payment_intent": "pi_1",
            "client_reference_id": str(rig["a"]),
            "metadata": {"company_id": str(rig["a"]), "plan": "premium_3y_once"},
        },
    )
    response = await _deliver(rig, event, secret="whsec_attacker")
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "WEBHOOK_SIGNATURE_INVALID"
    assert (await _company(rig))["plan"] == "free"
    assert await _count(rig, "select count(*) from stripe_events") == 0


async def test_the_annual_plan_starts_from_the_live_subscription_and_a_replay_does_nothing(
    rig: dict[str, Any], fake: FakeStripe
) -> None:
    await _clear_events(rig)
    completed = _event(
        "evt_annual",
        "checkout.session.completed",
        {
            "object": "checkout.session",
            "mode": "subscription",
            "payment_status": "paid",
            "subscription": "sub_1",
            "customer": "cus_1",
            "client_reference_id": str(rig["a"]),
            "metadata": {"company_id": str(rig["a"]), "plan": "premium_1y"},
        },
    )
    assert (await _deliver(rig, completed)).status_code == 200
    company = await _company(rig)
    started = datetime.fromtimestamp(START, UTC)
    assert company["plan"] == "premium_1y"
    assert company["subscription_status"] == "active"
    assert company["subscription_started_at"] == started
    assert company["subscription_ends_at"] == datetime.fromtimestamp(END, UTC)
    assert company["cooling_off_ends_at"] is None  # no money-back window on new purchases
    assert company["stripe_subscription_id"] == "sub_1"
    audit = "select count(*) from audit_events where company_id = :c and action like 'billing.%'"
    events = await _count(rig, audit)

    replay = await _deliver(rig, completed)
    assert replay.status_code == 200
    assert await _count(rig, audit) == events
    assert await _count(rig, "select count(*) from stripe_events") == 1
    assert await _count(rig, "select count(*) from subscriptions where company_id = :c") == 1

    # A failed renewal: the invoice names no company, so the customer's metadata is asked.
    fake.customer_company = ""
    fake.subscription["status"] = "past_due"
    failed = _event(
        "evt_failed",
        "invoice.payment_failed",
        {"object": "invoice", "customer": "cus_1", "subscription": "sub_1", "metadata": {}},
    )
    fake.customer_company = {"company_id": str(rig["a"])}  # type: ignore[assignment]
    assert (await _deliver(rig, failed)).status_code == 200
    assert (await _company(rig))["subscription_status"] == "past_due"

    fake.subscription |= {"status": "canceled", "ended_at": END}
    deleted = _event(
        "evt_deleted",
        "customer.subscription.deleted",
        {
            "id": "sub_1",
            "object": "subscription",
            "customer": "cus_1",
            "metadata": {"company_id": str(rig["a"])},
        },
    )
    assert (await _deliver(rig, deleted)).status_code == 200
    company = await _company(rig)
    assert (company["plan"], company["subscription_status"]) == ("free", "canceled")


async def test_the_ten_year_plan_starts_from_the_payment_and_ends_on_a_full_refund(
    rig: dict[str, Any], fake: FakeStripe
) -> None:
    await _clear_events(rig)
    paid = _event(
        "evt_ten",
        "checkout.session.completed",
        {
            "object": "checkout.session",
            "mode": "payment",
            "payment_status": "paid",
            "payment_intent": "pi_1",
            "customer": "cus_1",
            "client_reference_id": str(rig["a"]),
            "metadata": {"company_id": str(rig["a"]), "plan": "premium_3y_once"},
        },
    )
    assert (await _deliver(rig, paid)).status_code == 200
    company = await _company(rig)
    started = datetime.fromtimestamp(START, UTC)
    assert company["plan"] == "premium_3y_once"
    assert company["subscription_ends_at"] == started.replace(year=started.year + 3)
    assert company["cooling_off_ends_at"] is None  # no money-back window on new purchases

    admin = await rig["person"]("company_admin", rig["a"])
    await step_up(rig, admin)
    shown = (await admin.get(f"{API}/billing/subscription")).json()
    assert (shown["plan"], shown["payments_enabled"], shown["has_billing_account"]) == (
        "premium_3y_once",
        True,
        True,
    )
    refused = await admin.post(f"{API}/billing/checkout-session", json={"plan": "premium_1y"})
    assert refused.status_code == 409

    partial = _event(
        "evt_partial",
        "charge.refunded",
        {
            "object": "charge",
            "refunded": False,
            "payment_intent": "pi_1",
            "customer": "cus_1",
            "metadata": {"company_id": str(rig["a"])},
        },
    )
    assert (await _deliver(rig, partial)).status_code == 200
    assert (await _company(rig))["plan"] == "premium_3y_once"
    refund = _event(
        "evt_refund",
        "charge.refunded",
        {
            "object": "charge",
            "refunded": True,
            "payment_intent": "pi_1",
            "customer": "cus_1",
            "metadata": {"company_id": str(rig["a"])},
        },
    )
    assert (await _deliver(rig, refund)).status_code == 200
    company = await _company(rig)
    assert (company["plan"], company["subscription_status"]) == ("free", "refunded")
    # Company b was never touched.
    async with rig["owner"].connect() as c:
        other = (
            await c.execute(text("select plan from companies where id = :b"), {"b": rig["b"]})
        ).scalar_one()
    assert other == "free"


async def test_an_event_for_another_customer_is_ignored(
    rig: dict[str, Any], fake: FakeStripe
) -> None:
    await _clear_events(rig)
    async with rig["owner"].begin() as c:
        await c.execute(
            text("update companies set stripe_customer_id = 'cus_mine' where id = :c"),
            {"c": rig["a"]},
        )
    stray = _event(
        "evt_stray",
        "checkout.session.completed",
        {
            "object": "checkout.session",
            "mode": "payment",
            "payment_status": "paid",
            "payment_intent": "pi_9",
            "customer": "cus_someone_else",
            "metadata": {"company_id": str(rig["a"]), "plan": "premium_3y_once"},
        },
    )
    assert (await _deliver(rig, stray)).status_code == 200
    assert (await _company(rig))["plan"] == "free"


async def _set_plan(rig: dict[str, Any], **values: Any) -> None:
    companies = table("companies", column("id"), *(column(name) for name in values))
    async with rig["owner"].begin() as c:
        await c.execute(update(companies).where(companies.c.id == rig["a"]).values(**values))


async def test_a_free_or_lapsed_company_is_read_only_but_can_pay_and_keep_its_profile(
    rig: dict[str, Any], fake: FakeStripe
) -> None:
    admin = await rig["person"]("company_admin", rig["a"])
    await step_up(rig, admin)
    assert (await admin.get(f"{API}/company")).status_code == 200
    refused = await admin.post(f"{API}/departments", json={"name": "Sales"})
    assert refused.status_code == 402
    assert refused.json()["error"]["code"] == "PLAN_REQUIRED"
    # Billing, the company profile and reads made by POST are not gated.
    assert (await admin.patch(f"{API}/company", json={"trading_name": "Co"})).status_code == 200
    assert (await admin.post(f"{API}/notifications/read-all")).status_code != 402
    assert (
        await admin.post(f"{API}/billing/checkout-session", json={"plan": "premium_1y"})
    ).status_code == 200

    now = datetime.now(UTC)
    await _set_plan(rig, plan="premium_1y", subscription_status="active")
    assert (await admin.post(f"{API}/departments", json={"name": "Sales"})).status_code == 201
    # A failed renewal keeps working through the grace period, then is read-only.
    await _set_plan(
        rig, subscription_status="past_due", payment_grace_ends_at=now + timedelta(days=1)
    )
    assert (await admin.post(f"{API}/departments", json={"name": "Ops"})).status_code == 201
    await _set_plan(rig, payment_grace_ends_at=now - timedelta(minutes=1))
    assert (await admin.post(f"{API}/departments", json={"name": "HR"})).status_code == 402
    await _set_plan(rig, subscription_status="canceled", plan="free")
    assert (await admin.post(f"{API}/departments", json={"name": "HR"})).status_code == 402
    # A 10-year plan works until its end date.
    await _set_plan(
        rig,
        plan="premium_3y_once",
        subscription_status="active",
        subscription_ends_at=now + timedelta(days=1),
    )
    assert (await admin.post(f"{API}/departments", json={"name": "HR"})).status_code == 201
    await _set_plan(rig, subscription_ends_at=now - timedelta(days=1))
    assert (await admin.post(f"{API}/departments", json={"name": "IT"})).status_code == 402


async def test_a_failed_renewal_starts_seven_days_of_grace_once_and_tells_the_admins(
    rig: dict[str, Any], fake: FakeStripe
) -> None:
    await _clear_events(rig)
    admin = await rig["person"]("company_admin", rig["a"])
    await step_up(rig, admin)
    await rig["person"]("hr_admin", rig["a"])  # not told: billing is the company admin's
    await rig["person"]("company_admin", rig["b"])  # another company's admin: not told
    await _set_plan(rig, stripe_customer_id="cus_1")
    metadata = {"company_id": str(rig["a"])}
    fake.subscription["status"] = "past_due"

    def failed(event_id: str) -> dict[str, Any]:
        return _event(
            event_id,
            "invoice.payment_failed",
            {
                "object": "invoice",
                "customer": "cus_1",
                "subscription": "sub_1",
                "subscription_details": {"metadata": metadata},
            },
        )

    assert (await _deliver(rig, failed("evt_fail_1"))).status_code == 200
    company = await _company(rig)
    assert company["subscription_status"] == "past_due"
    async with rig["owner"].connect() as c:
        grace = (
            await c.execute(
                text("select payment_grace_ends_at from companies where id = :c"), {"c": rig["a"]}
            )
        ).scalar_one()
    assert grace == datetime.fromtimestamp(START, UTC) + timedelta(days=7)
    mail = "select count(*) from email_outbox where template = 'payment_failed'"
    notices = "select count(*) from notifications where company_id = :c and kind = 'billing.payment_failed'"
    assert (await _count(rig, mail), await _count(rig, notices)) == (1, 1)

    # Stripe's next retry fails too: the date stays, and nobody is mailed again.
    assert (await _deliver(rig, failed("evt_fail_2"))).status_code == 200
    assert (await _count(rig, mail), await _count(rig, notices)) == (1, 1)

    # The card is fixed: the grace period is over and writes need nothing more.
    fake.subscription["status"] = "active"
    paid = _event(
        "evt_paid",
        "invoice.paid",
        {
            "object": "invoice",
            "customer": "cus_1",
            "subscription": "sub_1",
            "subscription_details": {"metadata": metadata},
        },
    )
    assert (await _deliver(rig, paid)).status_code == 200
    async with rig["owner"].connect() as c:
        grace = (
            await c.execute(
                text("select payment_grace_ends_at from companies where id = :c"), {"c": rig["a"]}
            )
        ).scalar_one()
    assert grace is None
    assert (await admin.post(f"{API}/departments", json={"name": "Sales"})).status_code == 201


# --- T16.3: cancel. Within 14 days of the start: a full refund and the plan ends now. After that an
# annual plan ends at the end of its period, and a 10-year plan (which does not renew) has nothing
# to cancel. The clock is the real one, so each test starts its plan ``days_ago`` days back.


def _ten_year_begun(days_ago: int) -> int:
    return int((datetime.now(UTC) - timedelta(days=days_ago)).timestamp())


async def _start_annual(rig: dict[str, Any], fake: FakeStripe, days_ago: int) -> int:
    """The annual plan, started the way the webhook starts it, ``days_ago`` days back."""
    await _clear_events(rig)
    begin = _ten_year_begun(days_ago)
    period = {
        "price": {"id": "price_annual"},
        "current_period_start": begin,
        "current_period_end": begin + 365 * 86400,
    }
    fake.subscription |= {"start_date": begin, "items": {"data": [period]}}
    completed = _event(
        "evt_start_annual",
        "checkout.session.completed",
        {
            "object": "checkout.session",
            "mode": "subscription",
            "payment_status": "paid",
            "subscription": "sub_1",
            "customer": "cus_1",
            "client_reference_id": str(rig["a"]),
            "metadata": {"company_id": str(rig["a"]), "plan": "premium_1y"},
        },
    )
    assert (await _deliver(rig, completed)).status_code == 200
    fake.requests.clear()
    return begin


async def _start_ten_year(rig: dict[str, Any], fake: FakeStripe, days_ago: int) -> None:
    await _clear_events(rig)
    paid = _event(
        "evt_start_ten",
        "checkout.session.completed",
        {
            "object": "checkout.session",
            "mode": "payment",
            "payment_status": "paid",
            "payment_intent": "pi_1",
            "customer": "cus_1",
            "client_reference_id": str(rig["a"]),
            "metadata": {"company_id": str(rig["a"]), "plan": "premium_3y_once"},
        },
    )
    paid["created"] = _ten_year_begun(days_ago)
    assert (await _deliver(rig, paid)).status_code == 200
    fake.requests.clear()


REFUNDS_AUDIT = (
    "select count(*) from audit_events where company_id = :c and action = 'billing.refunded'"
)
CANCELS_AUDIT = (
    "select count(*) from audit_events where company_id = :c and action = 'billing.cancelled'"
)


@pytest.mark.parametrize("days_ago", [3, 20])  # inside and outside the old 14-day window
async def test_cancel_stops_the_annual_renewal_and_never_asks_stripe_for_a_refund(
    rig: dict[str, Any], fake: FakeStripe, days_ago: int
) -> None:
    admin = await rig["person"]("company_admin", rig["a"])
    await step_up(rig, admin)
    hr = await rig["person"]("hr_admin", rig["a"])
    nothing = await admin.post(f"{API}/billing/cancel")  # on the free plan: no plan to end
    assert (nothing.status_code, nothing.json()["error"]["code"]) == (409, "NO_PLAN_TO_CANCEL")

    begin = await _start_annual(rig, fake, days_ago=days_ago)
    assert (await hr.post(f"{API}/billing/cancel")).status_code == 403  # billing.manage only
    shown = (await admin.get(f"{API}/billing/subscription")).json()
    assert "cooling_off_ends_at" not in shown
    assert "@" in shown["support_email"]

    cancelled = await admin.post(f"{API}/billing/cancel")
    assert cancelled.status_code == 200, cancelled.text
    body = cancelled.json()
    assert "refunded" not in body
    ends_at = datetime.fromtimestamp(begin + 365 * 86400, UTC)
    assert datetime.fromisoformat(body["ends_at"]) == ends_at
    assert [(r.method, r.url.path) for r in fake.requests] == [
        ("POST", "/v1/subscriptions/sub_1"),
        ("GET", "/v1/subscriptions/sub_1"),
    ]
    update_request = fake.requests[0]
    assert dict(parse_qsl(update_request.content.decode())) == {"cancel_at_period_end": "true"}
    assert update_request.headers["Idempotency-Key"] == "cancel-period-sub_1"

    company = await _company(rig)
    assert (company["plan"], company["subscription_status"]) == ("premium_1y", "active")
    assert (await admin.get(f"{API}/billing/subscription")).json()["cancel_at"] is not None
    assert await _count(rig, REFUNDS_AUDIT) == 0
    assert await _count(rig, CANCELS_AUDIT) == 1

    # Cancelling again changes nothing and asks Stripe for nothing.
    fake.requests.clear()
    again = await admin.post(f"{API}/billing/cancel")
    assert again.status_code == 200, again.text
    assert datetime.fromisoformat(again.json()["ends_at"]) == ends_at
    assert fake.requests == []
    assert await _count(rig, CANCELS_AUDIT) == 1


@pytest.mark.parametrize("days_ago", [3, 20])
async def test_a_ten_year_plan_never_renews_so_there_is_nothing_to_cancel(
    rig: dict[str, Any], fake: FakeStripe, days_ago: int
) -> None:
    await _start_ten_year(rig, fake, days_ago=days_ago)
    admin = await rig["person"]("company_admin", rig["a"])
    await step_up(rig, admin)
    late = await admin.post(f"{API}/billing/cancel")
    assert (late.status_code, late.json()["error"]["code"]) == (409, "NOTHING_TO_CANCEL")
    company = await _company(rig)
    assert (company["plan"], company["subscription_status"]) == ("premium_3y_once", "active")
    assert fake.requests == []  # no refund, no Stripe call at all
    assert await _count(rig, REFUNDS_AUDIT) == 0


async def test_a_provider_refund_of_a_ten_year_payment_still_ends_the_plan(
    rig: dict[str, Any], fake: FakeStripe
) -> None:
    await _start_ten_year(rig, fake, days_ago=3)
    refunded = _event(
        "evt_ten_refund",
        "charge.refunded",
        {
            "object": "charge",
            "refunded": True,
            "payment_intent": "pi_1",
            "customer": "cus_1",
            "metadata": {"company_id": str(rig["a"])},
        },
    )
    assert (await _deliver(rig, refunded)).status_code == 200
    company = await _company(rig)
    assert (company["plan"], company["subscription_status"]) == ("free", "refunded")
    assert await _count(rig, REFUNDS_AUDIT) == 1
    assert (await _deliver(rig, refunded)).status_code == 200  # a replay changes nothing
    assert await _count(rig, REFUNDS_AUDIT) == 1
    assert fake.requests == []


@pytest.mark.parametrize("action", ["checkout-session", "cancel"])
async def test_plan_changes_require_recent_step_up_before_provider_calls(
    rig: dict[str, Any], fake: FakeStripe, action: str
) -> None:
    admin = await rig["person"]("company_admin", rig["a"])
    if action == "cancel":
        await _start_annual(rig, fake, days_ago=20)
    audit_sql = (
        "select count(*) from audit_events where company_id = :c and action like 'billing.%'"
    )
    before = await _count(rig, audit_sql)
    response = await admin.post(
        f"{API}/billing/{action}",
        **({"json": {"plan": "premium_1y"}} if action == "checkout-session" else {}),
    )
    assert response.status_code == 403, response.text
    assert response.json()["error"]["code"] == "STEP_UP_REQUIRED"
    assert fake.requests == []
    assert await _count(rig, audit_sql) == before


DISPUTE_AUDIT = (
    "select action from audit_events where company_id = :c and action like 'billing.dispute%' "
    "order by created_at, id"
)


async def _actions(rig: dict[str, Any], sql: str) -> list[str]:
    async with rig["owner"].connect() as c:
        return list((await c.execute(text(sql), {"c": rig["a"]})).scalars())


def _dispute(event_id: str, kind: str, payment_intent: str, status: str) -> dict[str, Any]:
    return _event(
        event_id,
        kind,
        {"object": "dispute", "charge": "ch_1", "payment_intent": payment_intent, "status": status},
    )


async def test_a_lost_dispute_ends_a_ten_year_plan_and_a_late_purchase_cannot_restore_it(
    rig: dict[str, Any], fake: FakeStripe
) -> None:
    await _start_ten_year(rig, fake, days_ago=30)
    fake.payment_intents["pi_1"] = {"customer": "cus_1", "metadata": {"company_id": str(rig["a"])}}

    opened = _dispute("evt_dispute_open", "charge.dispute.created", "pi_1", "needs_response")
    assert (await _deliver(rig, opened)).status_code == 200
    company = await _company(rig)
    assert (company["plan"], company["subscription_status"]) == ("premium_3y_once", "active")

    lost = _dispute("evt_dispute_lost", "charge.dispute.closed", "pi_1", "lost")
    assert (await _deliver(rig, lost)).status_code == 200
    company = await _company(rig)
    assert (company["plan"], company["subscription_status"]) == ("free", "disputed")
    assert await _actions(rig, DISPUTE_AUDIT) == ["billing.dispute_opened", "billing.dispute_lost"]
    assert (await _deliver(rig, lost)).status_code == 200  # a replay changes nothing
    assert await _actions(rig, DISPUTE_AUDIT) == ["billing.dispute_opened", "billing.dispute_lost"]

    # The purchase event arriving again later (a new delivery id) does not bring the plan back.
    late = _event(
        "evt_late_purchase",
        "checkout.session.completed",
        {
            "object": "checkout.session",
            "mode": "payment",
            "payment_status": "paid",
            "payment_intent": "pi_1",
            "customer": "cus_1",
            "metadata": {"company_id": str(rig["a"]), "plan": "premium_3y_once"},
        },
    )
    assert (await _deliver(rig, late)).status_code == 200
    company = await _company(rig)
    assert (company["plan"], company["subscription_status"]) == ("free", "disputed")
    assert not [r for r in fake.requests if r.url.path == "/v1/refunds"]


async def test_a_lost_dispute_ends_an_annual_subscription_now(
    rig: dict[str, Any], fake: FakeStripe
) -> None:
    await _start_annual(rig, fake, days_ago=40)
    # An invoice payment carries no metadata of ours: the company comes from the customer.
    fake.payment_intents["pi_annual_1"] = {"customer": "cus_1", "metadata": {}}
    fake.customer_company = {"company_id": str(rig["a"])}  # type: ignore[assignment]

    lost = _dispute("evt_annual_lost", "charge.dispute.closed", "pi_annual_1", "lost")
    assert (await _deliver(rig, lost)).status_code == 200
    assert ("DELETE", "/v1/subscriptions/sub_1") in [(r.method, r.url.path) for r in fake.requests]
    company = await _company(rig)
    assert (company["plan"], company["subscription_status"]) == ("free", "canceled")
    assert await _actions(rig, DISPUTE_AUDIT) == ["billing.dispute_lost"]

    # Stripe's own "subscription deleted" event that follows changes nothing more.
    deleted = _event(
        "evt_annual_deleted",
        "customer.subscription.deleted",
        {"object": "subscription", "id": "sub_1", "customer": "cus_1"},
    )
    assert (await _deliver(rig, deleted)).status_code == 200
    assert (await _company(rig))["plan"] == "free"


@pytest.mark.parametrize("status", ["won", "warning_closed"])
async def test_a_dispute_we_win_keeps_the_plan(
    rig: dict[str, Any], fake: FakeStripe, status: str
) -> None:
    await _start_ten_year(rig, fake, days_ago=30)
    fake.payment_intents["pi_1"] = {"customer": "cus_1", "metadata": {"company_id": str(rig["a"])}}
    closed = _dispute("evt_dispute_won", "charge.dispute.closed", "pi_1", status)
    assert (await _deliver(rig, closed)).status_code == 200
    company = await _company(rig)
    assert (company["plan"], company["subscription_status"]) == ("premium_3y_once", "active")
    assert await _actions(rig, DISPUTE_AUDIT) == ["billing.dispute_closed"]
    assert [r.method for r in fake.requests] == ["GET"]  # only the payment was read


async def test_a_dispute_for_another_customer_is_ignored(
    rig: dict[str, Any], fake: FakeStripe
) -> None:
    await _start_ten_year(rig, fake, days_ago=30)
    fake.payment_intents["pi_1"] = {
        "customer": "cus_other",
        "metadata": {"company_id": str(rig["a"])},
    }
    lost = _dispute("evt_other_lost", "charge.dispute.closed", "pi_1", "lost")
    assert (await _deliver(rig, lost)).status_code == 200
    company = await _company(rig)
    assert (company["plan"], company["subscription_status"]) == ("premium_3y_once", "active")


async def test_the_platform_takes_no_more_subscriptions_than_its_limit(
    rig: dict[str, Any], fake: FakeStripe, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Audit finding 4: at most SUBSCRIPTION_LIMIT (2,000) subscriptions. Here the limit is 1."""
    from app.modules.billing import checkout

    monkeypatch.setattr(checkout, "SUBSCRIPTION_LIMIT", 1)
    url = f"{API}/billing/checkout-session"
    async with rig["owner"].begin() as c:  # company b already holds the only place
        await c.execute(
            text(
                "update companies set plan = 'premium_1y', subscription_status = 'active', "
                "subscription_ends_at = now() + interval '200 days' where id = :b"
            ),
            {"b": rig["b"]},
        )
    admin = await rig["person"]("company_admin", rig["a"])
    await step_up(rig, admin)
    full = await admin.post(url, json={"plan": "premium_1y"})
    assert (full.status_code, full.json()["error"]["code"]) == (409, "SUBSCRIPTIONS_FULL")
    assert fake.requests == []  # refused before any Stripe call

    async with rig["owner"].begin() as c:  # b's plan lapses: its place is free again
        await c.execute(
            text("update companies set subscription_status = 'canceled' where id = :b"),
            {"b": rig["b"]},
        )
    assert (await admin.post(url, json={"plan": "premium_1y"})).status_code == 200


async def test_an_open_checkout_holds_its_place_until_it_ends(
    rig: dict[str, Any], fake: FakeStripe, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.modules.billing import checkout

    monkeypatch.setattr(checkout, "SUBSCRIPTION_LIMIT", 1)
    url = f"{API}/billing/checkout-session"
    a = await rig["person"]("company_admin", rig["a"])
    await step_up(rig, a)
    assert (await a.post(url, json={"plan": "premium_1y"})).status_code == 200  # a holds the place
    async with rig["owner"].begin() as c:  # b is a returning customer, already known to Stripe
        await c.execute(
            text("update companies set stripe_customer_id = 'cus_b' where id = :b"),
            {"b": rig["b"]},
        )
    b = await rig["person"]("company_admin", rig["b"])
    await step_up(rig, b)
    fake.requests.clear()
    full = await b.post(url, json={"plan": "premium_3y_once"})
    assert (full.status_code, full.json()["error"]["code"]) == (409, "SUBSCRIPTIONS_FULL")
    assert fake.requests == []

    # a's payment fails: the place is released and b can buy.
    async with rig["owner"].connect() as c:
        attempt = (
            await c.execute(
                text("select id from checkout_attempts where company_id = :c"), {"c": rig["a"]}
            )
        ).scalar_one()
    failed = _event(
        "evt_a_failed",
        "checkout.session.async_payment_failed",
        {
            "object": "checkout.session",
            "customer": "cus_1",
            "metadata": {"company_id": str(rig["a"]), "checkout_attempt_id": str(attempt)},
        },
    )
    assert (await _deliver(rig, failed)).status_code == 200
    assert (await b.post(url, json={"plan": "premium_3y_once"})).status_code == 200


async def test_concurrent_checkouts_for_the_last_place_admit_exactly_one(
    rig: dict[str, Any], fake: FakeStripe, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.modules.billing import checkout

    monkeypatch.setattr(checkout, "SUBSCRIPTION_LIMIT", 1)
    async with rig["owner"].begin() as c:
        await c.execute(
            text("update companies set stripe_customer_id = 'cus_' || slug"),
        )
    admins = []
    for company in (rig["a"], rig["b"]):
        admin = await rig["person"]("company_admin", company)
        await step_up(rig, admin)
        admins.append(admin)
    url = f"{API}/billing/checkout-session"
    results = await asyncio.gather(*(x.post(url, json={"plan": "premium_1y"}) for x in admins))
    assert sorted(r.status_code for r in results) == [200, 409]
    assert (
        await _count(rig, "select count(*) from companies where checkout_reserved_until > now()")
        == 1
    )


def _paid_once(rig: dict[str, Any], event_id: str, intent: str, plan: str) -> dict[str, Any]:
    return _event(
        event_id,
        "checkout.session.completed",
        {
            "object": "checkout.session",
            "mode": "payment",
            "payment_status": "paid",
            "payment_intent": intent,
            "customer": "cus_1",
            "client_reference_id": str(rig["a"]),
            "metadata": {"company_id": str(rig["a"]), "plan": plan},
        },
    )


async def test_renewing_by_hand_early_adds_the_new_term_after_the_current_end(
    rig: dict[str, Any], fake: FakeStripe
) -> None:
    await _clear_events(rig)
    started = datetime.fromtimestamp(START, UTC)
    first = _paid_once(rig, "evt_once_1", "pi_once_1", "premium_1y_once")
    assert (await _deliver(rig, first)).status_code == 200
    assert (await _company(rig))["subscription_ends_at"] == started.replace(year=started.year + 1)
    second = _paid_once(rig, "evt_once_2", "pi_once_2", "premium_1y_once")
    assert (await _deliver(rig, second)).status_code == 200
    company = await _company(rig)
    assert company["plan"] == "premium_1y_once"
    assert company["subscription_ends_at"] == started.replace(year=started.year + 2)
    assert company["subscription_started_at"] == started  # still the first purchase


async def test_a_payment_naming_no_known_plan_changes_nothing(
    rig: dict[str, Any], fake: FakeStripe
) -> None:
    await _clear_events(rig)
    forged = _paid_once(rig, "evt_bad_plan", "pi_bad", "premium_forever")
    assert (await _deliver(rig, forged)).status_code == 200
    assert (await _company(rig))["plan"] == "free"


async def test_basic_leaves_out_the_premium_areas_entirely(rig: dict[str, Any]) -> None:
    async with rig["owner"].begin() as c:
        await c.execute(
            text(
                "update companies set plan = 'basic_monthly', subscription_status = 'active' "
                "where id = :c"
            ),
            {"c": rig["a"]},
        )
    admin = await rig["person"]("company_admin", rig["a"])
    me = (await admin.get(f"{API}/auth/me")).json()
    assert "leave.request.read" in me["permissions"]
    assert not [p for p in me["permissions"] if p.startswith(("compliance.", "recruitment."))]
    refused = await admin.get(f"{API}/compliance/overview")
    assert refused.status_code == 402
    assert refused.json()["error"]["code"] == "PREMIUM_REQUIRED"

    async with rig["owner"].begin() as c:
        await c.execute(
            text("update companies set plan = 'premium_monthly' where id = :c"), {"c": rig["a"]}
        )
    assert (await admin.get(f"{API}/compliance/overview")).status_code != 402
