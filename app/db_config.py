import os

DB_CONFIG = {
        "user": os.environ.get("DB_USER"),
        "password": os.environ.get("DB_PASSWORD"),
        "host": "localhost",
        "port": 3306,
        "database": "greenhouse_data",
    }

def get_db_config():
    return DB_CONFIG