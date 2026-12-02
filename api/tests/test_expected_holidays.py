"""The rule-based bank holidays match years GOV.UK has published (without one-off occasions)."""

from __future__ import annotations

from datetime import date

import pytest

from app.modules.holidays.expected import MARK, easter_sunday, for_year


def dates(region: str, year: int) -> list[str]:
    return [h.on_date.isoformat() for h in for_year(region, year)]


def test_easter() -> None:
    assert easter_sunday(2024) == date(2024, 3, 31)
    assert easter_sunday(2025) == date(2025, 4, 20)
    assert easter_sunday(2027) == date(2027, 3, 28)
    assert easter_sunday(2038) == date(2038, 4, 25)


def test_england_and_wales_2025_as_published() -> None:
    assert dates("england-and-wales", 2025) == [
        "2025-01-01", "2025-04-18", "2025-04-21", "2025-05-05",
        "2025-05-26", "2025-08-25", "2025-12-25", "2025-12-26",
    ]  # fmt: skip


def test_scotland_2021_with_substitute_days_as_published() -> None:
    assert dates("scotland", 2021) == [
        "2021-01-01", "2021-01-04", "2021-04-02", "2021-05-03", "2021-05-31",
        "2021-08-02", "2021-11-30", "2021-12-27", "2021-12-28",
    ]  # fmt: skip


def test_northern_ireland_2025_moves_the_boyne_off_a_saturday() -> None:
    assert dates("northern-ireland", 2025) == [
        "2025-01-01", "2025-03-17", "2025-04-18", "2025-04-21", "2025-05-05",
        "2025-05-26", "2025-07-14", "2025-08-25", "2025-12-25", "2025-12-26",
    ]  # fmt: skip


def test_christmas_on_a_sunday_and_every_title_says_expected() -> None:
    holidays = for_year("england-and-wales", 2022)
    christmas = [h for h in holidays if h.on_date.month == 12]
    assert [h.on_date.day for h in christmas] == [26, 27]
    assert all("substitute day" in h.title for h in christmas)
    assert all(h.title.endswith(MARK) for h in holidays)
    with pytest.raises(ValueError, match="unknown region"):
        for_year("wales", 2025)
