import os
from datetime import datetime, date
from zoneinfo import ZoneInfo

# Standart baza doim backend/nonvoy.db — qaysi papkadan ishga tushirilganiga bog'liq emas
_DEFAULT_DB = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "nonvoy.db")).replace("\\", "/")
DATABASE_URL = os.getenv("NONVOY_DB", f"sqlite:///{_DEFAULT_DB}")
SECRET_KEY = os.getenv("NONVOY_SECRET", "change-me-in-production")
TOKEN_HOURS = int(os.getenv("NONVOY_TOKEN_HOURS", "720"))
TZ = ZoneInfo(os.getenv("NONVOY_TZ", "Asia/Tashkent"))
CORS_ORIGINS = [o for o in os.getenv("NONVOY_CORS", "*").split(",") if o]
FRONTEND_DIST = os.getenv("NONVOY_FRONTEND", os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "dist"))


def now() -> datetime:
    """Mahalliy vaqt (vaqt zonasisiz saqlanadi)."""
    return datetime.now(TZ).replace(tzinfo=None, microsecond=0)


def today() -> date:
    return now().date()
