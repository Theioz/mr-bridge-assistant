"""
The one way a script notifies the user: an ntfy push AND a row in `notifications`.

Import:  from _push import push
CLI:     python3 scripts/_push.py --title T --message M [--click-url U] [--type T]
         (scripts/notify.sh is now a thin wrapper around this.)

WHY ONE PATH. Before this, delivery and history were separate: notify.sh posted to ntfy, and only
some scripts also called log_notification. The task-due alerts and coach nudges fired for weeks
(see ~/.mr-bridge/notify.log) while the in-app Notifications page showed nothing but recipe
audits — so the page read as "notifications are broken" when they were not. Every push now
writes both, or says loudly which half failed.

WHAT FAILURE LOOKS LIKE. `push` raises PushError when ntfy does not accept the message — the
caller should let that propagate so cron sees a non-zero exit. A failed history insert is
reported on stderr but does not raise: the user still got the push, which is the half that
matters.

The delivery log (~/.mr-bridge/notify.log) records title, type, click URL and HTTP status. It
deliberately does NOT record the ntfy topic or token: on public ntfy.sh the topic is the only
secret, and the old log line printed it on every send.

WHERE IT SENDS. `NTFY_URL` (default https://ntfy.sh) names the server, so a self-hosted ntfy keeps
health figures off the public service. `NTFY_TOKEN`, if set, is sent as a bearer token for
servers with access control. `NTFY_RESOLVE=host:ip` pins the server's hostname to one address,
like curl's --resolve: the connection goes to `ip`, while TLS still verifies the certificate for
`host`. Use it when the name only resolves somewhere this host cannot route to.

RETRIES. A connection reset or timeout, a 429 or a 5xx is retried after RETRY_DELAYS seconds;
any other status fails at once, because a bad topic or token will not fix itself. Public
ntfy.sh dropped about one send in five days with ECONNRESET, and every drop was a lost push.
"""
from __future__ import annotations

import argparse
import json
import contextlib
import os
import socket
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

LOG_FILE = Path.home() / ".mr-bridge" / "notify.log"
DEFAULT_NTFY_URL = "https://ntfy.sh"
TIMEOUT_SECS = 15
RETRY_DELAYS = (2, 5)  # seconds before the 2nd and 3rd attempt


class PushError(RuntimeError):
    pass


def _log(line: str) -> None:
    try:
        LOG_FILE.parent.mkdir(parents=True, exist_ok=True)
        with LOG_FILE.open("a") as f:
            f.write(f"[{datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}] {line}\n")
    except OSError as e:  # a log we cannot write must not block the push itself
        print(f"[push] could not write {LOG_FILE}: {e}", file=sys.stderr)


@contextlib.contextmanager
def _resolve_pin(spec: str):
    """Within the block, resolve the host in `spec` ("host:ip") to ip. No-op when spec is empty."""
    host, sep, ip = spec.strip().partition(":")
    if not (sep and host and ip):
        if spec.strip():
            raise PushError("NTFY_RESOLVE must look like host:ip")
        yield
        return
    real = socket.getaddrinfo

    def pinned(h, *args, **kwargs):
        return real(ip if h == host else h, *args, **kwargs)

    socket.getaddrinfo = pinned
    try:
        yield
    finally:
        socket.getaddrinfo = real


def _post_once(req: urllib.request.Request) -> int:
    """One POST. Returns the HTTP status; raises URLError/TimeoutError/OSError on network failure."""
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT_SECS) as resp:
            return resp.status
    except urllib.error.HTTPError as e:
        return e.code


def _retryable(status: int) -> bool:
    return status == 429 or status >= 500


def send_ntfy(
    title: str,
    message: str,
    click_url: str | None = None,
    button: tuple[str, str] | None = None,
) -> int:
    """POST to ntfy, with retries. Returns the HTTP status; raises PushError when not delivered.

    `button` is a (label, url) shown under the message, for a second place to go besides the tap.
    """
    topic = os.environ.get("NTFY_TOPIC", "").strip()
    if not topic:
        raise PushError("NTFY_TOPIC is not set — nothing can be delivered")
    base = (os.environ.get("NTFY_URL", "").strip() or DEFAULT_NTFY_URL).rstrip("/")
    headers = {"Title": title.encode("utf-8").decode("latin-1", "ignore")}
    if click_url:
        headers["Click"] = click_url
    if button:
        headers["Actions"] = json.dumps(
            [{"action": "view", "label": button[0], "url": button[1], "clear": True}]
        )
    token = os.environ.get("NTFY_TOKEN", "").strip()
    if token:
        headers["Authorization"] = f"Bearer {token}"

    attempts = len(RETRY_DELAYS) + 1
    last = ""
    with _resolve_pin(os.environ.get("NTFY_RESOLVE", "")):
        for attempt in range(1, attempts + 1):
            req = urllib.request.Request(
                f"{base}/{topic}", data=message.encode("utf-8"), headers=headers, method="POST"
            )
            try:
                status = _post_once(req)
            except (urllib.error.URLError, TimeoutError, OSError) as e:
                last = f"ntfy unreachable: {e}"
                _log(f'title="{title}" status=network-error attempt={attempt}/{attempts}')
            else:
                if 200 <= status < 300:
                    return status
                last = f"ntfy returned HTTP {status}"
                _log(f'title="{title}" status={status} attempt={attempt}/{attempts}')
                if not _retryable(status):
                    break
            if attempt < attempts:
                time.sleep(RETRY_DELAYS[attempt - 1])
    raise PushError(last)


def push(
    title: str,
    message: str,
    *,
    type_: str = "general",
    click_url: str | None = None,
    button: tuple[str, str] | None = None,
    client=None,
    user_id: str | None = None,
) -> None:
    """Deliver one notification: ntfy first, then the in-app history row."""
    status = send_ntfy(title, message, click_url, button)
    _log(f'title="{title}" type={type_} click_url="{click_url or ""}" status={status}')

    try:
        if client is None or user_id is None:
            sys.path.insert(0, str(Path(__file__).parent))
            from _supabase import get_client, get_owner_user_id

            client = client or get_client()
            user_id = user_id or get_owner_user_id()
        client.table("notifications").insert(
            {"user_id": user_id, "type": type_, "title": title, "body": message}
        ).execute()
    except Exception as e:  # noqa: BLE001 — history is secondary; the push already landed
        print(f"[push] delivered, but the in-app history row failed: {e}", file=sys.stderr)


def main() -> int:
    ap = argparse.ArgumentParser(description="Send a Mr. Bridge notification")
    ap.add_argument("--title", default="Mr. Bridge")
    ap.add_argument("--message", required=True)
    ap.add_argument("--click-url")
    ap.add_argument("--type", default="general")
    a = ap.parse_args()
    try:
        push(a.title, a.message, type_=a.type, click_url=a.click_url)
    except PushError as e:
        print(f"[push] FAILED: {e}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
