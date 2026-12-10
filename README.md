# Temperature Logger Server

FastAPI backend for the greenhouse temperature logger: receives sensor readings over HTTP, stores them in MariaDB, serves the built React frontend, and emails alerts on abnormal device resets or missed check-ins.

Companion project: [temperature-logger-sensor](https://github.com/theotherjayntaylor/temperature-logger-sensor) — the ESP32-C3 firmware that uploads to this server.

## Screenshots

| Temperatures | Yearly Trend |
| --- | --- |
| ![Temperatures page](docs/screenshots/temperatures.png) | ![Yearly Trend page](docs/screenshots/yearly-trend.png) |

| Sensor Names | Reset History |
| --- | --- |
| ![Sensor Names page](docs/screenshots/sensor-names.png) | ![Reset History page](docs/screenshots/reset-history.png) |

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
client/                React/TypeScript frontend source (Vite) - see "Frontend" below
frontend/              Built React app (deploy artifact, not source - populated by `npm run build` in client/)
db/
  schema.sql           Authoritative DB schema dump (no data)
var/                   Runtime state (gitignored); currently just the inactivity alert flag file
```

## Setup

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Copy `.env.example` to `.env` and fill in real values (DB credentials). Generate a `CONFIG_ENCRYPTION_KEY` with `python scripts/generate_config_key.py` and add that too - it encrypts the SMTP password stored in the database. Everything else notification-related (SMTP server/port/user/password, alert recipient, inactivity hours) is configured from the Notification Config page, not `.env`.

## Running the API

From this directory (`Server/`), so `./frontend` and `.env` resolve correctly:

```powershell
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

The VS Code "Python Debugger: FastAPI" launch config does the same.

## Frontend

Source lives in `client/` (React + TypeScript + Vite + MUI); the backend only serves the **built** output from `frontend/` (see `app/main.py`), which isn't checked in and isn't produced automatically.

Requires Node.js `^20.19.0` or `>=22.12.0` (see `client/package.json`'s `engines` field) — Vite 8's minimum. On Debian/Raspberry Pi OS, the distro's own `nodejs` package may be too old; use [NodeSource](https://github.com/nodesource/distributions) for a current LTS if so.

Install dependencies once:

```powershell
cd client
npm install
```

For local development, run the API (above) and the frontend dev server side by side. Vite proxies `/api` requests to `http://127.0.0.1:8000` (see `client/vite.config.ts`), so both need to be running:

```powershell
cd client
npm run dev
```

This serves the app at `http://localhost:5173` with hot reload.

To build the production bundle that `app/main.py` serves:

```powershell
cd client
npm run build
```

This outputs to `../frontend` (relative to `client/`), i.e. this repo's top-level `frontend/` directory, replacing its contents each time.

Other useful commands from `client/`: `npm run lint` (oxlint) and `npx tsc --noEmit` (type-check only, no build).

### Internationalization

UI text goes through [react-i18next](https://react.i18next.com/), with strings in `client/src/locales/en.json`. Only English ships today, but adding a language is meant to be cheap:

1. Add `client/src/locales/<lang>.json` with the same keys as `en.json`, translated.
2. Register it in `client/src/i18n.ts`'s `resources` object.
3. Add a matching entry to `client/src/muiLocale.ts`'s `MUI_LOCALES` (pulling the language's locale objects from `@mui/material/locale`, `@mui/x-date-pickers/locales`, and `date-fns/locale`) so MUI's own built-in text - table pagination, date pickers, autocomplete, etc. - follows along too.

No other code changes should be needed; every page reads its text via `useTranslation()`, and `AppThemeProvider` picks the MUI locale from the current i18next language automatically.

## Running the inactivity check

`scripts/inactivity_check.py` queries the most recent `temperature_data` row; if nothing has come in for the configured inactivity hours (set on the Notification Config page, default 5), it emails an alert once and writes `var/db_inactivity_alerted.flag` so it doesn't re-send every run. The flag clears automatically once data resumes.

It resolves the repo root and loads `.env` from `__file__`, so it can be invoked from any working directory, e.g. via cron:

```cron
*/15 * * * * /path/to/Server/.venv/bin/python /path/to/Server/scripts/inactivity_check.py
```

## Database

Expects a `greenhouse_data` MariaDB database. `db/schema.sql` is a schema-only dump (no data) and the authoritative reference for its tables, columns, and types; to create a fresh database from it:

```powershell
mariadb -u root -p -e "CREATE DATABASE greenhouse_data"
mariadb -u root -p greenhouse_data < db/schema.sql
```

Regenerate it (`mariadb-dump --no-data greenhouse_data > db/schema.sql`) whenever the schema changes, and commit the update alongside whatever code change prompted it.

## License

Apache License 2.0 — see [LICENSE](LICENSE).
