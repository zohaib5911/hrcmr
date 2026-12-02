"""Every plan renews until cancelled: the plans paid once are gone (OWN-6, owner 2026-12-03).

Nothing has been sold yet (the product has not launched), so only development rows can be on a plan
paid once. A company on one keeps the access it paid for as complimentary time (``comp_until``) to
its end date and moves to the free plan; its purchase rows, which only a plan paid once had, are
removed. The plan names are listed here as they are today, not imported, so the migration never
changes if the plan list does.
"""

from __future__ import annotations

import sqlalchemy as sa

from alembic import op

revision = "0076_renewing_plans_only"
down_revision = "0075_admin_access_key_audit"
branch_labels = None
depends_on = None

RENEWING = ("basic_monthly", "premium_monthly", "premium_1y", "premium_3y")
ONE_OFF = ("premium_1y_once", "premium_3y_once")


def _quoted(values: tuple[str, ...]) -> str:
    return ", ".join(f"'{value}'" for value in values)


def _drop() -> None:
    op.drop_constraint(op.f("ck_companies_plan"), "companies", type_="check")
    op.drop_constraint(op.f("ck_subscriptions_plan"), "subscriptions", type_="check")
    op.drop_constraint(op.f("ck_subscriptions_stripe_id"), "subscriptions", type_="check")


def upgrade() -> None:
    _drop()
    companies = sa.table(
        "companies",
        sa.column("plan", sa.String),
        sa.column("subscription_status", sa.String),
        sa.column("subscription_ends_at", sa.DateTime(timezone=True)),
        sa.column("comp_until", sa.DateTime(timezone=True)),
    )
    op.execute(
        sa.update(companies)
        .where(companies.c.plan.in_(ONE_OFF))
        .values(
            comp_until=sa.case(
                (
                    companies.c.subscription_status == "active",
                    sa.func.greatest(companies.c.comp_until, companies.c.subscription_ends_at),
                ),
                else_=companies.c.comp_until,
            ),
            plan="free",
            subscription_status=None,
        )
    )
    subscriptions = sa.table("subscriptions", sa.column("plan", sa.String))
    op.execute(sa.delete(subscriptions).where(subscriptions.c.plan.in_(ONE_OFF)))
    op.create_check_constraint(
        op.f("ck_companies_plan"), "companies", f"plan in ({_quoted(('free', *RENEWING))})"
    )
    op.create_check_constraint(
        op.f("ck_subscriptions_plan"), "subscriptions", f"plan in ({_quoted(RENEWING)})"
    )
    op.create_check_constraint(
        op.f("ck_subscriptions_stripe_id"),
        "subscriptions",
        "stripe_subscription_id is not null and stripe_payment_intent_id is null",
    )


def downgrade() -> None:
    """The plans paid once are allowed again; the rows moved off them stay where they are."""
    _drop()
    op.create_check_constraint(
        op.f("ck_companies_plan"),
        "companies",
        f"plan in ({_quoted(('free', *RENEWING, *ONE_OFF))})",
    )
    op.create_check_constraint(
        op.f("ck_subscriptions_plan"), "subscriptions", f"plan in ({_quoted(RENEWING + ONE_OFF)})"
    )
    op.create_check_constraint(
        op.f("ck_subscriptions_stripe_id"),
        "subscriptions",
        f"(plan in ({_quoted(RENEWING)}) and stripe_subscription_id is not null "
        "and stripe_payment_intent_id is null) or "
        f"(plan in ({_quoted(ONE_OFF)}) and stripe_payment_intent_id is not null "
        "and stripe_subscription_id is null)",
    )
