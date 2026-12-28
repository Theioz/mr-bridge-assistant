#!/usr/bin/env python3
"""
One morning push: weather, last night's recovery, today's workout, today's planned meals and
due tasks.

Replaces three scripts that were scheduled nowhere (check_weather_alert.py, check_hrv_alert.py,
check_daily_alerts.py). Their alert logic survives as flagged lines here, so a storm or an HRV
drop still says so — inside the one push the user actually reads, instead of as separate pings.

compose() is pure (no I/O) so the wording and thresholds are unit-tested; main() gathers the
data. Any part that cannot be loaded says so in its own line rather than failing the push — a
summary with "weather unavailable" is more useful than no summary — but if NOTHING loads the
run fails, because that is a broken job, not a quiet morning.
"""
from __future__ import annotations

import os
import sys
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from _dates import today_local  # noqa: E402

# Weather alert thresholds (carried over from check_weather_alert.py).
PRECIP_IN = 0.2
HIGH_F = 95.0
LOW_F = 28.0
WIND_MPH = 30.0
DEFAULT_HRV_DROP_PCT = 20.0  # carried over from check_hrv_alert.py; profile key hrv_alert_threshold
DRY_RUN = "--dry-run" in sys.argv  # print what would be sent; no push, no heartbeat
MEAL_ORDER = {"breakfast": 0, "lunch": 1, "snack": 2, "dinner": 3}


def weather_line(w: dict | None) -> str:
    if not w:
        return "Weather: unavailable"
    def f(v):
        return "—" if v is None else f"{round(v)}°F"
    line = f"{f(w.get('temp'))} {w.get('condition', '')}, high {f(w.get('high'))} / low {f(w.get('low'))}"
    if w.get("location"):
        line += f" ({w['location']})"
    flags = []
    code = w.get("wmo_code")
    if code is not None and 95 <= code <= 99:
        flags.append("thunderstorms")
    if (w.get("precip_in") or 0) > PRECIP_IN:
        flags.append(f'{w["precip_in"]:.1f}" rain')
    if w.get("high") is not None and w["high"] > HIGH_F:
        flags.append("extreme heat")
    if w.get("low") is not None and w["low"] < LOW_F:
        flags.append("freezing low")
    if (w.get("wind_mph") or 0) > WIND_MPH:
        flags.append(f"wind {round(w['wind_mph'])} mph")
    return line + (f" — {', '.join(flags)}" if flags else "")


def recovery_line(rows: list[dict], hrv_drop_pct: float = DEFAULT_HRV_DROP_PCT) -> str:
    """rows: recovery_metrics, newest first. Oura lags a day, so the newest row IS last night."""
    if not rows:
        return "Recovery: no data"
    latest = rows[0]
    parts = []
    if latest.get("readiness") is not None:
        parts.append(f"readiness {latest['readiness']}")
    if latest.get("sleep_score") is not None:
        parts.append(f"sleep {latest['sleep_score']}")
    if latest.get("avg_hrv") is not None:
        parts.append(f"HRV {round(latest['avg_hrv'])} ms")
    line = "Recovery: " + (" · ".join(parts) if parts else "no scores")
    baseline = [r["avg_hrv"] for r in rows[1:8] if r.get("avg_hrv") is not None]
    if latest.get("avg_hrv") is not None and len(baseline) >= 3:
        base = sum(baseline) / len(baseline)
        drop = (base - latest["avg_hrv"]) / base * 100 if base else 0
        if drop > hrv_drop_pct:
            line += f" — HRV {round(drop)}% below your 7-day baseline, go easy"
    return line


def compose(
    today: date,
    weather: dict | None,
    recovery: list[dict],
    workouts: list[dict],
    meals: list[dict],
    tasks_due: int,
    hrv_drop_pct: float = DEFAULT_HRV_DROP_PCT,
    travel: dict | None = None,
) -> tuple[str, str]:
    """`travel` is {"city", "until"} while a "Stay at ..." event covers today (scripts/_travel.py).
    It leads the summary, and an empty meal plan is then expected rather than a gap to report."""
    lines = []
    if travel:
        until = date.fromisoformat(travel["until"]).strftime("%b %-d") if travel.get("until") else None
        lines.append(f"Traveling: {travel['city']}" + (f" until {until}" if until else ""))
    lines += [weather_line(weather), recovery_line(recovery, hrv_drop_pct)]
    active = [w for w in workouts if w.get("status") != "cancelled"]
    lines.append("Workout: " + (", ".join(w.get("name") or "planned session" for w in active) if active else "rest day"))
    planned = sorted(
        (m for m in meals if m.get("status") == "planned"),
        key=lambda m: MEAL_ORDER.get(m.get("meal_type", ""), 9),
    )
    if planned:
        lines.append("Meals: " + "; ".join(f"{m.get('meal_type', 'meal')} {m.get('label') or 'planned'}" for m in planned))
    elif not travel:
        lines.append("Meals: nothing planned")
    if tasks_due:
        lines.append(f"Tasks: {tasks_due} due or overdue")
    return f"Today · {today.strftime('%a %b %-d')}", "\n".join(lines)


def find_stay_today(client, uid: str, today: date) -> dict | None:
    """The "Stay at ..." event covering today, read from Google Calendar; None on any failure."""
    from datetime import datetime

    from _dates import user_tz
    from _google import access_token, all_events
    from _travel import find_current_stay

    try:
        tz = user_tz()
        start = datetime(today.year, today.month, today.day, tzinfo=tz)
        token = access_token(client, uid)
        # Google returns events OVERLAPPING the window, so a stay that began last week is included.
        events = [e for _cal, e in all_events(token, start.isoformat(), (start + timedelta(days=1)).isoformat())]
        return find_current_stay(events, today, tz)
    except Exception as e:  # noqa: BLE001 — travel mode is an enhancement, never a failure
        print(f"[morning_summary] travel lookup skipped: {e}", file=sys.stderr)
        return None


COUNTRY_ALIASES = {"usa": "united states", "us": "united states", "uk": "united kingdom"}


def geocode_stay(stay: dict) -> tuple[float, float, str] | None:
    """(lat, lon, label) for the stay's location: the first place-name candidate that geocodes
    INSIDE the address's country ("Melbourne" from an Australian address must not land in Florida).
    Mirror of web/src/lib/weather/geocode.ts geocodeFirst with preferCountry."""
    import json
    import urllib.parse
    import urllib.request

    from _travel import address_country, geocode_candidates

    country = (address_country(stay.get("location")) or "").lower()
    want = COUNTRY_ALIASES.get(country, country)
    for cand in geocode_candidates(stay.get("location")):
        url = ("https://geocoding-api.open-meteo.com/v1/search"
               f"?name={urllib.parse.quote(cand)}&count=10&language=en&format=json")
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "mr-bridge/1.0"})
            with urllib.request.urlopen(req, timeout=15) as resp:
                results = json.load(resp).get("results") or []
        except Exception:  # noqa: BLE001 — try the next candidate
            continue
        for r in results:
            if not want or (r.get("country") or "").lower() == want or (r.get("country_code") or "").lower() == want:
                label = r.get("name", cand) + (f", {r['admin1']}" if r.get("admin1") else "")
                return float(r["latitude"]), float(r["longitude"]), label
    print(f"[morning_summary] could not place stay {stay.get('name')!r}; using home weather", file=sys.stderr)
    return None


def main() -> int:
    from fetch_weather import fetch_weather
    from _push import push
    from _travel import stay_city
    from _supabase import get_client, get_owner_user_id

    client = get_client()
    uid = get_owner_user_id()
    today = today_local()
    iso = today.isoformat()
    loaded = 0

    # Travel mode: a "Stay at ..." event covering today moves the forecast to the stay and
    # quiets the empty-meal-plan line. Read-only — no profile key is written, so home weather
    # returns on its own when the event ends. Any failure here means "not traveling".
    stay = find_stay_today(client, uid, today)
    travel = {"city": stay_city(stay), "until": stay["end"]} if stay else None
    away = geocode_stay(stay) if stay else None

    try:
        if away:
            lat, lon, label = away
            weather = fetch_weather(lat=lat, lon=lon)
            weather["location"] = label
        else:
            weather = fetch_weather(client=client, owner_user_id=uid)
        loaded += 1
    except Exception as e:  # noqa: BLE001
        print(f"[morning_summary] weather failed: {e}", file=sys.stderr)
        weather = None

    def q(fn, label):
        nonlocal loaded
        try:
            out = fn()
            loaded += 1
            return out
        except Exception as e:  # noqa: BLE001 — one missing section must not kill the summary
            print(f"[morning_summary] {label} failed: {e}", file=sys.stderr)
            return None

    recovery = q(lambda: client.table("recovery_metrics").select("date, readiness, sleep_score, avg_hrv")
                 .eq("user_id", uid).gte("date", (today - timedelta(days=9)).isoformat())
                 .order("date", desc=True).execute().data, "recovery") or []
    workouts = q(lambda: client.table("workout_plans").select("name, status")
                 .eq("user_id", uid).eq("date", iso).execute().data, "workouts") or []
    meal_rows = q(lambda: client.table("meal_plans").select("meal_type, status, name, recipes(name), cooks(name)")
                  .eq("user_id", uid).eq("date", iso).execute().data, "meals") or []
    meals = [{**m, "label": m.get("name") or (m.get("recipes") or {}).get("name") or (m.get("cooks") or {}).get("name")}
             for m in meal_rows]
    due = q(lambda: client.table("tasks").select("id", count="exact").eq("user_id", uid)
            .eq("status", "active").lte("due_date", iso).execute().count, "tasks") or 0
    threshold_rows = q(lambda: client.table("profile").select("value").eq("user_id", uid)
                       .eq("key", "hrv_alert_threshold").execute().data, "profile") or []
    try:
        threshold = float(threshold_rows[0]["value"]) if threshold_rows else DEFAULT_HRV_DROP_PCT
    except (TypeError, ValueError):
        threshold = DEFAULT_HRV_DROP_PCT

    if loaded == 0:
        raise RuntimeError("no section of the morning summary could be loaded")

    title, body = compose(today, weather, recovery, workouts, meals, due, threshold, travel)
    if DRY_RUN:
        print(f"[dry-run] {title}\n{body}")
        return 0
    app_url = os.environ.get("APP_URL", "").rstrip("/")
    training = any(w.get("status") != "cancelled" for w in workouts)
    push(title, body, type_="morning_summary", click_url=f"{app_url}/dashboard" if app_url else None,
         button=("Today's workout", f"{app_url}/fitness?tab=workouts") if app_url and training else None,
         client=client, user_id=uid)
    print(f"[morning_summary] sent: {title}")
    return 0


if __name__ == "__main__":
    if DRY_RUN:
        sys.exit(main())
    from _joblog import job

    with job("cron:morning_summary"):
        sys.exit(main())
