"""Who may write: an active paid plan (plan 8.16, T16.2).

A company on the free plan, or whose paid plan has lapsed, is read-only. Every write is refused with
``402 PLAN_REQUIRED`` except the ones a read-only company still needs: billing (to pay), the company
profile, the data export and account deletion. Signing in and the person's own account are under
``/auth``, which is never gated. Nothing is deleted when a plan lapses.

* A plan that renews (monthly, or yearly / 3-year automatic): Stripe's subscription status decides
  (Stripe moves it on at renewal). A failed renewal (``past_due``) keeps working for 7 days from the
  first failure, then becomes read-only until the card is fixed.
* A plan paid once (yearly / 3-year manual): until its end date.

What a company may use is its tier (``plans.py``): Basic leaves out the Premium areas entirely, even
for reading. Free and lapsed companies keep seeing every area read-only, so they see what they get.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING

from app.modules.billing.plans import PLANS, Tier, is_one_off, is_premium_only, renews

if TYPE_CHECKING:
    from app.modules.companies.models import Company

GRACE = timedelta(days=7)
WRITE_METHODS = frozenset({"POST", "PUT", "PATCH", "DELETE"})
# Writes a read-only company may still make (plan 8.16: "except auth, profile, billing, export and
# deletion").
UNGATED_PERMISSIONS = frozenset(
    {"billing.manage", "company.profile.write", "company.export", "company.delete"}
)


def is_entitled(
    company: Company, now: datetime | None = None, *, include_comp: bool = True
) -> bool:
    """May the company write now. A complimentary end date (``comp_until``, T17.6) counts for any
    plan; the paid count in the platform metrics leaves it out (``include_comp=False``)."""
    moment = now or datetime.now(UTC)
    if include_comp and company.comp_until is not None and company.comp_until > moment:
        return True
    status = company.subscription_status
    if is_one_off(company.plan):
        return status == "active" and (
            company.subscription_ends_at is None or company.subscription_ends_at > moment
        )
    if renews(company.plan):
        if status in ("active", "trialing"):
            return True
        if status == "past_due":
            grace = company.payment_grace_ends_at
            return grace is None or grace > moment
    return False


def tier_of(company: Company, now: datetime | None = None) -> Tier:
    """Which features the company has. Complimentary access a platform admin gave is Premium."""
    moment = now or datetime.now(UTC)
    if company.comp_until is not None and company.comp_until > moment:
        return "premium"
    plan = PLANS.get(company.plan)
    return plan.tier if plan is not None else "free"


def plan_allows(company: Company, permission: str, now: datetime | None = None) -> bool:
    """False only for a Premium area on a Basic company."""
    return not (tier_of(company, now) == "basic" and is_premium_only(permission))


def is_gated(method: str, permission: str) -> bool:
    """Does this request need a paid plan? Writes do; a POST that only reads (revealing a field,
    marking a notification read) is named by a ``.read`` permission and does not."""
    return (
        method.upper() in WRITE_METHODS
        and permission not in UNGATED_PERMISSIONS
        and not permission.endswith(".read")
    )
