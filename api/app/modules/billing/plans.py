"""The plans we sell, in one place (owner decisions 2026-12-02 and 2026-12-03).

Two tiers. Basic is the everyday HR record; Premium adds everything for a sponsor licence holder.
Every plan is a Stripe subscription that renews by itself until the customer cancels it; nothing is
paid once or renewed by hand (OWN-6).

Stripe charges the price set for each plan (``STRIPE_PRICE_*``), so a browser can never choose what
it pays. ``pence`` is the list price, used only for the admin's revenue estimate; it must match the
Stripe price and the website.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal, get_args

Tier = Literal["free", "basic", "premium"]
PlanKey = Literal[
    "basic_monthly",
    "premium_monthly",
    "premium_1y",
    "premium_3y",
]
CompanyPlan = Literal[
    "free",
    "basic_monthly",
    "premium_monthly",
    "premium_1y",
    "premium_3y",
]


@dataclass(frozen=True)
class Plan:
    key: str
    tier: Literal["basic", "premium"]
    years: int  # the length of one term; 0 for monthly
    price_setting: str  # the Settings field holding its Stripe price id
    pence: int  # the list price of one term (estimates only; Stripe's price is what is charged)

    @property
    def months(self) -> int:
        return self.years * 12 or 1


PLANS: dict[str, Plan] = {
    plan.key: plan
    for plan in (
        Plan("basic_monthly", "basic", 0, "stripe_price_basic_monthly", 1990),
        Plan("premium_monthly", "premium", 0, "stripe_price_premium_monthly", 2990),
        Plan("premium_1y", "premium", 1, "stripe_price_premium_1y", 19990),
        Plan("premium_3y", "premium", 3, "stripe_price_premium_3y", 54990),
    )
}
PLAN_KEYS = tuple(PLANS)
if get_args(PlanKey) != PLAN_KEYS:  # the type and the table must name the same plans
    raise RuntimeError("PlanKey must list PLANS in order")
COMPANY_PLANS = ("free", *PLAN_KEYS)
PRICE_SETTINGS = tuple(plan.price_setting for plan in PLANS.values())

# Areas only Premium includes. Everything else (people, leave, attendance, rota, documents, right to
# work, the organisation chart, settings, billing) is in Basic too.
PREMIUM_AREAS = ("compliance.", "soc.", "recruitment.", "learning.", "policy.", "ai.")
PREMIUM_PERMISSIONS = frozenset(
    {
        "employee.change_of_circumstances.read",  # sponsor reporting duties
        "employee.change_of_circumstances.write",
        "document.report.generate",  # reports
    }
)


def is_premium_only(permission: str) -> bool:
    return permission in PREMIUM_PERMISSIONS or permission.startswith(PREMIUM_AREAS)


def renews(plan: str) -> bool:
    """A paid plan: every one is a Stripe subscription that renews until cancelled."""
    return plan in PLANS
