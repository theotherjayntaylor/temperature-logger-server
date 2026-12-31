# Temperature Logger Server

FastAPI backend for the greenhouse temperature logger: receives sensor readings over HTTP, stores them in MariaDB, serves the built React frontend, and emails alerts on abnormal device resets or missed check-ins.

Companion project: [temperature-logger-sensor](https://github.com/theotherjayntaylor/temperature-logger-sensor) — the ESP32-C3 firmware that uploads to this server.

## Screenshots

| Temperatures | Yearly Trend |
| --- | --- |
| ![Temperatures page](docs/screenshots/temperatures.png) | ![Yearly Trend page](docs/screenshots/yearly-trend.png) |

| Sensor Config | Reset History |
| --- | --- |
| ![Sensor Config page](docs/screenshots/sensor-config.png) | ![Reset History page](docs/screenshots/reset-history.png) |

| Notifications |
| --- |
| ![Notifications page](docs/screenshots/notifications.png) |

*(Taken from a local dev instance with test data; the SMTP user/recipient in the Notifications screenshot are placeholders, not a real address.)*

## Layout

```
app/                  FastAPI application package
  main.py             Routes + static frontend serving
  db.py               Query building / DB access (was db_handler.py)
  db_config.py         Shared MariaDB connection settings
  notification_config.py  Notification settings CRUD (separate from db.py to avoid a circular import)
  notifications.py    Email alerts
  crypto.py            Encrypts the SMTP password stored in notification_config
  reset_reasons.py     ESP reset-code -> human text lookup
scripts/
  inactivity_check.py  Standalone script; checks for missed data, meant to run on a schedule (cron)
  generate_config_key.py  One-off: prints a new CONFIG_ENCRYPTION_KEY
  deploy.sh             Run on the production host to pull, build, and restart the service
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

Copy `.env.example` to `.env` and fill in real values (DB credentials). Generate a `CONFIG_ENCRYPTION_KEY` with `python scripts/generate_config_key.py` and add that too - it encrypts the SMTP password stored in the database. Everything else notification-related (SMTP server/port/user/password, alert recipient, inactivity hours) is configured from the Notifications page, not `.env` (see "Notifications" below).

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

## Notifications

SMTP server/port/user/password, the alert recipient, and the inactivity threshold are all set from the **Notifications** page, not `.env`. The password is encrypted at rest (`app/crypto.py`, Fernet) with a key that lives only in `CONFIG_ENCRYPTION_KEY` (see Setup) - it's never sent back to the browser, only whether one is saved and whether it currently decrypts.

The page surfaces two independent problems, since a broken notification pipeline is otherwise invisible until you need it:
- A live check on page load, if the stored password no longer decrypts (usually a rotated `CONFIG_ENCRYPTION_KEY`).
- A persisted "last send failed" error from the real automated pipeline (reset/missed-data emails), cleared on the next successful send.

Saving opens a confirmation dialog with an independent **Send Test Email** action - it sends with whatever's currently in the form (falling back to the saved password if you left that field blank) without writing anything to the database, and without affecting the persisted error above.

## Running the inactivity check

`scripts/inactivity_check.py` queries the most recent `temperature_data` row; if nothing has come in for the configured inactivity hours (set on the Notifications page, default 5), it emails an alert once and writes `var/db_inactivity_alerted.flag` (recording the last-known-good check-in time) so it doesn't re-send every run. Once data resumes, it emails a separate "back online" notification - reporting how long the sensor was down, read from that flag file - then clears the flag. Each of the three alert types (device reset, missed data, back online) can be toggled independently on the Notifications page.

Low battery and weak signal alerts work differently - they're checked inline on every upload (`store_temperature_data` in `app/db.py`), against the same fixed thresholds as the reference lines on the Health page's charts (3300 mV resting voltage, -75 dBm). Each only emails once per crossing - comparing against the previous `device_health` row - so it doesn't re-send on every later upload while the reading stays low/weak, but does send again if it recovers and later drops again.

It resolves the repo root and loads `.env` from `__file__`, so it can be invoked from any working directory, e.g. via cron:

```cron
*/15 * * * * /path/to/Server/.venv/bin/python /path/to/Server/scripts/inactivity_check.py
```

## Deploying

On the production host, `scripts/deploy.sh` pulls the latest `master`, installs any new Python/Node dependencies, rebuilds the frontend (`client/` -> `frontend/`), and restarts the `fastapi-web` systemd service:

```bash
scripts/deploy.sh
```

It refuses to run if the working tree isn't on `master` or has uncommitted changes, and fails loudly (with the `journalctl` command to check) if the service isn't active afterward. Restarting the service needs `sudo`; either run the script with a user that can `sudo systemctl restart fastapi-web` (you'll be prompted for a password unless that command is allow-listed in `sudoers`), or run just that one line yourself if you'd rather not grant it.

It does **not** touch the database - if the release includes a schema change, apply that by hand first (see "Database" below).

## Database

Expects a `greenhouse_data` MariaDB database. `db/schema.sql` is a schema-only dump (no data) and the authoritative reference for its tables, columns, and types; to create a fresh database from it:

```powershell
mariadb -u root -p -e "CREATE DATABASE greenhouse_data"
mariadb -u root -p greenhouse_data < db/schema.sql
```

Regenerate it (`mariadb-dump --no-data greenhouse_data > db/schema.sql`) whenever the schema changes, and commit the update alongside whatever code change prompted it.

### Replacing a sensor probe

Each DS18B20 has its own fixed hardware address, so swapping in a new physical probe means a brand-new `sensor_id` starts showing up in `temperature_data` with no history of its own. `sensor_id_to_name.replaces_sensor_id` links it back to the probe it replaced, so the UI treats the two as one continuous probe without ever merging or rewriting the underlying readings:

- The old probe's existing rows in `temperature_data` are never touched - they stay attributed to its original `sensor_id` permanently.
- The **Sensor Config** page only lists *current* sensors - one that's named as another sensor's `replaces_sensor_id` stops appearing there, with nothing left to configure on it.
- The new sensor inherits the old one's name and color automatically (unless you later give it its own), so the **Temperatures** and **Yearly Trend** charts keep using the same name/color across the swap - it reads as a continuation of the same probe, not an unrelated new one.
- **Yearly Trend** also combines the old and new `sensor_id`'s readings into one trailing-52-week trend, so picking the probe there doesn't lose the old probe's weeks right after a swap.

There's no UI for this - link the two manually in the database after the new probe has reported at least once (so you know its `sensor_id`; check the Sensor Config page, where it'll show up unnamed):

```sql
INSERT INTO sensor_id_to_name (sensor_id, replaces_sensor_id)
VALUES ('<new-sensor-id>', '<old-sensor-id>')
ON DUPLICATE KEY UPDATE replaces_sensor_id = VALUES(replaces_sensor_id);
```

The `INSERT ... ON DUPLICATE KEY UPDATE` form works whether or not the new sensor already has a row (e.g. if you'd already named it before deciding to link it) - it won't clobber a name/color it already has. `replaces_sensor_id` is a foreign key back to this same table and can't reference its own row, so a typo'd or self-referencing ID is rejected outright rather than silently creating a bad link.

## License

Apache License 2.0 — see [LICENSE](LICENSE).
