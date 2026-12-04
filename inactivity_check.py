from datetime import datetime, timedelta
import os
import mariadb
from dotenv import load_dotenv
from pathlib import Path
load_dotenv()

from notifications import send_missed_data_notification

INACTIVITY_HOURS = 4
ALERT_STATE_FILE = Path(__file__).parent / "tmp" / "db_inactivity_alerted.flag"


def get_last_activity_time() -> datetime | None:
    conn = mariadb.connect(
        user=os.environ.get("DB_USER"),
        password=os.environ.get("DB_PASSWORD"),
        host="localhost",
        port=3306,
        database="greenhouse_data",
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
    if now - last_time >= timedelta(hours=INACTIVITY_HOURS):
        if not os.path.exists(ALERT_STATE_FILE):
            print(f"No activity since {last_time}. Triggering action!")
            send_missed_data_notification(last_time)

            open(ALERT_STATE_FILE, "w").close()
    else:
        if os.path.exists(ALERT_STATE_FILE):
            os.remove(ALERT_STATE_FILE)


if __name__ == "__main__":
    check_inactivity()