from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import User, Company, ADMIN, SUPER
from ..security import phone_key, check_pin, make_token, current, Ctx, login_guard, login_failed, login_ok, apply_login
from ..serializers import user_out, company_out

router = APIRouter(prefix="/auth", tags=["kirish"])


class LoginIn(BaseModel):
    phone: str
    pin: str


def me_payload(u: User, c: Company | None) -> dict:
    return dict(user=user_out(u, with_login=u.role in (ADMIN, SUPER)), company=company_out(c) if c else None)


@router.post("/login")
def login(data: LoginIn, db: Session = Depends(get_db)):
    key = phone_key(data.phone)
    if not key or not data.pin:
        raise HTTPException(400, "Telefon raqam va PIN kodni kiriting")
    login_guard(key)
    u = db.scalar(select(User).where(User.phone_key == key))
    if not u or not u.active or not check_pin(data.pin, u.pin_hash):
        login_failed(key)
        raise HTTPException(401, "Telefon raqam yoki PIN kod noto‘g‘ri")
    c = db.get(Company, u.company_id) if u.company_id else None
    if c and c.blocked:
        raise HTTPException(403, "Korxona bloklangan. Asosiy admin bilan bog‘laning")
    login_ok(key)
    return dict(token=make_token(u), **me_payload(u, c))


@router.get("/me")
def me(ctx: Ctx = Depends(current)):
    return me_payload(ctx.user, ctx.company)


class ProfileIn(BaseModel):
    current_pin: str
    name: str | None = Field(default=None, max_length=120)
    phone: str | None = None
    new_pin: str | None = None


@router.patch("/me")
def update_me(data: ProfileIn, ctx: Ctx = Depends(current)):
    """Korxona admini va asosiy admin o'z ismi, telefoni va PIN kodini o'zgartiradi."""
    u = ctx.user
    if u.role not in (ADMIN, SUPER):
        raise HTTPException(403, "Ma’lumotlaringizni korxona admini o‘zgartiradi")
    if not check_pin(data.current_pin, u.pin_hash):
        raise HTTPException(400, "Joriy PIN kod noto‘g‘ri")
    if data.name is not None:
        if not data.name.strip():
            raise HTTPException(400, "Ismni kiriting")
        u.name = data.name.strip()
    if data.phone is not None and not data.phone.strip():
        raise HTTPException(400, "Telefon raqamni kiriting")
    apply_login(ctx.db, u, data.phone, data.new_pin)
    ctx.db.commit()
    return me_payload(u, ctx.company)
