"""Notification settings, stored in the single-row `notification_config` table.

Deliberately kept separate from db.py's pooled query_db/transaction machinery
(a plain mariadb.connect() per call instead, like scripts/inactivity_check.py
already does) so this module has no dependency on db.py - notifications.py
needs these functions, and db.py already depends on notifications.py
(send_reset_error_notification), so the other direction would be circular.
"""

import logging
from datetime import datetime
from typing import Optional

import mariadb
from fastapi import HTTPException
from pydantic import BaseModel

from .crypto import ConfigEncryptionKeyMissing, can_decrypt, decrypt_secret, encrypt_secret
from .db_config import get_db_config

log = logging.getLogger("greenhouse")

DEFAULT_INACTIVITY_HOURS = 5


class NotificationConfigUpdate(BaseModel):
    inactivity_hours: int
    smtp_server: str
    smtp_port: int
    smtp_user: str
    recipient_email: str
    reset_alerts_enabled: bool
    inactivity_alerts_enabled: bool
    recovery_alerts_enabled: bool
    low_battery_alerts_enabled: bool
    weak_signal_alerts_enabled: bool
    # Blank/omitted means "keep the currently stored password" - the frontend
    # never receives the real value, so it has no other way to resend it.
    smtp_password: Optional[str] = None


def _connect():
    config = get_db_config()
    return mariadb.connect(
        user=config.get("user"),
        password=config.get("password"),
        host=config.get("host"),
        port=config.get("port"),
        database=config.get("database"),
    )


def _fetch_row():
    conn = _connect()
    try:
        cur = conn.cursor(dictionary=True)
        cur.execute("SELECT * FROM notification_config WHERE id = 1")
        return cur.fetchone()
    finally:
        conn.close()


def get_notification_config_for_api() -> dict:
    """Sanitized for the config page: never includes the password itself."""
    row = _fetch_row()
    if row is None:
        return {
            "inactivity_hours": DEFAULT_INACTIVITY_HOURS,
            "smtp_server": "",
            "smtp_port": None,
            "smtp_user": "",
            "recipient_email": "",
            "reset_alerts_enabled": True,
            "inactivity_alerts_enabled": True,
            "recovery_alerts_enabled": True,
            "low_battery_alerts_enabled": True,
            "weak_signal_alerts_enabled": True,
            "password_set": False,
            "password_decryptable": False,
            "last_send_error": None,
            "last_send_error_at": None,
        }

    password_set = bool(row["smtp_password"])
    password_decryptable = False
    if password_set:
        try:
            password_decryptable = can_decrypt(row["smtp_password"])
        except ConfigEncryptionKeyMissing:
            password_decryptable = False

    return {
        "inactivity_hours": row["inactivity_hours"],
        "smtp_server": row["smtp_server"],
        "smtp_port": row["smtp_port"],
        "smtp_user": row["smtp_user"],
        "recipient_email": row["recipient_email"],
        "reset_alerts_enabled": bool(row["reset_alerts_enabled"]),
        "inactivity_alerts_enabled": bool(row["inactivity_alerts_enabled"]),
        "recovery_alerts_enabled": bool(row["recovery_alerts_enabled"]),
        "low_battery_alerts_enabled": bool(row["low_battery_alerts_enabled"]),
        "weak_signal_alerts_enabled": bool(row["weak_signal_alerts_enabled"]),
        "password_set": password_set,
        "password_decryptable": password_decryptable,
        "last_send_error": row["last_send_error"],
        "last_send_error_at": row["last_send_error_at"],
    }


def get_notification_config_for_sending() -> Optional[dict]:
    """Internal use only (notifications.py, scripts/inactivity_check.py) -
    includes the decrypted password. Never route this to an API response."""
    row = _fetch_row()
    if row is None or not row["smtp_password"]:
        return None
    return {
        "inactivity_hours": row["inactivity_hours"],
        "smtp_server": row["smtp_server"],
        "smtp_port": row["smtp_port"],
        "smtp_user": row["smtp_user"],
        "smtp_password": decrypt_secret(row["smtp_password"]),
        "recipient_email": row["recipient_email"],
        "reset_alerts_enabled": bool(row["reset_alerts_enabled"]),
        "inactivity_alerts_enabled": bool(row["inactivity_alerts_enabled"]),
        "recovery_alerts_enabled": bool(row["recovery_alerts_enabled"]),
        "low_battery_alerts_enabled": bool(row["low_battery_alerts_enabled"]),
        "weak_signal_alerts_enabled": bool(row["weak_signal_alerts_enabled"]),
    }


def update_notification_config(update: NotificationConfigUpdate) -> dict:
    existing = _fetch_row()

    if existing is None and not update.smtp_password:
        raise HTTPException(status_code=400, detail="A password is required when saving for the first time.")

    conn = _connect()
    try:
        cur = conn.cursor()
        if existing is None:
            cur.execute(
                "INSERT INTO notification_config "
                "(id, inactivity_hours, smtp_server, smtp_port, smtp_user, smtp_password, recipient_email, "
                "reset_alerts_enabled, inactivity_alerts_enabled, recovery_alerts_enabled, "
                "low_battery_alerts_enabled, weak_signal_alerts_enabled) "
                "VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    update.inactivity_hours,
                    update.smtp_server,
                    update.smtp_port,
                    update.smtp_user,
                    encrypt_secret(update.smtp_password),
                    update.recipient_email,
                    update.reset_alerts_enabled,
                    update.inactivity_alerts_enabled,
                    update.recovery_alerts_enabled,
                    update.low_battery_alerts_enabled,
                    update.weak_signal_alerts_enabled,
                ),
            )
        elif update.smtp_password:
            cur.execute(
                "UPDATE notification_config SET inactivity_hours=?, smtp_server=?, smtp_port=?, "
                "smtp_user=?, smtp_password=?, recipient_email=?, reset_alerts_enabled=?, "
                "inactivity_alerts_enabled=?, recovery_alerts_enabled=?, low_battery_alerts_enabled=?, "
                "weak_signal_alerts_enabled=? WHERE id = 1",
                (
                    update.inactivity_hours,
                    update.smtp_server,
                    update.smtp_port,
                    update.smtp_user,
                    encrypt_secret(update.smtp_password),
                    update.recipient_email,
                    update.reset_alerts_enabled,
                    update.inactivity_alerts_enabled,
                    update.recovery_alerts_enabled,
                    update.low_battery_alerts_enabled,
                    update.weak_signal_alerts_enabled,
                ),
            )
        else:
            cur.execute(
                "UPDATE notification_config SET inactivity_hours=?, smtp_server=?, smtp_port=?, "
                "smtp_user=?, recipient_email=?, reset_alerts_enabled=?, inactivity_alerts_enabled=?, "
                "recovery_alerts_enabled=?, low_battery_alerts_enabled=?, weak_signal_alerts_enabled=? "
                "WHERE id = 1",
                (
                    update.inactivity_hours,
                    update.smtp_server,
                    update.smtp_port,
                    update.smtp_user,
                    update.recipient_email,
                    update.reset_alerts_enabled,
                    update.inactivity_alerts_enabled,
                    update.recovery_alerts_enabled,
                    update.low_battery_alerts_enabled,
                    update.weak_signal_alerts_enabled,
                ),
            )
        conn.commit()
    finally:
        conn.close()

    return get_notification_config_for_api()


def record_notification_send_result(error: Optional[str]) -> None:
    """Call after every real (non-test) send attempt. Clears the stored error
    on success, or records it on failure, so the config page always reflects
    whether the automated notification pipeline is actually working."""
    conn = _connect()
    try:
        cur = conn.cursor()
        cur.execute(
            "UPDATE notification_config SET last_send_error=?, last_send_error_at=? WHERE id = 1",
            (error, datetime.now() if error else None),
        )
        conn.commit()
    except mariadb.Error:
        log.exception("Failed to record notification send result")
    finally:
        conn.close()
