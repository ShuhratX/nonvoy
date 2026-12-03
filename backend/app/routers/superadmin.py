from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select, func

from ..bootstrap import setup_company
from ..config import today
from ..models import Company, User, Batch, Sale, ADMIN
from ..security import super_only, Ctx, phone_key, hash_pin, apply_login
from .. import services as S

router = APIRouter(prefix="/super", tags=["asosiy admin"])


def _admin(db, cid):
    return db.scalar(select(User).where(User.company_id == cid, User.role == ADMIN))


def _row(db, c: Company) -> dict:
    info = S.activity_info(db, c.id)
    a = _admin(db, c.id)
    return dict(id=c.id, name=c.name, city=c.city, blocked=c.blocked, created=c.created_at.date().isoformat(),
                status=S.company_status(c, info), admin=dict(name=a.name, phone=a.phone) if a else None, **info)


@router.get("/companies")
def companies(ctx: Ctx = Depends(super_only)):
    return [_row(ctx.db, c) for c in ctx.db.scalars(select(Company).order_by(Company.id))]


@router.get("/companies/{cid}")
def company(cid: int, ctx: Ctx = Depends(super_only)):
    c = ctx.db.get(Company, cid)
    if not c:
        raise HTTPException(404, "Topilmadi")
    start, end = S.month_range(today().strftime("%Y-%m"))
    d = _row(ctx.db, c)
    d["month_batches"] = ctx.db.scalar(select(func.count()).select_from(Batch).where(Batch.company_id == cid, Batch.day >= start, Batch.day < end))
    d["month_sales"] = ctx.db.scalar(select(func.count()).select_from(Sale).where(Sale.company_id == cid, Sale.day >= start, Sale.day < end))
    return d


class CompanyIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    city: str = ""
    admin_name: str = Field(min_length=1, max_length=120)
    admin_phone: str
    admin_pin: str = Field(min_length=4, max_length=8)


@router.post("/companies")
def create_company(data: CompanyIn, ctx: Ctx = Depends(super_only)):
    db = ctx.db
    key = phone_key(data.admin_phone)
    if not key:
        raise HTTPException(400, "Telefon raqamni to‘liq kiriting")
    if db.scalar(select(User).where(User.phone_key == key)):
        raise HTTPException(400, "Bu telefon raqam boshqa foydalanuvchida bor")
    c = Company(name=data.name.strip(), city=data.city.strip())
    db.add(c)
    db.flush()
    setup_company(db, c)
    db.add(User(company_id=c.id, name=data.admin_name.strip(), role=ADMIN, phone=data.admin_phone.strip(),
                phone_key=key, pin_hash=hash_pin(data.admin_pin)))
    db.commit()
    return _row(db, c)


class CompanyPatch(BaseModel):
    blocked: bool | None = None
    name: str | None = None
    city: str | None = None


@router.patch("/companies/{cid}")
def patch_company(cid: int, data: CompanyPatch, ctx: Ctx = Depends(super_only)):
    c = ctx.db.get(Company, cid)
    if not c:
        raise HTTPException(404, "Topilmadi")
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(c, k, v)
    ctx.db.commit()
    return _row(ctx.db, c)


class AdminPatch(BaseModel):
    name: str | None = Field(default=None, max_length=120)
    phone: str | None = None
    pin: str | None = None


@router.patch("/companies/{cid}/admin")
def patch_admin(cid: int, data: AdminPatch, ctx: Ctx = Depends(super_only)):
    """Korxona admini ma'lumotlarini tuzatish va unutilgan PIN kodni tiklash."""
    c = ctx.db.get(Company, cid)
    a = _admin(ctx.db, cid) if c else None
    if not a:
        raise HTTPException(404, "Topilmadi")
    if data.name is not None:
        if not data.name.strip():
            raise HTTPException(400, "Ismni kiriting")
        a.name = data.name.strip()
    if data.phone is not None and not data.phone.strip():
        raise HTTPException(400, "Telefon raqamni kiriting")
    apply_login(ctx.db, a, data.phone, data.pin)
    ctx.db.commit()
    return _row(ctx.db, c)
