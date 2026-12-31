import logging
import smtplib
from datetime import datetime
from email.message import EmailMessage

from .notification_config import get_notification_config_for_sending, record_notification_send_result
from .reset_reasons import get_reset_from_code

log = logging.getLogger("greenhouse")

# Keeps a bad host/port from hanging the caller (a background task, or the
# standalone inactivity_check.py cron script) indefinitely.
SMTP_TIMEOUT_SECONDS = 10


def send_email(
    subject: str,
    body: str,
    *,
    smtp_server: str,
    smtp_port: int,
    smtp_user: str,
    smtp_password: str,
    recipient_email: str,
) -> None:
    """Connects and sends one email. Raises on any failure (bad credentials,
    unreachable host, rejected recipient, etc.) - callers decide how to
    report that."""
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = smtp_user
    msg["To"] = recipient_email
    msg.set_content(body)

    with smtplib.SMTP_SSL(smtp_server, smtp_port, timeout=SMTP_TIMEOUT_SECONDS) as smtp:
        smtp.login(smtp_user, smtp_password)
        smtp.send_message(msg)


def _send_configured_notification(subject: str, body: str, *, enabled_key: str) -> None:
    """Sends using the saved notification config, recording success/failure
    to notification_config.last_send_error so the config page always
    reflects whether the automated pipeline is actually working - this also
    catches a stale encryption key, since decrypting the stored password
    happens inside this same try block. `enabled_key` is the config field
    gating this particular notification type (e.g. "reset_alerts_enabled"),
    checked before sending so a disabled type doesn't need to touch
    last_send_error - it was never attempted, not failed."""
    try:
        config = get_notification_config_for_sending()
        if config is None:
            log.warning("Notification not sent (no notification config saved yet): %s", subject)
            return
        if not config[enabled_key]:
            log.info("Notification not sent (%s is disabled): %s", enabled_key, subject)
            return
        send_email(
            subject,
            body,
            smtp_server=config["smtp_server"],
            smtp_port=config["smtp_port"],
            smtp_user=config["smtp_user"],
            smtp_password=config["smtp_password"],
            recipient_email=config["recipient_email"],
        )
    except Exception as e:
        record_notification_send_result(str(e))
        raise
    else:
        record_notification_send_result(None)


def send_reset_error_notification(error_code: int, time: str):
    codeText = get_reset_from_code(error_code)
    subject = "Temperature Logger Reset Error"
    body = f"The temperature logger received an anomalous reset code at {time}.  The error code was {error_code}: {codeText}"
    _send_configured_notification(subject, body, enabled_key="reset_alerts_enabled")


def send_missed_data_notification(lastTime: datetime):
    subject = "Temperature Logger Missing Data"
    body = f"The temperature logger has not received data for a while.  The last time the device checked in was {lastTime}."
    _send_configured_notification(subject, body, enabled_key="inactivity_alerts_enabled")


def send_data_recovered_notification(downSince: datetime | None, recoveredAt: datetime):
    subject = "Temperature Logger Back Online"
    if downSince is not None:
        body = (
            f"The temperature logger has resumed sending data. It checked in at {recoveredAt}, "
            f"after being unreachable since {downSince}."
        )
    else:
        body = f"The temperature logger has resumed sending data. It checked in at {recoveredAt}."
    _send_configured_notification(subject, body, enabled_key="recovery_alerts_enabled")


def send_low_battery_notification(resting_millivolts: int, time: str):
    subject = "Temperature Logger Low Battery"
    body = (
        f"The temperature logger's battery is getting low: {resting_millivolts} mV resting, "
        f"as of {time}. Consider recharging the 18650 soon."
    )
    _send_configured_notification(subject, body, enabled_key="low_battery_alerts_enabled")


def send_weak_signal_notification(rssi: int, time: str):
    subject = "Temperature Logger Weak Wi-Fi Signal"
    body = (
        f"The temperature logger's Wi-Fi signal is weak: {rssi} dBm, as of {time}. "
        f"Consider moving the device closer to the router or adding a repeater."
    )
    _send_configured_notification(subject, body, enabled_key="weak_signal_alerts_enabled")


def send_test_email(
    *, smtp_server: str, smtp_port: int, smtp_user: str, smtp_password: str, recipient_email: str
) -> None:
    """Used by the notification config page's "Send Test Email" button.
    Deliberately doesn't touch last_send_error - that field reflects the
    automated pipeline's health, not an ad hoc manual test."""
    subject = "Sprout Watch Test Email"
    body = (
        "This is a test email from Sprout Watch's notification settings page. "
        "If you received this, your SMTP configuration is working."
    )
    send_email(
        subject,
        body,
        smtp_server=smtp_server,
        smtp_port=smtp_port,
        smtp_user=smtp_user,
        smtp_password=smtp_password,
        recipient_email=recipient_email,
    )
