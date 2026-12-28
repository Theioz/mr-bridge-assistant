#!/usr/bin/env python3
"""Tests for the morning summary's wording while travelling (#761). Finding the stay and reading
its address are covered by tests/test_parity.py, with the dashboard's copy of that logic.

Run: python3 -m unittest discover -s tests -v

Stdlib only, like the rest of tests/: no Supabase, no network.
"""

import sys
import unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))

import check_morning_summary as ms  # noqa: E402

class MorningSummaryWhileTraveling(unittest.TestCase):
    W = {"temp": 64, "condition": "Partly Cloudy", "high": 70, "low": 55, "wmo_code": 2,
         "precip_in": 0, "wind_mph": 9, "location": "Melbourne, Victoria"}

    def test_traveling_line_leads_and_empty_plan_is_not_reported(self):
        _, body = ms.compose(date(2026, 10, 12), self.W, [], [], [], 0,
                             travel={"city": "Melbourne", "until": "2026-10-15"})
        lines = body.splitlines()
        self.assertEqual(lines[0], "Traveling: Melbourne until Oct 15")
        self.assertIn("(Melbourne, Victoria)", lines[1])
        self.assertNotIn("Meals: nothing planned", body)

    def test_planned_meals_still_listed_while_traveling(self):
        _, body = ms.compose(date(2026, 10, 12), self.W, [], [],
                             [{"meal_type": "dinner", "status": "planned", "label": "Room service"}], 0,
                             travel={"city": "Melbourne", "until": "2026-10-15"})
        self.assertIn("Meals: dinner Room service", body)

    def test_at_home_unchanged(self):
        _, body = ms.compose(date(2026, 10, 12), self.W, [], [], [], 0)
        self.assertNotIn("Traveling", body)
        self.assertIn("Meals: nothing planned", body)


if __name__ == "__main__":
    unittest.main()
