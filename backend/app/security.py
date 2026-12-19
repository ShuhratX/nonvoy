import re
import time
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import Depends, HTTPException, Header
from sqlalchemy.orm import Session

from .config import SECRET_KEY, TOKEN_HOURS
from .db import get_db
from .models import User, Company, SUPER, ADMIN

ALGO = "HS256"


def phone_key(phone: str) -> str:
    """Kirish uchun kalit: davlat kodi bilan to'liq raqam ("+998 90 123 45 67" -> "998901234567")."""
    digits = re.sub(r"\D", "", phone or "")
    if len(digits) == 9:  # davlat kodisiz yozilgan O'zbekiston raqami
        digits = "998" + digits
    return digits if 10 <= len(digits) <= 15 else ""


def migrate_phone_keys(db: Session) -> int:
    """Eski kalitlarni (oxirgi 9 raqam) yangi formatga o'tkazadi. Servis ishga tushganda chaqiriladi."""
    from sqlalchemy import select
    n = 0
    for u in db.scalars(select(User).where(User.phone_key.is_not(None))):
        key = phone_key(u.phone) or None
        if key != u.phone_key:
            u.phone_key, n = key, n + 1
    if n:
        db.commit()
    return n


def hash_pin(pin: str) -> str:
    return bcrypt.hashpw(pin.encode(), bcrypt.gensalt()).decode()


def check_pin(pin: str, hashed: str | None) -> bool:
    if not hashed:
        return False
    try:
        return bcrypt.checkpw(pin.encode(), hashed.encode())
    except ValueError:
        return False


def apply_login(db: Session, u: User, phone: str | None, pin: str | None):
    """Telefon va PIN ni tekshirib, foydalanuvchiga yozadi (None — o'zgartirilmaydi)."""
    from sqlalchemy import select
    if phone is not None:
        key = phone_key(phone) if phone.strip() else None
        if phone.strip() and not key:
            raise HTTPException(400, "Telefon raqamni to‘liq kiriting")
        if key and db.scalar(select(User).where(User.phone_key == key, User.id != u.id)):
            raise HTTPException(400, "Bu telefon raqam boshqa foydalanuvchida bor")
        u.phone, u.phone_key = phone.strip(), key
    if pin:
        if not (4 <= len(pin) <= 8 and pin.isdigit()):
            raise HTTPException(400, "PIN kod 4–8 ta raqamdan iborat bo‘lsin")
        u.pin_hash = hash_pin(pin)
        if u.phone_key:
            login_ok(u.phone_key)  # yangi PIN bilan darhol kira olsin


def make_token(user: User) -> str:
    payload = {"sub": str(user.id), "exp": datetime.now(timezone.utc) + timedelta(hours=TOKEN_HOURS)}
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGO)


# PIN tanlab ko'rishdan himoya: 5 ta xato urinishdan keyin 5 daqiqa kutish
_fails: dict[str, list[float]] = {}


def login_guard(key: str):
    t = time.time()
    arr = [x for x in _fails.get(key, []) if t - x < 300]
    _fails[key] = arr
    if len(arr) >= 5:
        raise HTTPException(429, "Ko‘p marta xato kiritildi. 5 daqiqadan keyin urinib ko‘ring")


def login_failed(key: str):
    _fails.setdefault(key, []).append(time.time())


def login_ok(key: str):
    _fails.pop(key, None)


class Ctx:
    """Joriy foydalanuvchi va uning korxonasi."""

    def __init__(self, user: User, company: Company | None, db: Session):
        self.user, self.company, self.db = user, company, db

    @property
    def cid(self) -> int:
        return self.company.id

    @property
    def is_admin(self) -> bool:
        return self.user.role == ADMIN


def current(authorization: str = Header(default=""), db: Session = Depends(get_db)) -> Ctx:
    token = authorization.removeprefix("Bearer ").strip()
    if not token:
        raise HTTPException(401, "Kirish talab qilinadi")
    try:
        uid = int(jwt.decode(token, SECRET_KEY, algorithms=[ALGO])["sub"])
    except Exception:
        raise HTTPException(401, "Sessiya muddati tugagan, qayta kiring")
    user = db.get(User, uid)
    if not user or not user.active:
        raise HTTPException(401, "Foydalanuvchi topilmadi")
    company = db.get(Company, user.company_id) if user.company_id else None
    if company and company.blocked:
        raise HTTPException(403, "Korxona bloklangan. Asosiy admin bilan bog‘laning")
    return Ctx(user, company, db)


def require(*roles: str):
    def dep(ctx: Ctx = Depends(current)) -> Ctx:
        if not ctx.user.has_role(*roles):
            raise HTTPException(403, "Bu amal uchun ruxsat yo‘q")
        return ctx
    return dep


def any_company_user(ctx: Ctx = Depends(current)) -> Ctx:
    if ctx.user.role == SUPER or not ctx.company:
        raise HTTPException(403, "Bu amal uchun ruxsat yo‘q")
    return ctx


admin_only = require(ADMIN)
super_only = require(SUPER)
