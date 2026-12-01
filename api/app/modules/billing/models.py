"""Billing tables (plan 6.11, T16.1).

``subscriptions`` is one row per purchase a company makes: a Stripe subscription (a plan that
renews), or a single payment for a whole term (a plan renewed by hand); the plans are in
``plans.py``. The company row keeps the summary the rest of the app reads (plan, status, end date);
this keeps the history and the Stripe ids.

``stripe_events`` is global: Stripe event ids already handled, so a replayed or re-delivered webhook
changes nothing. It holds no company data, only the event id, type and a hash of the body.
"""

from __future__ import annotations

import uuid  # noqa: TC003  (SQLAlchemy resolves the Mapped[...] annotations at runtime)
from datetime import datetime  # noqa: TC003  (same)

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, Uuid, column, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, RecordMixin, TenantMixin, UUIDPrimaryKeyMixin
from app.modules.billing.plans import ONE_OFF, PLAN_KEYS, RENEWING


def _quoted(values: tuple[str, ...]) -> str:
    return ", ".join(f"'{value}'" for value in values)


STRIPE_ID_RULE = (
    f"(plan in ({_quoted(RENEWING)}) and stripe_subscription_id is not null "
    "and stripe_payment_intent_id is null) or "
    f"(plan in ({_quoted(ONE_OFF)}) and stripe_payment_intent_id is not null "
    "and stripe_subscription_id is null)"
)


class Subscription(Base, RecordMixin, TenantMixin):
    __tablename__ = "subscriptions"
    __table_args__ = (
        CheckConstraint(f"plan in ({_quoted(PLAN_KEYS)})", name="plan"),
        # A plan that renews is a Stripe subscription; a plan paid once is a single payment.
        CheckConstraint(STRIPE_ID_RULE, name="stripe_id"),
    )

    company_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("companies.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    plan: Mapped[str] = mapped_column(String(20), nullable=False)
    # Stripe's subscription status (active, past_due, canceled, ...), or "active" / "refunded" for
    # a plan paid once.
    status: Mapped[str] = mapped_column(String(30), nullable=False)
    stripe_subscription_id: Mapped[str | None] = mapped_column(String(80), unique=True)
    stripe_payment_intent_id: Mapped[str | None] = mapped_column(String(80), unique=True)
    current_period_start: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    current_period_end: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    cancel_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    refunded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class CheckoutAttempt(Base, RecordMixin, TenantMixin):
    """Keep the exact Stripe request and idempotency key across app or network failures."""

    __tablename__ = "checkout_attempts"
    __table_args__ = (
        Index(
            "uq_checkout_attempts_open",
            "company_id",
            unique=True,
            postgresql_where=column("closed_at").is_(None),
        ),
    )
    company_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("companies.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    request_data: Mapped[dict[str, str]] = mapped_column(JSONB, nullable=False)
    stripe_session_id: Mapped[str | None] = mapped_column(String(255), unique=True)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class PaymentRefund(Base, RecordMixin, TenantMixin):
    """A refund exists independently of the checkout event's delivery order."""

    __tablename__ = "payment_refunds"
    company_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("companies.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    stripe_payment_intent_id: Mapped[str] = mapped_column(String(80), nullable=False, unique=True)
    refunded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class StripeEvent(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "stripe_events"

    event_id: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    type: Mapped[str] = mapped_column(String(100), nullable=False)
    payload_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    processed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
