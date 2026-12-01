from __future__ import annotations

import asyncio

import pytest
from alembic.script import ScriptDirectory
from sqlalchemy import text
from sqlalchemy.pool import NullPool

from alembic import command
from app.cli import alembic_config
from tests.db.support import engine_for, temporary_database

FUNCTIONS = {"uuid_generate_v7", "app_current_company_id", "set_updated_at"}
# The identity migration (T2.1) adds these tables and these two functions.
IDENTITY_TABLES = [
    "ai_interactions",
    "announcements",
    "applications",
    "attendance_imports",
    "attendance_records",
    "audit_events",
    "bank_holidays",
    "candidates",
    "certificates",
    "change_of_circumstances",
    "checkout_attempts",
    "companies",
    "company_bank_accounts",
    "company_compliance_documents",
    "company_documents",
    "company_holidays",
    "contact_messages",
    "course_assignments",
    "courses",
    "data_exports",
    "day_off_patterns",
    "deletion_requests",
    "departments",
    "designations",
    "dossier_links",
    "email_outbox",
    "email_tokens",
    "emergency_contacts",
    "employee_addresses",
    "employee_assignments",
    "employee_bank_details",
    "employee_compensation",
    "employee_documents",
    "employee_education",
    "employee_memberships",
    "employee_previous_employment",
    "employee_responsibilities",
    "employee_training_records",
    "employees",
    "feature_flags",
    "files",
    "going_rates",
    "holiday_types",
    "impersonation_sessions",
    "ineligible_codes",
    "interviews",
    "invitations",
    "key_persons",
    "late_policies",
    "leave_ledger",
    "leave_requests",
    "leave_types",
    "leave_year_end_runs",
    "locations",
    "memberships",
    "notification_preferences",
    "notifications",
    "offers",
    "onboarding_dismissals",
    "org_changes",
    "organogram_levels",
    "pay_bands",
    "pay_scale_rates",
    "pay_schedules",
    "payment_refunds",
    "payment_types",
    "platform_admins",
    "policy_acceptances",
    "policy_documents",
    "postings",
    "register_changes",
    "register_company_datasets",
    "register_company_matches",
    "register_entries",
    "register_place_datasets",
    "register_possible_matches",
    "register_problem_reports",
    "register_publications",
    "register_sponsors",
    "reminders",
    "report_jobs",
    "requisitions",
    "rota_weeks",
    "rtw_checks",
    "rules_versions",
    "salary_rules",
    "scheduled_shifts",
    "sessions",
    "shift_types",
    "shortage_list_entries",
    "soc_checks",
    "soc_index_entries",
    "soc_unit_groups",
    "sponsor_documents",
    "stripe_events",
    "subscriptions",
    "tax_codes",
    "terms_acceptances",
    "terms_versions",
    "timesheet_approvals",
    "trading_hours_days",
    "users",
    "work_log_entries",
    "working_pattern_days",
]
IDENTITY_FUNCTIONS = {
    "app_current_user_id",
    "audit_events_append_only",
    "rtw_checks_immutable",
    "sponsor_documents_immutable",
    "compliance_changes_immutable",
    "reminders_immutable",
    "leave_ledger_immutable",
    "leave_year_end_immutable",
    "policy_documents_frozen",
    "policy_acceptances_frozen",
    "app_purge_allowed",
}


async def _query(url: str, sql: str) -> list[str]:
    engine = engine_for(url, poolclass=NullPool)
    try:
        async with engine.connect() as connection:
            return sorted(str(v) for v in (await connection.execute(text(sql))).scalars())
    finally:
        await engine.dispose()


def _functions(url: str) -> set[str]:
    sql = (
        "select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace "
        "where n.nspname = 'public' and p.proname = any(array['uuid_generate_v7', "
        "'app_current_company_id', 'set_updated_at'])"
    )
    return set(asyncio.run(_query(url, sql)))


def _tables(url: str) -> list[str]:
    sql = (
        "select table_name from information_schema.tables where table_schema = 'public' "
        "and table_name <> 'alembic_version' and table_type = 'BASE TABLE'"
    )
    return asyncio.run(_query(url, sql))


def _all_functions(url: str) -> set[str]:
    sql = (
        "select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace "
        "where n.nspname = 'public' and not exists "
        "(select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')"
    )
    return set(asyncio.run(_query(url, sql)))


def test_migrations_apply_roll_back_and_apply_again_cleanly() -> None:
    with temporary_database(migrate=False) as db:
        config = alembic_config(db.owner_url)
        assert _functions(db.owner_url) == set()

        command.upgrade(config, "head")
        assert _functions(db.owner_url) == FUNCTIONS
        head = ScriptDirectory.from_config(config).get_current_head()
        assert asyncio.run(_query(db.owner_url, "select version_num from alembic_version")) == [
            head
        ]
        assert _tables(db.owner_url) == IDENTITY_TABLES
        assert _all_functions(db.owner_url) == FUNCTIONS | IDENTITY_FUNCTIONS

        command.downgrade(config, "0001_foundations")
        assert _tables(db.owner_url) == []
        assert _all_functions(db.owner_url) == FUNCTIONS

        command.downgrade(config, "base")
        assert _functions(db.owner_url) == set()
        assert _all_functions(db.owner_url) == set()

        command.upgrade(config, "head")
        assert _functions(db.owner_url) == FUNCTIONS
        assert _tables(db.owner_url) == IDENTITY_TABLES


def test_the_models_and_the_migrations_agree() -> None:
    """`alembic check` fails if a model changed without a migration."""
    with temporary_database() as db:
        command.check(alembic_config(db.owner_url))


def test_history_is_a_single_line() -> None:
    script = ScriptDirectory.from_config(alembic_config())
    assert len(script.get_heads()) == 1


@pytest.mark.parametrize("who", ["app_url", "admin_url"])
def test_migrations_refuse_to_run_as_anyone_but_the_owner(who: str) -> None:
    with temporary_database(migrate=False) as db:
        with pytest.raises(RuntimeError, match="must run as app_owner"):
            command.upgrade(alembic_config(getattr(db, who)), "head")
        assert _functions(db.owner_url) == set()


def test_upgrade_works_on_a_database_that_was_provisioned_but_never_migrated() -> None:
    with temporary_database(migrate=False) as db:
        command.upgrade(alembic_config(db.owner_url), "head")
        command.upgrade(alembic_config(db.owner_url), "head")  # running it twice is harmless


def test_leave_defaults_backfill_existing_companies_without_changing_settings() -> None:
    async def seed(url: str) -> None:
        engine = engine_for(url, poolclass=NullPool)
        try:
            async with engine.begin() as connection:
                await connection.execute(
                    text(
                        "insert into companies (name,slug,leave_year_start_month_day,allow_negative_leave_balance) values ('Existing','existing','04-06',true)"
                    )
                )
        finally:
            await engine.dispose()

    async def verify(url: str) -> None:
        engine = engine_for(url, poolclass=NullPool)
        try:
            async with engine.connect() as connection:
                rows = (
                    await connection.execute(
                        text("select name,source_url,checked_on from leave_types")
                    )
                ).all()
                assert len(rows) == 12
                assert all(
                    str(row[1]).startswith("https://www.gov.uk/") and str(row[2]) == "2026-11-03"
                    for row in rows
                )
                assert (
                    await connection.execute(
                        text(
                            "select leave_year_start_month_day,allow_negative_leave_balance from companies"
                        )
                    )
                ).one() == ("04-06", True)
        finally:
            await engine.dispose()

    with temporary_database(migrate=False) as db:
        config = alembic_config(db.owner_url)
        command.upgrade(config, "0020_auth_audit")
        asyncio.run(seed(db.owner_url))
        command.upgrade(config, "head")
        asyncio.run(verify(db.owner_url))


def test_personal_details_already_stored_are_encrypted_in_place_and_back() -> None:
    """OWN-4: rows written before the change are encrypted by the migration and decrypted again on
    the way down, so no value is lost either way."""
    import os
    from datetime import date

    from app.core.crypto import KeyRing, decrypt, set_keyring

    async def run(url: str, sql: str, **params: object) -> list[tuple[object, ...]]:
        engine = engine_for(url, poolclass=NullPool)
        try:
            async with engine.begin() as connection:
                result = await connection.execute(text(sql), params)
                return [tuple(row) for row in result.all()] if result.returns_rows else []
        finally:
            await engine.dispose()

    set_keyring(KeyRing(keys={"k1": os.urandom(32)}, active_kid="k1", blind_key=os.urandom(32)))
    try:
        with temporary_database(migrate=False) as db:
            config = alembic_config(db.owner_url)
            command.upgrade(config, "0073_plans")
            asyncio.run(
                run(
                    db.owner_url,
                    "with c as (insert into companies (name, slug) values ('Old', 'old') "
                    "returning id) insert into employees (company_id, employee_number, first_name, "
                    "last_name, email, hire_date, phone, date_of_birth) select id, 'E1', 'Ada', "
                    "'Lovelace', 'ada@example.com', '2025-01-06', '07700 900123', '1990-04-02' "
                    "from c",
                )
            )
            command.upgrade(config, "head")
            ((phone, born, name),) = asyncio.run(
                run(db.owner_url, "select phone, date_of_birth, first_name from employees")
            )
            assert decrypt(str(phone), context="employees.phone") == "07700 900123"
            assert date.fromisoformat(decrypt(str(born), context="employees.date_of_birth")) == (
                date(1990, 4, 2)
            )
            assert name == "Ada"
            command.downgrade(config, "0073_plans")
            assert asyncio.run(run(db.owner_url, "select phone, date_of_birth from employees")) == [
                ("07700 900123", date(1990, 4, 2))
            ]
    finally:
        set_keyring(None)
