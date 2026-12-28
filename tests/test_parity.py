#!/usr/bin/env python3
"""The logic that exists twice, in Python for the crons and in TypeScript for the pages (#817).

Run: python3 -m unittest discover -s tests -v

Both suites read the same cases from tests/parity/*.json: this file and
web/src/__tests__/parity.test.ts. To change a rule, change the case, and both sides fail until both
follow. When the copies drift nothing errors: the push and the page just disagree.
"""

import json
import sys
import unittest
from datetime import date
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import _recurrence as recurrence  # noqa: E402
import _retention as retention  # noqa: E402
import _scorecard as scorecard  # noqa: E402
import _travel as travel  # noqa: E402
from _series_health import is_silent  # noqa: E402

day = date.fromisoformat


def load(name):
    return json.loads((ROOT / "tests" / "parity" / f"{name}.json").read_text())


class Parity(unittest.TestCase):
    maxDiff = None

    def test_travel(self):
        cases = load("travel")
        for c in cases["current_stay"]:
            with self.subTest(c["name"]):
                got = travel.find_current_stay(c["events"], day(c["today"]), ZoneInfo(c["tz"]))
                self.assertEqual(got, c["expect"])
        for c in cases["stay_days"]:
            with self.subTest(c["name"]):
                got = travel.stay_days(c["events"], day(c["start"]), day(c["end"]), ZoneInfo("UTC"))
                self.assertEqual(sorted(d.isoformat() for d in got), c["expect"])
        for c in cases["address"]:
            with self.subTest(c["location"]):
                self.assertEqual(travel.geocode_candidates(c["location"]), c["candidates"])
                self.assertEqual(travel.address_country(c["location"]), c["country"])
        for c in cases["stay_city"]:
            self.assertEqual(travel.stay_city(c["stay"]), c["expect"])

    def test_retention(self):
        cases = load("retention")
        self.assertEqual(retention.RETENTION_DAYS, cases["days"])
        for c in cases["floor"]:
            self.assertEqual(retention.retention_floor(day(c["today"])), day(c["expect"]))

    def test_series_health(self):
        for c in load("series_health")["silent"]:
            with self.subTest(c["name"]):
                self.assertEqual(is_silent(c["window"], c["rows"]), c["expect"])

    def test_recurrence(self):
        cases = load("recurrence")
        for c in cases["occurrences"]:
            with self.subTest(c["name"]):
                got = recurrence.occurrences_between(
                    freq=c["freq"], interval=c["interval"], byweekday=c["byweekday"],
                    starts_on=day(c["starts_on"]), ends_on=None,
                    window_start=day(c["window_start"]), window_end=day(c["window_end"]),
                )
                self.assertEqual([d.isoformat() for d in got], c["expect"])
        for c in cases["labels"]:
            with self.subTest(c["expect"]):
                got = recurrence.describe_cadence(
                    freq=c["freq"], interval=c["interval"], byweekday=c["byweekday"],
                    ends_on=day(c["ends_on"]) if c["ends_on"] else None,
                )
                self.assertEqual(got, c["expect"])
        for c in cases["warning_days"]:
            self.assertEqual(recurrence.warning_days(c["freq"], c["interval"]), c["expect"])

    def test_scorecard(self):
        cases = load("scorecard")
        for c in cases["cases"]:
            i = c["input"]
            got = scorecard.compute(
                day(cases["today"]), i.get("profile", {}), i.get("fitness", []),
                i.get("sessions", []), i.get("recovery", []), i.get("meals", []),
                i.get("plans", []), {day(d) for d in i.get("excluded", [])},
            )
            for key, want in c["expect"].items():
                with self.subTest(f"{c['name']}: {key}"):
                    if isinstance(want, float):
                        self.assertAlmostEqual(got[key], want)
                    else:
                        value = got[key]
                        self.assertEqual(value.isoformat() if isinstance(value, date) else value, want)


if __name__ == "__main__":
    unittest.main()
