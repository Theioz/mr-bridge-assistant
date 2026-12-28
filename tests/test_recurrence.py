#!/usr/bin/env python3
"""Tests for occurrence generation in scripts/_recurrence.py.

Run: python3 -m unittest discover -s tests -v

WHY THIS EXISTS

A recurrence bug is silent. A series that emits the wrong dates still emits *plausible* dates —
chores appear, they can be ticked off, nothing errors. The way you find out is that the aquarium
gets dosed on Saturdays, or a monthly chore walks forward three days every February until it means
nothing. Both of those come from arithmetic that looks obviously right when you read it.

The dates themselves are in tests/test_parity.py, with the web app's copy of the generator. Pinned
here is what only this copy does or refuses:
  - dates derive from starts_on, never from the previous occurrence (no drift on late completion)
  - ends_on is inclusive and hard-stops generation
  - a bad frequency or interval raises instead of looping
"""

import sys
import unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))

# _recurrence imports nothing outside the stdlib, so this runs on a bare interpreter.
from _recurrence import dow, occurrences_between  # noqa: E402


def occ(**kw):
    """occurrences_between with the window defaulted to the series' own lifetime."""
    kw.setdefault("byweekday", None)
    kw.setdefault("ends_on", None)
    kw.setdefault("window_start", kw["starts_on"])
    kw.setdefault("window_end", date(2027, 1, 1))
    return occurrences_between(**kw)


class TestDayOfWeek(unittest.TestCase):
    def test_sunday_is_zero(self):
        # 2026-08-23 is a Sunday. The 0=Sun convention has to match Postgres/JS, not Python's Mon=0.
        self.assertEqual(dow(date(2026, 8, 23)), 0)
        self.assertEqual(dow(date(2026, 8, 24)), 1)
        self.assertEqual(dow(date(2026, 8, 29)), 6)


class TestEndsOn(unittest.TestCase):
    def test_ends_on_is_inclusive(self):
        got = occ(
            freq="daily",
            interval=1,
            starts_on=date(2026, 8, 24),
            ends_on=date(2026, 8, 26),
            window_end=date(2026, 12, 31),
        )
        self.assertEqual(got, [date(2026, 8, 24), date(2026, 8, 25), date(2026, 8, 26)])

    def test_past_ends_on_yields_nothing(self):
        got = occurrences_between(
            freq="weekly",
            interval=1,
            byweekday=[0],
            starts_on=date(2026, 1, 4),
            ends_on=date(2026, 6, 30),
            window_start=date(2026, 8, 24),
            window_end=date(2026, 9, 7),
        )
        self.assertEqual(got, [])


class TestNoDriftOnLateCompletion(unittest.TestCase):
    def test_dates_are_absolute_not_relative(self):
        """The whole reason a series table exists rather than a repeat_days column.

        Generating the same series over two different windows must produce identical dates for the
        overlapping stretch. Nothing about when an occurrence was completed can enter into it,
        because completion is not an input here at all.
        """
        early = occurrences_between(
            freq="weekly", interval=1, byweekday=[0],
            starts_on=date(2026, 8, 23), ends_on=None,
            window_start=date(2026, 8, 23), window_end=date(2026, 10, 31),
        )
        late = occurrences_between(
            freq="weekly", interval=1, byweekday=[0],
            starts_on=date(2026, 8, 23), ends_on=None,
            window_start=date(2026, 9, 15), window_end=date(2026, 10, 31),
        )
        self.assertEqual([d for d in early if d >= date(2026, 9, 15)], late)


class TestValidation(unittest.TestCase):
    def test_bad_freq_raises(self):
        with self.assertRaises(ValueError):
            occ(freq="yearly", interval=1, starts_on=date(2026, 8, 24))

    def test_zero_interval_raises(self):
        with self.assertRaises(ValueError):
            occ(freq="daily", interval=0, starts_on=date(2026, 8, 24))


if __name__ == "__main__":
    unittest.main()
