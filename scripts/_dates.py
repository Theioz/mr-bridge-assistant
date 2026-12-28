"""The user's calendar date, not the host's.

compute-core's clock is UTC, so `date.today()` rolls over at 17:00 PT (16:00 in PDT). Every
script that used it spent each evening one day ahead: the session briefing labelled the
coming day "today", printed that morning's readiness as "last night", and hid the current
day's meal plan rows because they fell before the "today forward" cutoff.

Stdlib-only on purpose, so `coach_check.py` and the tests can import it without the
`_supabase`/dotenv dependencies. The web app's equivalent is `web/src/lib/timezone.ts`.
"""
from __future__ import annotations

import json
import os
import sys
import urllib.parse
import urllib.request
from datetime import date, datetime
from functools import lru_cache
from zoneinfo import ZoneInfo

DEFAULT_TZ = "America/Los_Angeles"


@lru_cache(maxsize=1)
def _read_override(url: str, key: str, owner: str) -> str:
    """The zone set in the app while travelling (#805), or "". Asked once per run."""
    query = urllib.parse.urlencode(
        {"select": "value", "key": "eq.timezone", "user_id": f"eq.{owner}"}
    )
    request = urllib.request.Request(
        f"{url.rstrip('/')}/rest/v1/profile?{query}",
        headers={"apikey": key, "Authorization": f"Bearer {key}"},
    )
    try:
        with urllib.request.urlopen(request, timeout=5) as response:
            rows = json.load(response)
        return (rows[0]["value"] or "") if rows else ""
    except (OSError, ValueError) as err:
        # A reminder on home time is better than none.
        print(f"time zone: using home, could not read the setting: {err}", file=sys.stderr)
        return ""


def user_tz() -> ZoneInfo:
    # Read at call time, not import time: scripts load `.env` (via _supabase) after importing this.
    home = ZoneInfo(os.environ.get("USER_TIMEZONE") or DEFAULT_TZ)
    env = [os.environ.get(k) for k in ("SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "OWNER_USER_ID")]
    if not all(env):
        return home
    override = _read_override(*env)
    try:
        return ZoneInfo(override) if override else home
    except (KeyError, ValueError):
        print(f"time zone: using home, {override!r} is not a time zone", file=sys.stderr)
        return home


def today_local() -> date:
    return datetime.now(user_tz()).date()
