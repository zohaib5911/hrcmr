"""Admin access key (OWN-5): a wrong key is audited.

The platform session's audit policy (0048) names the actions a platform admin may write about their
own admin-area access. Starting a platform session now needs the admin site's access key, and each
wrong key writes ``platform.access_key.failed``; this adds it to both policies.

Revision ID: 0075_admin_access_key_audit
Revises: 0074_encrypt_personal_details
"""

from __future__ import annotations

from alembic import op

revision = "0075_admin_access_key_audit"
down_revision = "0074_encrypt_personal_details"
branch_labels = None
depends_on = None

BEFORE = ("'platform.access'", "'platform.session.started'", "'platform.session.ended'")
AFTER = (*BEFORE, "'platform.access_key.failed'")
PLATFORM_ADMIN = "EXISTS (SELECT 1 FROM platform_admins WHERE user_id = app_current_user_id())"


def _policies(actions: tuple[str, ...]) -> None:
    listed = f"({', '.join(actions)})"
    op.execute("DROP POLICY platform_session_audit_read ON audit_events")
    op.execute("DROP POLICY platform_session_audit ON audit_events")
    op.execute(
        "CREATE POLICY platform_session_audit ON audit_events FOR INSERT TO app_user "
        "WITH CHECK (company_id IS NULL AND actor_type = 'platform_admin' "
        "AND actor_user_id = app_current_user_id() "
        f"AND action IN {listed} AND {PLATFORM_ADMIN})"
    )
    op.execute(
        "CREATE POLICY platform_session_audit_read ON audit_events FOR SELECT TO app_user "
        "USING (company_id IS NULL AND actor_type = 'platform_admin' "
        "AND actor_user_id = app_current_user_id() "
        f"AND action IN {listed} AND {PLATFORM_ADMIN})"
    )


def upgrade() -> None:
    _policies(AFTER)


def downgrade() -> None:
    _policies(BEFORE)
