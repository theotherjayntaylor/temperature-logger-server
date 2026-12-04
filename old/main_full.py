#!/usr/bin/env python3
"""FastAPI receiver for greenhouse sensor JSON posted to /temperatures (stores to MariaDB).

Expected payload:
{
  "sensorData": [{"order": "0", "id": "040000119E868628", "value": "20.94"}, ...],
  "intervalms": "6000",
  "lastResetReason": "1"
}

Use it in an existing FastAPI app:
    from greenhouse_receiver import router
    app.include_router(router)

Or run it standalone:
    uvicorn greenhouse_receiver:app --host 0.0.0.0 --port 8000

Deps: pip install fastapi uvicorn pymysql
Config via environment variables (defaults in brackets):
  DB_HOST [localhost]  DB_PORT [3306]  DB_USER [greenhouse]  DB_PASSWORD []  DB_NAME [greenhouse_data]
"""
import logging
import os
import time
from collections import defaultdict
from typing import List, Optional

import pymysql
import mariadb
from fastapi import APIRouter, FastAPI, HTTPException
from pydantic import BaseModel

log = logging.getLogger("greenhouse")
log.setLevel(logging.INFO)

# Route it through Uvicorn's existing handler so it shows up cleanly in journalctl
uvicorn_logger = logging.getLogger("uvicorn")
log.handlers = uvicorn_logger.handlers

DB_CONFIG = dict(
    host=os.environ.get("DB_HOST", "localhost"),
    port=int(os.environ.get("DB_PORT", "3306")),
    user=os.environ.get("DB_USER", "greenhouse"),
    password=os.environ.get("DB_PASSWORD", "JnT9286z"),
    database=os.environ.get("DB_NAME", "greenhouse_data"),
    autocommit=False,
)

router = APIRouter()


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


# Plain `def` (not async): pymysql is blocking, so FastAPI runs this in its threadpool.
@router.post("/temperatures")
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

@app.get("/health")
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


app = FastAPI(title="Greenhouse receiver")
app.include_router(router)
