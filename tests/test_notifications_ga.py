#!/usr/bin/env python3
"""Tests for the GA notification rework (#761): the morning summary, the stale-signal check, and
the single push path.

Run: python3 -m unittest discover -s tests -v

WHY THIS EXISTS

Every one of these replaces a job whose failure was invisible: weather, HRV and birthday alerts
that were scheduled nowhere; a birthday script that could not import on the host; a push log that
printed the ntfy topic; an in-app history that missed most pushes. These tests pin the behaviour
that makes failure visible: wording flags, staleness, and a push that raises when undelivered.
Stdlib only, like the rest of tests/: no Supabase, no network.
"""

import io
import json
import os
import sys
import unittest
import urllib.error
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))

import _push  # noqa: E402
import check_morning_summary as ms  # noqa: E402
import check_stale_signals as stale  # noqa: E402


class MorningSummary(unittest.TestCase):
    def test_quiet_day_reads_plainly(self):
        title, body = ms.compose(
            date(2026, 10, 13),
            {"temp": 61, "condition": "Clear", "high": 68, "low": 52, "wmo_code": 0,
             "precip_in": 0, "wind_mph": 8, "location": "San Francisco"},
            [{"readiness": 81, "sleep_score": 84, "avg_hrv": 50}],
            [{"name": "Upper A", "status": "planned"}],
            [{"meal_type": "dinner", "status": "planned", "label": "Salmon bowl"},
             {"meal_type": "lunch", "status": "planned", "label": "Chicken + beans"}],
            0,
        )
        self.assertEqual(title, "Today · Tue Oct 13")
        self.assertIn("61°F Clear, high 68°F / low 52°F (San Francisco)", body)
        self.assertIn("Workout: Upper A", body)
        # Meals in eating order, not insertion order.
        self.assertIn("Meals: lunch Chicken + beans; dinner Salmon bowl", body)
        self.assertNotIn("Tasks:", body)
        self.assertNotIn("—", body.splitlines()[0])  # no weather flags on a quiet day

    def test_weather_flags_carry_over_from_the_old_alert(self):
        line = ms.weather_line({"temp": 70, "condition": "Thunderstorm", "high": 97, "low": 70,
                                "wmo_code": 95, "precip_in": 0.6, "wind_mph": 35})
        for flag in ("thunderstorms", '0.6" rain', "extreme heat", "wind 35 mph"):
            self.assertIn(flag, line)

    def test_hrv_drop_is_flagged_against_the_7_day_baseline(self):
        rows = [{"readiness": 60, "sleep_score": 70, "avg_hrv": 35}] + [{"avg_hrv": 50}] * 7
        self.assertIn("30% below your 7-day baseline", ms.recovery_line(rows, 20))
        # Under the threshold: no flag.
        self.assertNotIn("baseline", ms.recovery_line([{"avg_hrv": 45}] + [{"avg_hrv": 50}] * 7, 20))
        # Too little history to call a baseline: no flag.
        self.assertNotIn("baseline", ms.recovery_line([{"avg_hrv": 20}, {"avg_hrv": 50}], 20))

    def test_missing_sections_say_so_and_cancelled_workouts_are_rest(self):
        _, body = ms.compose(date(2026, 10, 13), None, [], [{"name": "Legs", "status": "cancelled"}], [], 2)
        self.assertIn("Weather: unavailable", body)
        self.assertIn("Recovery: no data", body)
        self.assertIn("Workout: rest day", body)
        self.assertIn("Meals: nothing planned", body)
        self.assertIn("Tasks: 2 due or overdue", body)


class StaleSignals(unittest.TestCase):
    now = datetime(2026, 10, 13, 12, tzinfo=timezone.utc)
    jobs = [
        {"source": "oura", "label": "Oura sync", "maxAgeHours": 48},
        {"source": "cron:birthday", "label": "Birthday alerts", "maxAgeHours": 48},
        {"source": "cron:stale_check", "label": "Stale checker", "maxAgeHours": 24},
    ]

    def test_flags_a_job_that_worked_then_stopped_but_not_never_run_or_itself(self):
        # Never-run jobs are excluded: after a deploy every new heartbeat is empty, and paging for
        # them all would be noise. Kuma's per-job heartbeat covers "never runs".
        out = stale.evaluate(self.jobs, {"oura": self.now - timedelta(hours=50)}, self.now)
        self.assertEqual({j["source"] for j in out}, {"oura"})

    def test_fresh_job_is_fine(self):
        last = {"oura": self.now - timedelta(hours=3), "cron:birthday": self.now - timedelta(hours=20)}
        self.assertEqual(stale.evaluate(self.jobs, last, self.now), [])

    def test_description_is_human(self):
        j = {"label": "Oura sync", "maxAgeHours": 48, "lastOk": self.now - timedelta(hours=72)}
        self.assertEqual(stale.describe(j, self.now), "Oura sync: last success 3.0 days ago (expected within 48 h)")
        self.assertIn("never succeeded", stale.describe({"label": "X", "maxAgeHours": 1, "lastOk": None}, self.now))

    def test_registry_is_valid_and_includes_every_scheduled_python_job(self):
        sources = {j["source"] for j in stale.load_jobs()}
        for s in ("cron:morning_summary", "cron:task_due", "cron:birthday", "cron:coach_check",
                  "cron:spawn_tasks", "cron:purge_tasks", "cron:series_expiring", "cron:stale_check",
                  "cron:journal_reminder"):
            self.assertIn(s, sources)


class Push(unittest.TestCase):
    def test_refuses_without_a_topic(self):
        with mock.patch.dict(os.environ, {"NTFY_TOPIC": ""}):
            with self.assertRaises(_push.PushError):
                _push.send_ntfy("t", "m")

    def test_http_error_raises_and_the_log_never_contains_the_topic(self):
        logged = []
        err = urllib.error.HTTPError("u", 500, "boom", {}, io.BytesIO())
        with mock.patch.dict(os.environ, {"NTFY_TOPIC": "secret-topic-123", "NTFY_TOKEN": "tk_secret"}), \
                mock.patch.object(_push, "RETRY_DELAYS", (0, 0)), \
                mock.patch.object(_push.urllib.request, "urlopen", side_effect=err), \
                mock.patch.object(_push, "_log", side_effect=logged.append):
            with self.assertRaises(_push.PushError):
                _push.send_ntfy("Title", "msg")
        self.assertTrue(logged)
        self.assertFalse(any("secret-topic-123" in line or "tk_secret" in line for line in logged))

    def test_a_button_is_sent_as_an_ntfy_view_action(self):
        sent = []
        with mock.patch.dict(os.environ, {"NTFY_TOPIC": "t"}), \
                mock.patch.object(_push, "_post_once", side_effect=lambda r: sent.append(r) or 200):
            _push.send_ntfy("Title", "msg", "https://app.example/dashboard",
                            ("Today's workout", "https://app.example/fitness?tab=workouts"))
            _push.send_ntfy("Title", "msg")
        action = json.loads(sent[0].get_header("Actions"))[0]
        self.assertEqual((action["action"], action["label"], action["url"]),
                         ("view", "Today's workout", "https://app.example/fitness?tab=workouts"))
        self.assertIsNone(sent[1].get_header("Actions"))

    def test_history_failure_does_not_undo_a_delivered_push(self):
        class Boom:
            def table(self, _):
                raise RuntimeError("db down")
        with mock.patch.object(_push, "send_ntfy", return_value=200), mock.patch.object(_push, "_log"):
            _push.push("t", "m", client=Boom(), user_id="u")  # must not raise


def _ok_response(status=200):
    resp = mock.MagicMock()
    resp.__enter__.return_value.status = status
    return resp


class PushDelivery(unittest.TestCase):
    """Where send_ntfy sends, with what credentials, and when it retries (#1059)."""

    def setUp(self):
        patches = [
            mock.patch.object(_push, "RETRY_DELAYS", (0, 0)),
            mock.patch.object(_push, "_log"),
        ]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)

    def _send(self, env, side_effect):
        base = {"NTFY_TOPIC": "topic", "NTFY_URL": "", "NTFY_TOKEN": "", "NTFY_RESOLVE": ""}
        base.update(env)
        with mock.patch.dict(os.environ, base), \
                mock.patch.object(_push.urllib.request, "urlopen", side_effect=side_effect) as m:
            try:
                return _push.send_ntfy("T", "m"), m
            except _push.PushError as e:
                return e, m

    def test_defaults_to_public_ntfy_with_no_auth(self):
        _, m = self._send({}, [_ok_response()])
        req = m.call_args.args[0]
        self.assertEqual(req.full_url, "https://ntfy.sh/topic")
        self.assertIsNone(req.get_header("Authorization"))

    def test_ntfy_url_and_token_are_used(self):
        _, m = self._send({"NTFY_URL": "https://ntfy.example.test/", "NTFY_TOKEN": "tk_x"}, [_ok_response()])
        req = m.call_args.args[0]
        self.assertEqual(req.full_url, "https://ntfy.example.test/topic")
        self.assertEqual(req.get_header("Authorization"), "Bearer tk_x")

    def test_connection_reset_is_retried_until_delivered(self):
        reset = urllib.error.URLError(ConnectionResetError(104, "Connection reset by peer"))
        status, m = self._send({}, [reset, reset, _ok_response()])
        self.assertEqual(status, 200)
        self.assertEqual(m.call_count, 3)

    def test_gives_up_after_the_last_retry(self):
        reset = urllib.error.URLError(ConnectionResetError(104, "Connection reset by peer"))
        err, m = self._send({}, [reset, reset, reset])
        self.assertIsInstance(err, _push.PushError)
        self.assertEqual(m.call_count, 3)

    def test_server_error_is_retried(self):
        e503 = urllib.error.HTTPError("u", 503, "busy", {}, io.BytesIO())
        status, m = self._send({}, [e503, _ok_response()])
        self.assertEqual((status, m.call_count), (200, 2))

    def test_auth_failure_is_not_retried(self):
        e403 = urllib.error.HTTPError("u", 403, "forbidden", {}, io.BytesIO())
        err, m = self._send({}, [e403, _ok_response()])
        self.assertIsInstance(err, _push.PushError)
        self.assertIn("403", str(err))
        self.assertEqual(m.call_count, 1)

    def test_resolve_pins_only_the_named_host_and_is_undone(self):
        seen = []
        real = _push.socket.getaddrinfo

        def record(h, *a, **k):
            seen.append(h)
            return []

        with mock.patch.object(_push.socket, "getaddrinfo", record):
            with _push._resolve_pin("ntfy.example.test:192.0.2.7"):
                _push.socket.getaddrinfo("ntfy.example.test", 443)
                _push.socket.getaddrinfo("other.test", 443)
            self.assertIs(_push.socket.getaddrinfo, record)
        self.assertEqual(seen, ["192.0.2.7", "other.test"])
        self.assertIs(_push.socket.getaddrinfo, real)

    def test_malformed_resolve_is_refused(self):
        err, m = self._send({"NTFY_RESOLVE": "no-ip-here"}, [_ok_response()])
        self.assertIsInstance(err, _push.PushError)
        self.assertEqual(m.call_count, 0)


if __name__ == "__main__":
    unittest.main()
