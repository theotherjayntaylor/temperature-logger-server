import os
import sys
from datetime import datetime, timedelta
from pathlib import Path

import mariadb
from dotenv import load_dotenv

# Lives in scripts/, one level below the repo root; add the root so `app` is importable
# regardless of the caller's cwd (cron jobs typically don't run from this directory).
REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT))

load_dotenv(REPO_ROOT / ".env")

from app.db_config import get_db_config
from app.notification_config import get_notification_config_for_api
from app.notifications import send_data_recovered_notification, send_missed_data_notification

ALERT_STATE_FILE = REPO_ROOT / "var" / "db_inactivity_alerted.flag"

DB_CONFIG = get_db_config()


def get_last_activity_time() -> datetime | None:
    conn = mariadb.connect(
        user=DB_CONFIG.get("user"),
        password=DB_CONFIG.get("password"),
        host=DB_CONFIG.get("host"),
        port=DB_CONFIG.get("port"),
        database=DB_CONFIG.get("database")
    )
    cursor = conn.cursor()
    try:
        cursor.execute("SELECT MAX(approx_time) FROM temperature_data;")
        row = cursor.fetchone()
    finally:
        conn.close()

    if not row or row[0] is None:
        return None

    last_time = row[0]

    return last_time


def check_inactivity():
    last_time = get_last_activity_time()
    if not last_time:
        return

    inactivity_hours = get_notification_config_for_api()["inactivity_hours"]

    now = datetime.now()
    if now - last_time >= timedelta(hours=inactivity_hours):
        if not os.path.exists(ALERT_STATE_FILE):
            print(f"No activity since {last_time}. Triggering action!")
            try:
                send_missed_data_notification(last_time)
            except Exception as e:
                # Already recorded to notification_config.last_send_error for
                # the config page. Don't mark as alerted - leave the flag
                # file unwritten so the next run retries the send instead of
                # the failure going unnoticed until the device checks in.
                print(f"Failed to send missed-data notification: {e}")
            else:
                ALERT_STATE_FILE.parent.mkdir(exist_ok=True)
                # Records when the device was last seen before the outage, so
                # the recovery notification can report how long it was down.
                ALERT_STATE_FILE.write_text(last_time.isoformat())
    else:
        if os.path.exists(ALERT_STATE_FILE):
            down_since = None
            try:
                down_since = datetime.fromisoformat(ALERT_STATE_FILE.read_text().strip())
            except ValueError:
                pass  # Flag file predates this field, or is otherwise unreadable.

            try:
                send_data_recovered_notification(down_since, last_time)
            except Exception as e:
                # Same retry-on-failure approach as the alert above: leave the
                # flag in place so the next run tries the recovery email again.
                print(f"Failed to send data-recovered notification: {e}")
            else:
                os.remove(ALERT_STATE_FILE)


if __name__ == "__main__":
    check_inactivity()
