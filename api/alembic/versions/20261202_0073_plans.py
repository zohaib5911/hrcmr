"""The new plans: Basic and Premium, monthly, yearly and 3-year (OWN-2, owner 2026-12-02).

Nothing was sold on the old plans (the product has not launched), so any development row moves to
the nearest new plan: annual becomes Premium 1 year (renewing), 10-year becomes Premium 3 years
paid once. The plan names are listed here as they are today, not imported, so the migration never
changes if the plan list does.
"""

from __future__ import annotations

import sqlalchemy as sa

from alembic import op

revision = "0073_plans"
down_revision = "0072_subscription_cap"
branch_labels = None
depends_on = None

RENEWING = ("basic_monthly", "premium_monthly", "premium_1y", "premium_3y")
ONE_OFF = ("premium_1y_once", "premium_3y_once")


def _quoted(values: tuple[str, ...]) -> str:
    return ", ".join(f"'{value}'" for value in values)


def _stripe_id(renewing: tuple[str, ...], one_off: tuple[str, ...]) -> str:
    return (
        f"(plan in ({_quoted(renewing)}) and stripe_subscription_id is not null "
        "and stripe_payment_intent_id is null) or "
        f"(plan in ({_quoted(one_off)}) and stripe_payment_intent_id is not null "
        "and stripe_subscription_id is null)"
    )


def _rebuild(company: tuple[str, ...], renewing: tuple[str, ...], one_off: tuple[str, ...]) -> None:
    op.create_check_constraint(
        op.f("ck_companies_plan"), "companies", f"plan in ({_quoted(company)})"
    )
    op.create_check_constraint(
        op.f("ck_subscriptions_plan"), "subscriptions", f"plan in ({_quoted(renewing + one_off)})"
    )
    op.create_check_constraint(
        op.f("ck_subscriptions_stripe_id"), "subscriptions", _stripe_id(renewing, one_off)
    )


def _drop() -> None:
    op.drop_constraint(op.f("ck_companies_plan"), "companies", type_="check")
    op.drop_constraint(op.f("ck_subscriptions_plan"), "subscriptions", type_="check")
    op.drop_constraint(op.f("ck_subscriptions_stripe_id"), "subscriptions", type_="check")


def upgrade() -> None:
    _drop()
    for table in ("companies", "subscriptions"):
        op.alter_column(table, "plan", type_=sa.String(20), existing_nullable=False)
        op.execute(f"update {table} set plan = 'premium_1y' where plan = 'annual'")  # noqa: S608  (constants only)
        op.execute(f"update {table} set plan = 'premium_3y_once' where plan = 'ten_year'")  # noqa: S608  (constants only)
    _rebuild(("free", *RENEWING, *ONE_OFF), RENEWING, ONE_OFF)


def downgrade() -> None:
    _drop()
    for table in ("companies", "subscriptions"):
        op.execute(f"update {table} set plan = 'ten_year' where plan in ({_quoted(ONE_OFF)})")  # noqa: S608  (constants only)
        op.execute(f"update {table} set plan = 'annual' where plan in ({_quoted(RENEWING)})")  # noqa: S608  (constants only)
        op.alter_column(table, "plan", type_=sa.String(10), existing_nullable=False)
    _rebuild(("free", "annual", "ten_year"), ("annual",), ("ten_year",))
