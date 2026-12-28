#!/usr/bin/env python3
"""Tests for scripts/_dates.py.

Run: python3 -m unittest discover -s tests -v

WHY THIS EXISTS

compute-core runs in UTC. `date.today()` there rolls over at 17:00 PDT, and every script that
used it spent each evening a day ahead: the briefing called tomorrow "today", printed the
morning's readiness as "last night", and hid the current day's meal plan (2026-09-25).
"""

import contextlib
import io
import json
import os
import sys
import unittest
from datetime import date, datetime, timedelta, timezone
from unittest import mock
from zoneinfo import ZoneInfo

sys.path.insert(0, os.path.join(os.path.dirname(__file__), os.pardir, "scripts"))
import _dates  # noqa: E402
import at_local  # noqa: E402

# 2026-09-26 03:40 UTC == 2026-09-25 20:40 PDT — the instant the bug was caught.
EVENING_UTC = datetime(2026, 9, 26, 3, 40, tzinfo=timezone.utc)


class _FrozenDatetime(datetime):
    @classmethod
    def now(cls, tz=None):
        return EVENING_UTC.astimezone(tz) if tz else EVENING_UTC.replace(tzinfo=None)


class TodayLocal(unittest.TestCase):
    def _today(self, tz):
        env = {"USER_TIMEZONE": tz} if tz is not None else {}
        with mock.patch.dict(os.environ, env, clear=False), \
                mock.patch.object(_dates, "datetime", _FrozenDatetime):
            if tz is None:
                os.environ.pop("USER_TIMEZONE", None)
            return _dates.today_local()

    def test_pacific_evening_is_still_the_same_day(self):
        self.assertEqual(self._today("America/Los_Angeles"), date(2026, 9, 25))

    def test_unset_defaults_to_pacific_not_host_utc(self):
        self.assertEqual(self._today(None), date(2026, 9, 25))

    def test_empty_string_defaults_to_pacific(self):
        self.assertEqual(self._today(""), date(2026, 9, 25))

    def test_honours_other_zones(self):
        self.assertEqual(self._today("UTC"), date(2026, 9, 26))

    def test_the_zone_set_in_the_app_wins(self):
        for stored, expected in (
            ([{"value": "Asia/Tokyo"}], date(2026, 9, 26)),
            ([], date(2026, 9, 25)),
            ([{"value": None}], date(2026, 9, 25)),
            ([{"value": "Mars/Olympus"}], date(2026, 9, 25)),
        ):
            with self.subTest(stored=stored):
                self.assertEqual(self._today_with(io.BytesIO(json.dumps(stored).encode())), expected)

    def test_an_unreachable_database_means_home(self):
        self.assertEqual(self._today_with(OSError("down")), date(2026, 9, 25))

    def _today_with(self, answer):
        env = {"SUPABASE_URL": "http://db", "SUPABASE_SERVICE_ROLE_KEY": "k", "OWNER_USER_ID": "u"}
        _dates._read_override.cache_clear()
        self.addCleanup(_dates._read_override.cache_clear)
        with mock.patch.dict(os.environ, env), \
                mock.patch.object(_dates.urllib.request, "urlopen", side_effect=[answer]), \
                contextlib.redirect_stderr(io.StringIO()):
            return self._today("America/Los_Angeles")


class AtLocal(unittest.TestCase):
    """The hourly cron gate: runs the command once, at the owner's hour."""

    def test_only_the_chosen_hour(self):
        evening = EVENING_UTC.astimezone(ZoneInfo("America/Los_Angeles"))  # Friday 20:40
        self.assertTrue(at_local.due(evening, [20], []))
        self.assertTrue(at_local.due(evening, [9, 20], ["fri"]))
        self.assertFalse(at_local.due(evening, [19], []))
        self.assertFalse(at_local.due(evening, [20], ["sat"]))

    def test_the_day_is_the_owners_too(self):
        tokyo = EVENING_UTC.astimezone(ZoneInfo("Asia/Tokyo"))  # Saturday 12:40
        self.assertTrue(at_local.due(tokyo, [12], ["sat"]))

    def test_every_job_runs_once_a_day_through_a_clock_change(self):
        for start in (datetime(2026, 3, 8, tzinfo=timezone.utc), datetime(2026, 11, 1, tzinfo=timezone.utc)):
            for hour in (7, 8, 9, 17, 18, 19, 20):
                runs = [
                    local.date()
                    for i in range(72)
                    for local in [(start + timedelta(hours=i)).astimezone(ZoneInfo("America/Los_Angeles"))]
                    if at_local.due(local, [hour], [])
                ]
                self.assertEqual(len(runs), 3)
                self.assertEqual(len(set(runs)), 3)


if __name__ == "__main__":
    unittest.main()
