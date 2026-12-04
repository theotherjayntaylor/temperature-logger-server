import os
import logging
import pymysql
import mariadb
import time
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from collections import defaultdict
from pydantic import BaseModel
from typing import List, Optional

log = logging.getLogger("greenhouse")
log.setLevel(logging.INFO)

# Route it through Uvicorn's existing handler so it shows up cleanly in journalctl
uvicorn_logger = logging.getLogger("uvicorn")
log.handlers = uvicorn_logger.handlers

app = FastAPI()
#router = APIRouter()


DB_CONFIG = {
    "user": "greenhouse",
    "password": "JnT9286z",
    "host": "localhost",
    "port": 3306,
    "database": "greenhouse_data",
}

class SensorReading(BaseModel):
    # The device sends every field as a string; pydantic coerces them.
    order: int
    id: str
    value: float


class TemperaturePayload(BaseModel):
    sensorData: List[SensorReading]
    intervalms: float
    lastResetReason: Optional[str] = None


def get_connection():
    return pymysql.connect(**DB_CONFIG)


def assign_poll_indexes(readings):
    """Return a poll index (0 = earliest) for each reading, in the same order as `readings`.

    Normally the "order" field is the poll index. But if the same (order, id) pair
    shows up more than once, "order" can't be a poll index (e.g. it's really a
    per-sensor slot number), so fall back to numbering each sensor's readings in
    the sequence they arrive.
    """
    pairs = [(r.order, r.id) for r in readings]
    if len(set(pairs)) == len(pairs):
        return [r.order for r in readings]

    seen = defaultdict(int)
    indexes = []
    for r in readings:
        indexes.append(seen[r.id])
        seen[r.id] += 1
    return indexes


def build_rows(payload: TemperaturePayload, now: float):
    """Return [(approx_time, sensor_id, value)]. The newest poll is stamped `now`;
    each earlier poll is `intervalms` further back."""
    interval_s = payload.intervalms / 1000.0
    indexes = assign_poll_indexes(payload.sensorData)
    newest = max(indexes) if indexes else 0
    return [
        (int(round(now - (newest - idx) * interval_s)), r.id, r.value)
        for r, idx in zip(payload.sensorData, indexes)
    ]


def store(rows, reset_reason):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            if rows:
                cur.executemany(
                    "INSERT INTO temperature_data (approx_time, sensor_id, value) "
                    "VALUES (%s, %s, %s)",
                    rows,
                )
            if reset_reason is not None:
                cur.execute(
                    "INSERT INTO resets (reason_id, reported_time) VALUES (%s, NOW())",
                    (reset_reason,),
                )
        conn.commit()
    finally:
        conn.close()

# 1. JSON API Routes
@app.get("/api/health")
def health_check():
    try:
        conn = mariadb.connect(**DB_CONFIG)
        cursor = conn.cursor()
        cursor.execute("SELECT VERSION();")
        db_version = cursor.fetchone()
        cursor.close()
        conn.close()
        return {"status": "connected", "mariadb_version": db_version}
    except mariadb.Error as e:
        raise HTTPException(status_code=500, detail=f"Database error: {e}")

# 2. Serve Compiled React Assets (JS, CSS, Images)
FRONTEND_DIR = "/var/www/web/frontend"
app.mount("/assets", StaticFiles(directory=f"{FRONTEND_DIR}/assets"), name="assets")

# Plain `def` (not async): pymysql is blocking, so FastAPI runs this in its threadpool.
@app.post("/api/temperatures")
def receive_temperatures(payload: TemperaturePayload):
    received_at = time.time()  # capture first, before any DB delay
    rows = build_rows(payload, received_at)
    try:
        store(rows, payload.lastResetReason)
    except pymysql.MySQLError:
        log.exception("Database error")
        raise HTTPException(status_code=500, detail="database error")

    log.info("Stored %d readings (reset reason %s)", len(rows), payload.lastResetReason)
    return {"status": "ok", "stored": len(rows)}

@app.get("/api/temperatures")
def getTemperatures():
    log.info("not react path")
    return {"status": "not yet implemented"}
    

# 3. Catch-All Route for React Router
@app.get("/{full_path:path}")
async def serve_react_app(full_path: str):
    file_path = os.path.join(FRONTEND_DIR, full_path)
    if full_path and os.path.isfile(file_path):
        return FileResponse(file_path)
    index_path = os.path.join(FRONTEND_DIR, "index.html")
    if os.path.isfile(index_path):
        return FileResponse(index_path)
    log.info("react path")
    return {"message": "FastAPI backend is running. Deploy your React build to /var/www/web/frontend."}