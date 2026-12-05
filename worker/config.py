"""Settings from worker/.env and a shared Firestore client.

Every other module imports from here, so env loading and Firebase init happen
exactly once.
"""
import os
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

HERE = Path(__file__).resolve().parent
load_dotenv(HERE / ".env")


def env(name: str, default: str | None = None) -> str:
    value = os.getenv(name, default)
    if value is None or value == "":
        raise RuntimeError(f"Missing setting {name} in worker/.env (see .env.example)")
    return value


AI_PROVIDER = os.getenv("AI_PROVIDER", "openai_compat")
WORDS_PER_CATEGORY = int(os.getenv("WORDS_PER_CATEGORY", "10"))
MAX_AI_ENTRIES = int(os.getenv("MAX_AI_ENTRIES", "1500"))


@lru_cache
def db():
    """Firestore client via the Admin SDK (bypasses security rules)."""
    import firebase_admin
    from firebase_admin import credentials, firestore

    if not firebase_admin._apps:
        key_path = Path(env("GOOGLE_APPLICATION_CREDENTIALS", "../serviceAccount.json"))
        if not key_path.is_absolute():
            key_path = (HERE / key_path).resolve()
        firebase_admin.initialize_app(credentials.Certificate(str(key_path)))
    return firestore.client()
