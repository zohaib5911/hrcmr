"""The admin site's access key (owner decision 2026-12-02).

On top of the admin's own password, authenticator code and fresh step-up, opening the admin site
needs one shared access key: at least 18 characters with lower and upper case letters, digits and
symbols. Only its Argon2id hash is kept, in ADMIN_ACCESS_KEY_HASH; the key itself is never stored,
logged or sent anywhere but in the request that starts a platform session. With no hash set the
admin site cannot be opened at all. Wrong keys are counted per account and per address, and each one
is audited.

Make the hash with ``python -m app.cli admin-key``: it asks for the key twice without showing it.
"""

from __future__ import annotations

import asyncio
import string

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

KEY_MIN_LENGTH = 18
KEY_MAX_LENGTH = 256
# Stronger than a sign-in password's settings: the key is checked once per admin session.
_hasher = PasswordHasher(time_cost=4, memory_cost=128 * 1024, parallelism=4)

# Wrong keys: 5 per account and 10 per address in 15 minutes, then the start is refused.
KEY_FAILURES_PER_ACCOUNT = ("admin-key-account", 5, 900)
KEY_FAILURES_PER_IP = ("admin-key-ip", 10, 900)


def key_problems(key: str) -> list[str]:
    """What a proposed key is missing; empty when it is strong enough."""
    problems: list[str] = []
    if len(key) < KEY_MIN_LENGTH:
        problems.append(f"at least {KEY_MIN_LENGTH} characters")
    if len(key) > KEY_MAX_LENGTH:
        problems.append(f"at most {KEY_MAX_LENGTH} characters")
    if not any(c in string.ascii_lowercase for c in key):
        problems.append("a lower case letter")
    if not any(c in string.ascii_uppercase for c in key):
        problems.append("an upper case letter")
    if not any(c in string.digits for c in key):
        problems.append("a digit")
    if not any(not c.isalnum() and not c.isspace() for c in key):
        problems.append("a symbol")
    if any(c.isspace() for c in key):
        problems.append("no spaces")
    return problems


def hash_key(key: str) -> str:
    problems = key_problems(key)
    if problems:
        raise ValueError("the key needs " + ", ".join(problems))
    return _hasher.hash(key)


def verify_key(stored_hash: str | None, key: str | None) -> bool:
    """True only for the right key against a hash that is set. Never raises."""
    if not stored_hash or not key or len(key) > KEY_MAX_LENGTH:
        return False
    try:
        return _hasher.verify(stored_hash, key)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


async def verify_key_async(stored_hash: str | None, key: str | None) -> bool:
    return await asyncio.to_thread(verify_key, stored_hash, key)
