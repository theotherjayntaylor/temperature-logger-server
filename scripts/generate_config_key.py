"""Run once per deployment, then paste the output into .env as CONFIG_ENCRYPTION_KEY.

Losing or regenerating this key makes any previously-encrypted value (e.g. the
stored SMTP password) permanently unreadable - back it up along with the rest
of your .env, not just this repo.
"""

from cryptography.fernet import Fernet

if __name__ == "__main__":
    print(Fernet.generate_key().decode())
