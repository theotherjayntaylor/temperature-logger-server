"""Encrypts secrets (e.g. the SMTP password) stored in the database.

The key lives in CONFIG_ENCRYPTION_KEY (.env), generated once via
scripts/generate_config_key.py. It is never written anywhere else, so if it's
ever lost or rotated, anything previously encrypted with the old key becomes
permanently unreadable - that's by design, not a bug. The fix is simply to
re-enter the secret (e.g. the SMTP password) once the new key is in place.
"""

import os
from functools import lru_cache

from cryptography.fernet import Fernet, InvalidToken


class ConfigEncryptionKeyMissing(Exception):
    pass


@lru_cache(maxsize=1)
def _fernet() -> Fernet:
    key = os.environ.get("CONFIG_ENCRYPTION_KEY")
    if not key:
        raise ConfigEncryptionKeyMissing(
            "CONFIG_ENCRYPTION_KEY is not set. Generate one with "
            "scripts/generate_config_key.py and add it to .env."
        )
    return Fernet(key.encode())


def encrypt_secret(plaintext: str) -> str:
    return _fernet().encrypt(plaintext.encode()).decode()


def decrypt_secret(ciphertext: str) -> str:
    """Raises cryptography.fernet.InvalidToken if the key doesn't match (e.g.
    CONFIG_ENCRYPTION_KEY was rotated since this value was encrypted)."""
    return _fernet().decrypt(ciphertext.encode()).decode()


def can_decrypt(ciphertext: str) -> bool:
    """A non-throwing check for the config page to report in `password_decryptable`."""
    try:
        decrypt_secret(ciphertext)
        return True
    except InvalidToken:
        return False
