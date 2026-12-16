import os
import time
from datetime import datetime
from typing import Annotated, List
from fastapi import FastAPI, HTTPException, Query, BackgroundTasks
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from dotenv import load_dotenv
from pathlib import Path

load_dotenv()

from .crypto import ConfigEncryptionKeyMissing
from .db import TemperaturePayload, build_rows, store_temperature_data, fetch_temperatures, fetch_sensors, upsert_sensors, fetch_device_health, fetch_weekly_extremes, SensorNameUpdate
from .notification_config import NotificationConfigUpdate, get_notification_config_for_api, get_notification_config_for_sending, update_notification_config
from .notifications import send_test_email

app = FastAPI()


# 1. JSON API Routes
# Plain `def` (not async): pymysql is blocking, so FastAPI runs this in its threadpool.
@app.post("/api/temperatures")
def receive_temperatures(payload: TemperaturePayload, background_tasks: BackgroundTasks):
    received_at = time.time()
    rows = build_rows(payload, received_at)
    store_temperature_data(rows, payload.health, background_tasks)
    return {"status": "ok", "stored": len(rows)}
    

@app.get("/api/temperatures")
def get_temperatures(fromdatetime: datetime | None = None, 
                          todatetime: datetime | None = None, 
                          sensorids:Annotated[str, Query(description="Comma-separated IDs, e.g., 1,2,3")] = ""):
    
    sensorList = [str(item.strip()) for item in sensorids.split(",") if item.strip()]
    
    temperatureData = fetch_temperatures(fromdatetime, todatetime, sensorList)
    return temperatureData


@app.get("/api/sensornames")
def get_sensor_names():
    return fetch_sensors()


@app.post("/api/sensornames")
def update_sensor_names(payload: List[SensorNameUpdate]):
    return upsert_sensors(payload)


@app.get("/api/health")
def get_health():
    return fetch_device_health()


@app.get("/api/temperatures/weekly")
def get_weekly_extremes(sensor_id: str):
    return fetch_weekly_extremes(sensor_id)


@app.get("/api/notification-config")
def get_notification_config():
    return get_notification_config_for_api()


@app.post("/api/notification-config")
def save_notification_config(payload: NotificationConfigUpdate):
    try:
        return update_notification_config(payload)
    except ConfigEncryptionKeyMissing as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/notification-config/test")
def test_notification_config(payload: NotificationConfigUpdate):
    try:
        # A blank password means "use what's already saved" - the form never
        # holds the real stored value, so there's nothing else to send. This
        # decrypt can itself fail (e.g. a rotated encryption key), hence it's
        # inside the same try block as the actual send below.
        password = payload.smtp_password
        if not password:
            existing = get_notification_config_for_sending()
            password = existing["smtp_password"] if existing else None
        if not password:
            raise HTTPException(status_code=400, detail="Enter a password to test, or save one first.")

        send_test_email(
            smtp_server=payload.smtp_server,
            smtp_port=payload.smtp_port,
            smtp_user=payload.smtp_user,
            smtp_password=password,
            recipient_email=payload.recipient_email,
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
    return {"status": "sent"}

# 2. Serve Compiled React Assets (JS, CSS, Images)
FRONTEND_DIR = str(Path(__file__).resolve().parent.parent / "frontend")

app.mount("/assets", StaticFiles(directory=f"{FRONTEND_DIR}/assets"), name="assets")    

# 3. Catch-All Route for React Router
@app.get("/{full_path:path}")
def serve_react_app(full_path: str):
    file_path = os.path.join(FRONTEND_DIR, full_path)
    base = os.path.realpath(FRONTEND_DIR)
    target = os.path.realpath(os.path.join(base, full_path))
    if full_path and target.startswith(base + os.sep) and os.path.isfile(target):
        return FileResponse(target)
    index_path = os.path.join(FRONTEND_DIR, "index.html")
    if os.path.isfile(index_path):
        return FileResponse(index_path)
    return {"message": "FastAPI backend is running. Deploy your React build to /var/www/web/frontend."}