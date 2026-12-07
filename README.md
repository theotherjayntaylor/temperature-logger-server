# Temperature Logger Server

FastAPI backend for the greenhouse temperature logger: receives sensor readings over HTTP, stores them in MariaDB, serves the built React frontend, and emails alerts on abnormal device resets or missed check-ins.

Companion project: [temperature-logger-sensor](https://github.com/theotherjayntaylor/temperature-logger-sensor) — the ESP32-C3 firmware that uploads to this server.

## Layout

```
app/                  FastAPI application package
  main.py             Routes + static frontend serving
  db.py               Query building / DB access (was db_handler.py)
  db_config.py         Shared MariaDB connection settings
  notifications.py    Email alerts
  reset_reasons.py     ESP reset-code -> human text lookup
scripts/
  inactivity_check.py  Standalone script; checks for missed data, meant to run on a schedule (cron)
frontend/              Built React app (deploy artifact, not source - populated separately)
client/                React/TypeScript frontend source (Vite + MUI)
var/                   Runtime state (gitignored); currently just the inactivity alert flag file
```

## Setup

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Copy `.env.example` to `.env` and fill in real values (DB credentials, Gmail app password, alert recipient).

## Running the API

From this directory (`Server/`), so `./frontend` and `.env` resolve correctly:

```powershell
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

The VS Code "Python Debugger: FastAPI" launch config does the same.

## Frontend development

With the API running (above), from `client/`:

```powershell
npm install
npm run dev
```

This starts Vite's dev server with `/api` proxied to the FastAPI backend at `127.0.0.1:8000`. To produce the build that `main.py` serves:

```powershell
npm run build
```

This outputs straight into `../frontend`.

## Running the inactivity check

`scripts/inactivity_check.py` queries the most recent `temperature_data` row; if nothing has come in for `INACTIVITY_HOURS` (default 4), it emails an alert once and writes `var/db_inactivity_alerted.flag` so it doesn't re-send every run. The flag clears automatically once data resumes.

It resolves the repo root and loads `.env` from `__file__`, so it can be invoked from any working directory, e.g. via cron:

```cron
*/15 * * * * /path/to/Server/.venv/bin/python /path/to/Server/scripts/inactivity_check.py
```

## Database

Expects a `greenhouse_data` MariaDB database with at least:
- `temperature_data(approx_time, sensor_id, value)`
- `resets(reason_id, reported_time)`
- `sensor_id_to_name(sensor_id, sensor_name)`

## License

Apache License 2.0 — see [LICENSE](LICENSE).
