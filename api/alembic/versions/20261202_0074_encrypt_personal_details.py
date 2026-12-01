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

from collections.abc import Callable

import sqlalchemy as sa

from alembic import op

revision = "0074_encrypt_personal_details"
down_revision = "0073_plans"
branch_labels = None
depends_on = None

BATCH = 500

# (table, column, the type it had)
COLUMNS: tuple[tuple[str, str, sa.types.TypeEngine[object]], ...] = (
    ("employees", "phone", sa.String(40)),
    ("employees", "alt_phone", sa.String(40)),
    ("employees", "date_of_birth", sa.Date()),
    ("employees", "gender", sa.String(30)),
    ("employees", "marital_status", sa.String(30)),
    ("employees", "nationality", sa.String(80)),
    ("employee_addresses", "postcode", sa.String(12)),
    ("employee_addresses", "line1", sa.String(120)),
    ("employee_addresses", "line2", sa.String(120)),
    ("employee_addresses", "line3", sa.String(120)),
    ("employee_addresses", "city_county", sa.String(120)),
    ("emergency_contacts", "name", sa.String(120)),
    ("emergency_contacts", "phone", sa.String(40)),
    ("emergency_contacts", "email", sa.String(254)),
    ("emergency_contacts", "address", sa.Text()),
    ("emergency_contacts", "details", sa.Text()),
    ("employee_bank_details", "account_holder", sa.String(120)),
    ("change_of_circumstances", "nationality", sa.String(80)),
    ("change_of_circumstances", "contact_number", sa.String(40)),
    ("change_of_circumstances", "address", sa.Text()),
    ("candidates", "phone", sa.String(40)),
    ("applications", "cover_note", sa.Text()),
    ("interviews", "notes", sa.Text()),
)


def _column(table: str, column: str) -> tuple[sa.TableClause, sa.ColumnClause[object]]:
    found = sa.table(table, sa.column("id"), sa.column(column))
    return found, found.c[column]


def _rewrite(table: str, column: str, change: Callable[[str], str]) -> None:
    """Passes every stored value of one column through ``change``, in batches, by primary key."""
    connection = op.get_bind()
    found, values = _column(table, column)
    last = None
    while True:
        query = sa.select(found.c.id, values).where(values.is_not(None))
        if last is not None:
            query = query.where(found.c.id > last)
        rows = connection.execute(query.order_by(found.c.id).limit(BATCH)).all()
        if not rows:
            return
        for row_id, value in rows:
            connection.execute(
                sa.update(found).where(found.c.id == row_id).values({column: change(str(value))})
            )
        last = rows[-1][0]


def upgrade() -> None:
    # The keys come from FIELD_ENCRYPTION_KEYS, read only if there is a stored value to encrypt.
    from app.core.crypto import encrypt

    for table, column, _ in COLUMNS:
        # ISO text for a date ('2001-02-03', which date.fromisoformat reads back), else the same.
        op.alter_column(table, column, type_=sa.Text(), postgresql_using=f"{column}::text")
        context = f"{table}.{column}"
        _rewrite(table, column, lambda value, context=context: encrypt(value, context=context))


def downgrade() -> None:
    from app.core.crypto import decrypt

    for table, column, kind in reversed(COLUMNS):
        context = f"{table}.{column}"
        _rewrite(table, column, lambda value, context=context: decrypt(value, context=context))
        using = f"{column}::date" if isinstance(kind, sa.Date) else None
        op.alter_column(table, column, type_=kind, postgresql_using=using)
