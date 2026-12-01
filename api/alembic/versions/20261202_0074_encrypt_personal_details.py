"""Encrypt the remaining personal details at rest (OWN-4, owner 2026-12-02).

Phone numbers, date of birth, gender, marital status, nationality, home addresses, emergency
contacts, the bank account holder's name, a sponsored worker's new contact details, a candidate's
phone, a cover note and interview notes become AES-256-GCM text, like the NI number already is.
Names and e-mail addresses stay plain so they can be searched. Public data (SOC codes, the sponsor
register, bank holidays) was never personal and is unchanged.

Each column becomes ``text`` and any value already stored is encrypted in place with the active
key, in the column's own context. A date is stored in its ISO form. The column list is written out
here, not read from the models, so this migration never changes if a model does.
"""

from __future__ import annotations

from datetime import date

import sqlalchemy as sa

from alembic import op

revision = "0074_encrypt_personal_details"
down_revision = "0073_plans"
branch_labels = None
depends_on = None

BATCH = 500

# (table, column, the type it had, whether it may be null)
COLUMNS: tuple[tuple[str, str, sa.types.TypeEngine[object], bool], ...] = (
    ("employees", "phone", sa.String(40), True),
    ("employees", "alt_phone", sa.String(40), True),
    ("employees", "date_of_birth", sa.Date(), True),
    ("employees", "gender", sa.String(30), True),
    ("employees", "marital_status", sa.String(30), True),
    ("employees", "nationality", sa.String(80), True),
    ("employee_addresses", "postcode", sa.String(12), True),
    ("employee_addresses", "line1", sa.String(120), False),
    ("employee_addresses", "line2", sa.String(120), True),
    ("employee_addresses", "line3", sa.String(120), True),
    ("employee_addresses", "city_county", sa.String(120), True),
    ("emergency_contacts", "name", sa.String(120), False),
    ("emergency_contacts", "phone", sa.String(40), False),
    ("emergency_contacts", "email", sa.String(254), True),
    ("emergency_contacts", "address", sa.Text(), True),
    ("emergency_contacts", "details", sa.Text(), True),
    ("employee_bank_details", "account_holder", sa.String(120), False),
    ("change_of_circumstances", "nationality", sa.String(80), True),
    ("change_of_circumstances", "contact_number", sa.String(40), True),
    ("change_of_circumstances", "address", sa.Text(), True),
    ("candidates", "phone", sa.String(40), True),
    ("applications", "cover_note", sa.Text(), True),
    ("interviews", "notes", sa.Text(), True),
)


def _keyring():  # type: ignore[no-untyped-def]
    """The application's keys, loaded only when there is a stored value to change."""
    from app.core.config import get_settings
    from app.core.crypto import KeyRing

    return KeyRing.from_settings(get_settings())


def _rewrite(table: str, column: str, change) -> None:  # type: ignore[no-untyped-def]
    """Passes every stored value of one column through ``change``, in batches, by primary key."""
    connection = op.get_bind()
    last = None
    while True:
        after = "" if last is None else "and id > :last"
        rows = connection.execute(
            sa.text(
                f"select id, {column} from {table} where {column} is not null {after} "
                f"order by id limit {BATCH}"
            ),
            {} if last is None else {"last": last},
        ).all()
        if not rows:
            return
        for row_id, value in rows:
            connection.execute(
                sa.text(f"update {table} set {column} = :value where id = :id"),
                {"value": change(value), "id": row_id},
            )
        last = rows[-1][0]


def _has_values(table: str, column: str) -> bool:
    found = op.get_bind().execute(
        sa.text(f"select exists (select 1 from {table} where {column} is not null)")
    )
    return bool(found.scalar())


def upgrade() -> None:
    from app.core.crypto import encrypt

    ring = None
    for table, column, _, _ in COLUMNS:
        # ISO text for a date ('2001-02-03'), the same text for everything else.
        op.alter_column(
            table, column, type_=sa.Text(), postgresql_using=f"{column}::text"
        )
        if _has_values(table, column):
            ring = ring or _keyring()
            context = f"{table}.{column}"
            _rewrite(
                table,
                column,
                lambda value, context=context: encrypt(value, context=context, keyring=ring),
            )


def downgrade() -> None:
    from app.core.crypto import decrypt

    ring = None
    for table, column, kind, _ in reversed(COLUMNS):
        if _has_values(table, column):
            ring = ring or _keyring()
            context = f"{table}.{column}"
            _rewrite(
                table,
                column,
                lambda value, context=context: decrypt(value, context=context, keyring=ring),
            )
        using = f"{column}::date" if isinstance(kind, sa.Date) else None
        op.alter_column(table, column, type_=kind, postgresql_using=using)


# A date of birth is written in its ISO form, which ``date.fromisoformat`` reads back.
assert date(2001, 2, 3).isoformat() == "2001-02-03"
