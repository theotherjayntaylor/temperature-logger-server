import mariadb
from typing import Any
from collections import defaultdict
from fastapi import BackgroundTasks, HTTPException
from datetime import datetime
import logging
from pydantic import BaseModel
from typing import List, Optional
from contextlib import contextmanager
from .db_config import get_db_config
from .notifications import send_low_battery_notification, send_reset_error_notification, send_weak_signal_notification
from .reset_reasons import get_reset_from_code

# Same thresholds as the reference lines on the Health page's charts
# (client/src/theme.ts's BATTERY_LOW_MILLIVOLTS/SIGNAL_WEAK_DBM) - keep both
# in sync if either changes.
BATTERY_LOW_MILLIVOLTS = 3300
SIGNAL_WEAK_DBM = -75

class SensorReading(BaseModel):
    # The device sends every field as a string; pydantic coerces them.
    order: int
    id: str
    value: float


class HealthData(BaseModel):
    lastResetReason: Optional[str] = None
    rssi: Optional[int] = None
    batteryRestingMillivolts: Optional[int] = None
    batteryUnderLoadMillivolts: Optional[int] = None


class TemperaturePayload(BaseModel):
    sensorData: List[SensorReading]
    intervalms: float
    health: Optional[HealthData] = None


class SensorNameUpdate(BaseModel):
    sensor_id: str
    # Optional so a row can update just one of name/color - carrying the
    # other's current value forward is the caller's job (see upsert_sensors).
    sensor_name: Optional[str] = None
    color: Optional[str] = None

log = logging.getLogger("greenhouse")
log.setLevel(logging.INFO)

# Route it through Uvicorn's existing handler so it shows up cleanly in journalctl
uvicorn_logger = logging.getLogger("uvicorn")
log.handlers = uvicorn_logger.handlers


DB_CONFIG = get_db_config()

# Create the pool once when the application starts
pool = mariadb.ConnectionPool(
    pool_name="api_pool",
    pool_size=10,  # Adjust based on expected concurrent requests
    user=DB_CONFIG.get("user"),
    password=DB_CONFIG.get("password"),
    host=DB_CONFIG.get("host"),
    port=DB_CONFIG.get("port"),
    database=DB_CONFIG.get("database")
)

@contextmanager
def transaction():
    """Borrow a pooled connection; commit on success, roll back on error, always return it."""
    conn = pool.get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _run(cur, stmt: str, params: Any) -> bool:
    """Execute one statement. Returns True if it was a bulk (executemany) call."""
    if not isinstance(params, (list, tuple)):
        params = (params,)
    is_bulk = bool(params) and isinstance(params[0], (list, tuple))
    if is_bulk:
        cur.executemany(stmt, params)
    else:
        cur.execute(stmt, params)
    return is_bulk


def query_db(log, sql: str | list[tuple[str, Any]], params: Any = (), fetch_one: bool = False):
    try:
        with transaction() as conn:
            with conn.cursor(dictionary=True) as cur:
                # Multi-step atomic transaction
                if isinstance(sql, list):
                    for stmt, stmt_params in sql:
                        _run(cur, stmt, stmt_params)
                    return cur.rowcount

                # Single statement
                is_bulk = _run(cur, sql, params)
                if is_bulk:
                    return cur.rowcount
                if sql.lstrip().upper().startswith("SELECT"):
                    return cur.fetchone() if fetch_one else cur.fetchall()
                return cur.lastrowid

    except mariadb.PoolError as e:
        log.error(f"Database pool exhausted: {e}")
        raise HTTPException(status_code=503, detail="Database busy, please try again shortly.")

    except mariadb.IntegrityError as e:
        if e.errno == 1062:
            log.warning(f"Duplicate entry conflict: {e}")
            raise HTTPException(
                status_code=409,
                detail="Conflict: A record with that unique value already exists."
            )
        log.error(f"Database integrity error ({e.errno}): {e}")
        raise HTTPException(status_code=400, detail="Database constraint violation.")

    except mariadb.Error as e:
        log.error(f"Database error: {e}")
        raise HTTPException(status_code=500, detail="A database error occurred.")


def _notify_reset(reset_reason: str, time_received: str):
    try:
        send_reset_error_notification(int(reset_reason), time_received)
    except Exception:
        log.exception("Failed to send reset notification")


def _notify_low_battery(resting_millivolts: int, time_received: str):
    try:
        send_low_battery_notification(resting_millivolts, time_received)
    except Exception:
        log.exception("Failed to send low battery notification")


def _notify_weak_signal(rssi: int, time_received: str):
    try:
        send_weak_signal_notification(rssi, time_received)
    except Exception:
        log.exception("Failed to send weak signal notification")


def store_temperature_data(rows, health: Optional[HealthData], background_tasks: BackgroundTasks):
    if not rows:
        return
    statements = [(
        "INSERT INTO temperature_data (approx_time, sensor_id, value) "
        "VALUES (FROM_UNIXTIME(?), ?, ?)",
        rows,
    )]

    reset_reason = health.lastResetReason if health else None
    is_notifyable_reset = reset_reason not in (None, "0", "1", "8")

    # The row right before this one, so a battery/signal alert only fires on
    # the upload that first crosses the threshold - not on every later
    # upload while it stays low, and again if it recovers and drops again.
    previous_health = query_db(
        log,
        "SELECT rssi, battery_resting_millivolts FROM device_health ORDER BY id DESC LIMIT 1",
        fetch_one=True,
    )

    # Every upload gets a health row, reset or not - reason_id is just null
    # when there's nothing to report.
    statements.append((
        "INSERT INTO device_health "
        "(reason_id, reported_time, rssi, battery_resting_millivolts, battery_under_load_millivolts) "
        "VALUES (?, NOW(), ?, ?, ?)",
        (
            reset_reason,
            health.rssi if health else None,
            health.batteryRestingMillivolts if health else None,
            health.batteryUnderLoadMillivolts if health else None,
        ),
    ))

    query_db(log, statements)

    time_received = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    if is_notifyable_reset:
        background_tasks.add_task(_notify_reset, reset_reason, time_received)

    if health is not None:
        previous_rssi = previous_health["rssi"] if previous_health else None
        previous_resting = previous_health["battery_resting_millivolts"] if previous_health else None

        if (
            health.batteryRestingMillivolts is not None
            and health.batteryRestingMillivolts <= BATTERY_LOW_MILLIVOLTS
            and (previous_resting is None or previous_resting > BATTERY_LOW_MILLIVOLTS)
        ):
            background_tasks.add_task(_notify_low_battery, health.batteryRestingMillivolts, time_received)

        if (
            health.rssi is not None
            and health.rssi <= SIGNAL_WEAK_DBM
            and (previous_rssi is None or previous_rssi > SIGNAL_WEAK_DBM)
        ):
            background_tasks.add_task(_notify_weak_signal, health.rssi, time_received)


def _to_local_naive(dt: datetime | None) -> datetime | None:
    """The frontend sends UTC (fromdatetime/todatetime carry a timezone), but
    approx_time is stored as local wall-clock time (inserted via
    FROM_UNIXTIME under the DB session's default SYSTEM time zone), and the
    mariadb connector binds a datetime's raw fields as-is, ignoring tzinfo.
    So convert to this machine's local wall-clock time before binding -
    matching storage, not changing it - rather than let a UTC-tagged value
    be bound as if its fields were already local."""
    if dt is None or dt.tzinfo is None:
        return dt
    return dt.astimezone().replace(tzinfo=None)


def fetch_temperatures(fromdt: datetime | None, todt: datetime | None, sensorIds: list[str] | None):
    fromdt = _to_local_naive(fromdt)
    todt = _to_local_naive(todt)

    own_rows = query_db(log, "SELECT sensor_id, replaces_sensor_id FROM sensor_id_to_name")
    first_seen_rows = query_db(log, "SELECT sensor_id, MIN(approx_time) AS first_seen FROM temperature_data GROUP BY sensor_id")
    own_by_id = {row["sensor_id"]: row for row in own_rows}
    replaced_by = {row["replaces_sensor_id"]: row["sensor_id"] for row in own_rows if row["replaces_sensor_id"] is not None}
    first_seen_by_id = {row["sensor_id"]: row["first_seen"] for row in first_seen_rows}

    query = "SELECT t.*, n.sensor_name from temperature_data t LEFT OUTER JOIN sensor_id_to_name n ON t.sensor_id = n.sensor_id"
    conditions = []
    params = []
    if fromdt != None and todt == None:
        conditions.append("approx_time BETWEEN ? AND NOW()")
        params.append(fromdt)

    elif todt != None and fromdt == None:
        conditions.append("approx_time <= ?")
        params.append(todt)

    elif todt != None and fromdt != None:
        conditions.append("approx_time BETWEEN ? AND ?")
        params.extend([fromdt, todt])

    if sensorIds != None and len(sensorIds) != 0:
        # Each requested id is a *current* sensor (per the "Sensors" picker) -
        # expand it to every raw sensor_id in its replacement chain (per
        # _lineage_walk), so filtering to it doesn't silently drop the
        # probe(s) it replaced.
        expanded_ids = set()
        for sensor_id in sensorIds:
            expanded_ids.update(_lineage_walk(sensor_id, own_by_id, first_seen_by_id))
        placeholders = ", ".join(["?"] * len(expanded_ids))
        conditions.append(f"t.sensor_id IN ({placeholders})")
        params.extend(expanded_ids)

    if conditions:
        query += " WHERE " + " AND ".join(conditions)

    query += " ORDER BY t.approx_time ASC, t.sensor_id ASC"

    rows = query_db(log, query, tuple(params))

    # Relabel each row under the sensor_id currently at the head of its
    # replacement chain (per _current_head), so a swap merges into one
    # continuous series on the chart instead of two same-colored lines with
    # a duplicate legend entry.
    head_cache: dict[str, str] = {}
    for row in rows:
        raw_id = row["sensor_id"]
        if raw_id not in head_cache:
            head_cache[raw_id] = _current_head(raw_id, replaced_by, first_seen_by_id)
        row["sensor_id"] = head_cache[raw_id]

    return rows


def _lineage_walk(sensor_id, own_by_id, first_seen_by_id):
    """Yield `sensor_id`, then each sensor it replaces in turn, walking
    replaces_sensor_id back through the chain.

    Guards against a bad chain two ways: a visited set makes a cycle stop
    instead of looping forever, and each step must move strictly backwards in
    time (using each sensor's first-seen timestamp from temperature_data) -
    so a reused or mistyped sensor_id can't be walked as if it were a genuine
    predecessor. Either guard tripping just stops the walk where it is."""
    visited = set()
    current = sensor_id
    while current is not None and current not in visited:
        visited.add(current)
        yield current

        row = own_by_id.get(current)
        predecessor = row["replaces_sensor_id"] if row is not None else None
        if predecessor is None:
            break
        current_seen = first_seen_by_id.get(current)
        predecessor_seen = first_seen_by_id.get(predecessor)
        if current_seen is not None and predecessor_seen is not None and predecessor_seen >= current_seen:
            break
        current = predecessor


def _current_head(sensor_id, replaced_by, first_seen_by_id):
    """Walk forward from `sensor_id` through whoever replaced it - the mirror
    of _lineage_walk - to find the sensor_id currently at the head of its
    replacement chain: itself, if nothing replaces it.

    Same guards as _lineage_walk, just facing the other way: a visited set
    stops a cycle, and each hop must move strictly forward in time (using
    each sensor's first-seen timestamp from temperature_data). Either guard
    tripping just stops the walk where it is."""
    visited = set()
    current = sensor_id
    while current is not None and current not in visited:
        visited.add(current)
        successor = replaced_by.get(current)
        if successor is None:
            return current
        current_seen = first_seen_by_id.get(current)
        successor_seen = first_seen_by_id.get(successor)
        if current_seen is not None and successor_seen is not None and successor_seen <= current_seen:
            return current
        current = successor
    return current


def fetch_weekly_extremes(sensor_id: str):
    """Weekly low/high over the trailing 52 weeks, oldest week first, for
    `sensor_id` and, if it has replaced an older probe, every sensor in that
    chain (per _lineage_walk) - so the trend stays continuous across a swap
    instead of resetting to only the weeks the newest probe has reported."""
    own_rows = query_db(log, "SELECT sensor_id, replaces_sensor_id FROM sensor_id_to_name")
    first_seen_rows = query_db(log, "SELECT sensor_id, MIN(approx_time) AS first_seen FROM temperature_data GROUP BY sensor_id")
    own_by_id = {row["sensor_id"]: row for row in own_rows}
    first_seen_by_id = {row["sensor_id"]: row["first_seen"] for row in first_seen_rows}

    chain_ids = list(_lineage_walk(sensor_id, own_by_id, first_seen_by_id))
    placeholders = ", ".join(["?"] * len(chain_ids))
    return query_db(log, (
        "SELECT YEARWEEK(approx_time, 3) AS year_week, "
        "MIN(approx_time) AS week_start, "
        "MIN(value) AS low, "
        "MAX(value) AS high "
        "FROM temperature_data "
        f"WHERE sensor_id IN ({placeholders}) AND approx_time >= DATE_SUB(NOW(), INTERVAL 52 WEEK) "
        "GROUP BY YEARWEEK(approx_time, 3) "
        "ORDER BY year_week ASC"
    ), tuple(chain_ids))


def _resolve_sensor_identity(sensor_id, own_by_id, first_seen_by_id):
    """Find the name/color to show for `sensor_id`: its own, if set,
    otherwise inherited from whatever it resolves to earlier in its
    replacement chain (per _lineage_walk)."""
    for current in _lineage_walk(sensor_id, own_by_id, first_seen_by_id):
        row = own_by_id.get(current)
        if row is not None and (row["sensor_name"] is not None or row["color"] is not None):
            return row["sensor_name"], row["color"]
    return None, None


def fetch_sensors():
    """Every sensor that's ever reported data, with its name/color - its own
    if set, otherwise inherited from the sensor it replaces, per
    _resolve_sensor_identity - plus is_current, true unless some other
    sensor_id_to_name row names it in replaces_sensor_id (i.e. it's been
    superseded, however far back in a replacement chain).

    A superseded sensor still comes back here (is_current: false), resolved
    the same way, rather than being dropped: the charts join on raw
    sensor_id and need its name/color to keep matching even after it's no
    longer the current one, which is what makes a replacement read as a
    continuation instead of a new, differently-coloured series. is_current
    is just what the UI uses to decide which rows to offer for editing.
    """
    own_rows = query_db(log, "SELECT sensor_id, sensor_name, color, replaces_sensor_id FROM sensor_id_to_name")
    first_seen_rows = query_db(log, "SELECT sensor_id, MIN(approx_time) AS first_seen FROM temperature_data GROUP BY sensor_id")

    own_by_id = {row["sensor_id"]: row for row in own_rows}
    first_seen_by_id = {row["sensor_id"]: row["first_seen"] for row in first_seen_rows}
    replaced_ids = {row["replaces_sensor_id"] for row in own_rows if row["replaces_sensor_id"] is not None}

    # Union, not just temperature_data's ids: a replacement that's been linked
    # via replaces_sensor_id before its first upload ever arrives should still
    # show up (inheriting its predecessor's name/color) rather than wait for data.
    all_sensor_ids = sorted(set(first_seen_by_id) | set(own_by_id))

    result = []
    for sensor_id in all_sensor_ids:
        sensor_name, color = _resolve_sensor_identity(sensor_id, own_by_id, first_seen_by_id)
        result.append({
            "sensor_id": sensor_id,
            "sensor_name": sensor_name,
            "color": color,
            "is_current": sensor_id not in replaced_ids,
        })
    return result


def fetch_device_health():
    rows = query_db(log, "SELECT * FROM device_health ORDER BY reported_time DESC")
    for row in rows:
        row["reason_text"] = get_reset_from_code(int(row["reason_id"])) if row["reason_id"] is not None else None
    return {"entries": rows}

def upsert_sensors(payload: List[SensorNameUpdate]):
    rows: list[tuple[str, Optional[str], Optional[str]]] = []
    seen_names: set[str] = set()
    seen_colors: set[str] = set()
    seen_ids: set[str] = set()

    for item in payload:
        if item.sensor_id in seen_ids:
            raise HTTPException(status_code=409, detail=f"Duplicate sensor ID '{item.sensor_id}' in payload.")
        # None (name/color left unset) is never a collision, matching the
        # database's own unique constraints, which allow multiple NULLs.
        if item.sensor_name is not None and item.sensor_name in seen_names:
            raise HTTPException(status_code=409, detail=f"Duplicate sensor name '{item.sensor_name}' in payload.")
        if item.color is not None and item.color in seen_colors:
            raise HTTPException(status_code=409, detail=f"Duplicate sensor color '{item.color}' in payload.")
        seen_ids.add(item.sensor_id)
        if item.sensor_name is not None:
            seen_names.add(item.sensor_name)
        if item.color is not None:
            seen_colors.add(item.color)
        rows.append((item.sensor_id, item.sensor_name, item.color))

    if not rows:
        return {"processed": 0}

    # Step 1: Temporarily clear sensor_name/color for the sensors being
    # updated, so a swap (A takes B's old name/color and vice versa) doesn't
    # transiently collide with the unique constraints below.
    placeholders = ", ".join("?" for _ in seen_ids)
    clear_sql = f"UPDATE sensor_id_to_name SET sensor_name = NULL, color = NULL WHERE sensor_id IN ({placeholders})"

    # Step 2: Insert new sensors or assign the final name/color to existing ones
    upsert_sql = """
        INSERT INTO sensor_id_to_name (sensor_id, sensor_name, color)
        VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE
            sensor_name = VALUES(sensor_name),
            color = VALUES(color)
    """
    # Both run inside one atomic transaction
    affected = query_db(log, [
        (clear_sql, tuple(seen_ids)),
        (upsert_sql, rows)
    ])

    return {"status": "success", "processed": len(rows), "affected_rows": affected}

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
