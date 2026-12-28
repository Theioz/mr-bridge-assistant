#!/usr/bin/env python3
"""Tests for the push-only half of scripts/_scorecard.py: its wording, and which weigh-ins a trip
rules out. The arithmetic is in tests/test_parity.py, with the /weekly page's copy of it.

Run: python3 -m unittest discover -s tests -v
"""

import sys
import unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))

import _scorecard as sc  # noqa: E402
import _travel as travel  # noqa: E402

class TestRender(unittest.TestCase):
    def test_pre_agreed_signal_only_at_three_of_four(self):
        c = sc.compute(date(2026, 10, 25), {}, [], [], [], [], [])
        self.assertFalse(any("moderation" in line for line in sc.render(c, 2)))
        self.assertTrue(any("moderation" in line for line in sc.render(c, 3)))


class TestTripWeighIns(unittest.TestCase):
    def test_stay_plus_three_days(self):
        away = {date(2026, 10, 10), date(2026, 10, 11)}
        ex = travel.excluded_weigh_ins(away)
        self.assertEqual(ex, away | {date(2026, 10, 12), date(2026, 10, 13), date(2026, 10, 14)})


if __name__ == "__main__":
    unittest.main()
