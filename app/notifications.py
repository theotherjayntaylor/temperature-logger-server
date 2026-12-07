"""Avoid hardcoding your APP_PASSWORD directly into scripts that you plan 
to share or push to version control (like GitHub). Instead, store it as an 
environment variable using os.environ.get("SMTP_PASSWORD") 
or a .env file with the python-dotenv library"""

import os
import smtplib
from email.message import EmailMessage
from datetime import datetime
from .reset_reasons import get_reset_from_code

def send_notification(subject: str, body: str) -> None:
    
    # Pull credentials from environment variables, or fallback to strings
    sender_email = os.environ.get("EMAIL_USER", "")
    app_password = os.environ.get("SMTP_PASSWORD", "")
    recipient_email = os.environ.get("RECIPIENT_USER", "")
    smtp_server_address = os.environ.get("SMTP_SERVER", "")
    smtp_server_port = int(os.environ.get("SMTP_PORT", "465"))
    
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = sender_email
    msg["To"] = recipient_email
    msg.set_content(body)

    with smtplib.SMTP_SSL(smtp_server_address, smtp_server_port) as smtp:
        smtp.login(sender_email, app_password)
        smtp.send_message(msg)

def send_reset_error_notification(error_code: int, time: str):
    codeText = get_reset_from_code(error_code)
    subject = "Temperature Logger Reset Error"
    body = f"The temperature logger received an anomalous reset code at {time}.  The error code was {error_code}: {codeText}"
    send_notification(subject, body)

def send_missed_data_notification(lastTime: datetime):
    subject = "Temperature Logger Missing Data"
    body = f"The temperature logger has not received data for a while.  The last time the device checked in was {lastTime}."
    send_notification(subject, body)