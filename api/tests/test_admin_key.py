"""OWN-5: the admin site's access key: its rules, its hash and the command that makes it."""

from __future__ import annotations

import pytest

from app import cli
from app.modules.rbac.admin_key import hash_key, key_problems, verify_key

GOOD = "Owner-Key#2026-abcdefg"


def test_a_key_needs_18_characters_and_every_kind_of_character() -> None:
    assert key_problems(GOOD) == []
    assert "at least 18 characters" in key_problems("Ab1!short")
    assert key_problems("owner-key#2026-abcdefg") == ["an upper case letter"]
    assert key_problems("OWNER-KEY#2026-ABCDEFG") == ["a lower case letter"]
    assert key_problems("Owner-Key#xxxx-abcdefg") == ["a digit"]
    assert key_problems("OwnerKey2026abcdefghij") == ["a symbol"]
    assert "no spaces" in key_problems("Owner Key#2026-abcdefg")
    with pytest.raises(ValueError, match="needs"):
        hash_key("too-short")


def test_only_the_hash_is_kept_and_only_the_right_key_matches() -> None:
    stored = hash_key(GOOD)
    assert GOOD not in stored
    assert stored.startswith("$argon2id$")
    assert verify_key(stored, GOOD)
    assert not verify_key(stored, GOOD + "x")
    assert not verify_key(stored, None)
    assert not verify_key(None, GOOD)
    assert not verify_key("not a hash", GOOD)


def test_the_command_asks_twice_and_prints_only_the_hash(
    capsys: pytest.CaptureFixture[str],
) -> None:
    assert cli._admin_key(lambda _prompt: GOOD) == 0
    printed = capsys.readouterr().out
    assert GOOD not in printed
    assert verify_key(printed.strip().splitlines()[-1], GOOD)

    answers = iter([GOOD, GOOD + "!"])
    with pytest.raises(SystemExit, match="different"):
        cli._admin_key(lambda _prompt: next(answers))
    with pytest.raises(SystemExit, match="at least 18"):
        cli._admin_key(lambda _prompt: "Short#1a")
