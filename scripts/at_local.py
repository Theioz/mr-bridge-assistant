#!/usr/bin/env python3
"""Run a command only when it is a given hour where the owner is (#805).

    30 * * * * at_local.py 7 -- heartbeat mrb-morning-summary '...'
    0 * * * * at_local.py --days mon,wed,sat 20 -- <command>

Schedule it every hour. It exits 0 without running anything outside the hour, and otherwise
becomes the command, so the exit code and output are the command's own. Put it OUTSIDE the
heartbeat wrapper: then the monitor still hears from the job once a day, not every hour.

Crossing time zones can skip an hour or meet it twice, once per trip.
"""
from __future__ import annotations

import argparse
import os
import sys
from datetime import datetime

from _dates import user_tz

DAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")


def due(now: datetime, hours: list[int], days: list[str]) -> bool:
    return now.hour in hours and (not days or DAYS[now.weekday()] in days)


def _hours(text: str) -> list[int]:
    hours = [int(h) for h in text.split(",")]
    if not all(0 <= h <= 23 for h in hours):
        raise argparse.ArgumentTypeError("hours are 0 to 23")
    return hours


def _days(text: str) -> list[str]:
    days = text.lower().split(",")
    if not set(days) <= set(DAYS):
        raise argparse.ArgumentTypeError(f"days are {', '.join(DAYS)}")
    return days


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--days", type=_days, default=[], help="mon,tue,... (default: every day)")
    parser.add_argument("hours", type=_hours, help="local hour, or several: 9,17")
    parser.add_argument("command", nargs="+")
    args = parser.parse_args()

    import _supabase  # noqa: F401  (loads .env)

    if due(datetime.now(user_tz()), args.hours, args.days):
        os.execvp(args.command[0], args.command)


if __name__ == "__main__":
    sys.exit(main())
