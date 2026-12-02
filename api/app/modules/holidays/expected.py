"""Bank holidays worked out from the standing UK rules, for the years GOV.UK has not published yet.

GOV.UK's feed (``app.integrations.govuk_bank_holidays``) is the official list and always wins, but
it only reaches about a year ahead. Leave booked further out, and a new deployment whose first
fetch failed, would otherwise count no bank holidays at all. These dates fill that gap, marked
"(expected)"; the weekly import replaces them with the official ones as soon as GOV.UK lists the
year, and its reconciliation removes an expected date the official list moved (a one-off royal
occasion, say, which no rule can predict).

The rules (Banking and Financial Dealings Act 1971 and the yearly royal proclamations):
- everywhere: New Year's Day, Good Friday, the early May bank holiday (first Monday in May), the
  spring bank holiday (last Monday in May), Christmas Day and Boxing Day;
- England and Wales, and Northern Ireland: Easter Monday, and the summer bank holiday on the last
  Monday in August;
- Scotland: 2nd January, the summer bank holiday on the first Monday in August, St Andrew's Day;
- Northern Ireland: St Patrick's Day and the Battle of the Boyne.
A fixed date that falls on a weekend moves to the next weekday not already a holiday (a substitute
day), which is how Christmas on a Saturday gives Monday 27 and Tuesday 28 December.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta

from app.integrations.govuk_bank_holidays import REGIONS

SOURCE = "calculated from the UK bank holiday rules"
MARK = " (expected)"


@dataclass(frozen=True)
class ExpectedHoliday:
    region: str
    on_date: date
    title: str


def easter_sunday(year: int) -> date:
    """The Gregorian Easter Sunday (the anonymous Meeus/Jones/Butcher algorithm)."""
    a = year % 19
    b, c = divmod(year, 100)
    d, e = divmod(b, 4)
    f = (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i, k = divmod(c, 4)
    m = (32 + 2 * e + 2 * i - h - k) % 7
    n = (a + 11 * h + 22 * m) // 451
    month, day = divmod(h + m - 7 * n + 114, 31)
    return date(year, month, day + 1)


def _first_monday(year: int, month: int) -> date:
    first = date(year, month, 1)
    return first + timedelta(days=(7 - first.weekday()) % 7)


def _last_monday(year: int, month: int) -> date:
    last = (date(year + month // 12, month % 12 + 1, 1)) - timedelta(days=1)
    return last - timedelta(days=last.weekday())


def _with_substitutes(fixed: list[tuple[date, str]]) -> list[tuple[date, str]]:
    """Fixed dates in order; one on a weekend moves to the next free weekday."""
    taken: set[date] = set()
    placed: list[tuple[date, str]] = []
    for day, title in fixed:
        moved = day
        while moved.weekday() >= 5 or moved in taken:
            moved += timedelta(days=1)
        taken.add(moved)
        placed.append((moved, title if moved == day else f"{title} (substitute day)"))
    return placed


def for_year(region: str, year: int) -> list[ExpectedHoliday]:
    """Every expected bank holiday in one region and year, in date order."""
    if region not in REGIONS:
        raise ValueError(f"unknown region {region}")
    easter = easter_sunday(year)
    days: list[tuple[date, str]] = [
        (easter - timedelta(days=2), "Good Friday"),
        (_first_monday(year, 5), "Early May bank holiday"),
        (_last_monday(year, 5), "Spring bank holiday"),
    ]
    new_year: list[tuple[date, str]] = [(date(year, 1, 1), "New Year's Day")]
    if region == "scotland":
        new_year.append((date(year, 1, 2), "2nd January"))
        days.append((_first_monday(year, 8), "Summer bank holiday"))
        days += _with_substitutes([(date(year, 11, 30), "St Andrew's Day")])
    else:
        days.append((easter + timedelta(days=1), "Easter Monday"))
        days.append((_last_monday(year, 8), "Summer bank holiday"))
    if region == "northern-ireland":
        days += _with_substitutes([(date(year, 3, 17), "St Patrick's Day")])
        days += _with_substitutes([(date(year, 7, 12), "Battle of the Boyne (Orangemen's Day)")])
    days += _with_substitutes(new_year)
    days += _with_substitutes(
        [(date(year, 12, 25), "Christmas Day"), (date(year, 12, 26), "Boxing Day")]
    )
    return [ExpectedHoliday(region, day, title + MARK) for day, title in sorted(days)]
