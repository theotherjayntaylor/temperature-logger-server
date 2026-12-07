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
from app.notifications import send_missed_data_notification

inactivity_hours = int(os.environ.get("INACTIVITY_HOURS", "5"))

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

    now = datetime.now()
    if now - last_time >= timedelta(hours=inactivity_hours):
        if not os.path.exists(ALERT_STATE_FILE):
            print(f"No activity since {last_time}. Triggering action!")
            send_missed_data_notification(last_time)
            ALERT_STATE_FILE.parent.mkdir(exist_ok=True)
            open(ALERT_STATE_FILE, "w").close()
    else:
        if os.path.exists(ALERT_STATE_FILE):
            os.remove(ALERT_STATE_FILE)


if __name__ == "__main__":
    check_inactivity()
