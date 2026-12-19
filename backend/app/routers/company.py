from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select

from ..config import today
from ..models import User, BreadType, Material, RecipeItem, PriceChange, Batch, Payout, BatchCost, STAFF_ROLES, ADMIN
from ..security import admin_only, any_company_user, Ctx, apply_login
from ..serializers import user_out, company_out
from .. import services as S

router = APIRouter(tags=["korxona"])


# ---------- sozlamalar ----------
class SettingsIn(BaseModel):
    name: str | None = None
    use_mediators: bool | None = None
    use_debt: bool | None = None
    cash_initial: int | None = Field(default=None, ge=0)
    heat_per_kg: int | None = Field(default=None, ge=0)
    gas_per_piece: int | None = Field(default=None, ge=0)


@router.get("/settings")
def get_settings(ctx: Ctx = Depends(any_company_user)):
    return company_out(ctx.company)


@router.patch("/settings")
def patch_settings(data: SettingsIn, ctx: Ctx = Depends(admin_only)):
    if data.cash_initial is not None:
        spent = S.cash_balance(ctx.db, ctx.company) - ctx.company.cash_initial  # boshlang'ich qoldiqsiz kassa
        if data.cash_initial + spent < 0:
            need = -spent
            raise HTTPException(400, f"Boshlang‘ich qoldiq kamida {need:,} so‘m bo‘lsin, aks holda kassa minusga tushadi".replace(",", " "))
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(ctx.company, k, v)
    ctx.db.commit()
    return company_out(ctx.company)


# ---------- xodimlar ----------
def _ledger(ctx: Ctx, w: User) -> dict:
    db = ctx.db
    start, end = S.month_range(today().strftime("%Y-%m"))
    recent = db.execute(select(Batch, func.sum(BatchCost.amount)).join(BatchCost, BatchCost.batch_id == Batch.id)  # bir nechta rol — bitta qator
                        .where(BatchCost.worker_id == w.id).group_by(Batch.id).order_by(Batch.id.desc()).limit(8)).all()
    pays = db.scalars(select(Payout).where(Payout.worker_id == w.id).order_by(Payout.id.desc()).limit(6)).all()
    return dict(
        **user_out(w, with_login=ctx.is_admin), balance=S.worker_balance(db, w.id),
        month=dict(count=S.dough_count(db, w.id, start, end), earned=S.earned(db, w.id, start, end), paid=S.paid_to(db, w.id, start, end)),
        today=dict(count=S.dough_count(db, w.id, today(), None), earned=S.earned(db, w.id, today(), None),
                   paid=S.paid_to(db, w.id, today(), None)),
        batches=[dict(id=b.id, label=f"{b.no}{b.part}", day=b.day.isoformat(), type_name=b.type.name, amount=a) for b, a in recent],
        payouts=[dict(id=p.id, day=p.day.isoformat(), time=S.hm(p.created_at), amount=p.amount, kind=p.kind, note=p.note) for p in pays],
    )


@router.get("/workers")
def workers(ctx: Ctx = Depends(any_company_user)):
    db = ctx.db
    ws = db.scalars(select(User).where(User.company_id == ctx.cid, User.role.in_(STAFF_ROLES)).order_by(User.id)).all()
    if not ctx.is_admin:  # xodimlar faqat ismlarni ko'radi (xamirga ishchi belgilash uchun)
        return [dict(id=w.id, name=w.name, role=w.role, roles=w.role_list, role_name=user_out(w)["role_name"]) for w in ws if w.active]
    start, end = S.month_range(today().strftime("%Y-%m"))
    return [dict(**user_out(w, True), balance=S.worker_balance(db, w.id), month_count=S.dough_count(db, w.id, start, end),
                 today_paid=S.paid_to(db, w.id, today(), None)) for w in ws]


@router.get("/workers/{wid}")
def worker(wid: int, ctx: Ctx = Depends(any_company_user)):
    if not ctx.is_admin and wid != ctx.user.id:
        raise HTTPException(403, "Bu amal uchun ruxsat yo‘q")
    return _ledger(ctx, S.get_owned(ctx.db, User, wid, ctx.cid))


@router.get("/me/ledger")
def my_ledger(ctx: Ctx = Depends(any_company_user)):
    return _ledger(ctx, ctx.user)


StaffRole = Literal["xamirchi", "zuvalachi", "yopuvchi", "sotuvchi"]


class WorkerIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    role: StaffRole | None = None  # eski mijozlar uchun; yangi — roles
    roles: list[StaffRole] | None = None
    rate: int = Field(default=0, ge=0)
    rates: dict[StaffRole, int] | None = None  # har bir rol uchun haq
    phone: str = ""
    pin: str = ""
    active: bool = True


@router.post("/workers")
def create_worker(data: WorkerIn, ctx: Ctx = Depends(admin_only)):
    u = User(company_id=ctx.cid, name=data.name.strip(), rate=data.rate, active=data.active)
    u.set_roles(data.roles or ([data.role] if data.role else []))
    if data.rates is not None:
        u.set_rates(data.rates)
    ctx.db.add(u)
    apply_login(ctx.db, u, data.phone, data.pin)
    ctx.db.commit()
    return user_out(u, True)


class WorkerPatch(BaseModel):
    name: str | None = None
    role: StaffRole | None = None
    roles: list[StaffRole] | None = None
    rate: int | None = Field(default=None, ge=0)
    rates: dict[StaffRole, int] | None = None
    phone: str | None = None
    pin: str | None = None
    active: bool | None = None


@router.patch("/workers/{wid}")
def patch_worker(wid: int, data: WorkerPatch, ctx: Ctx = Depends(admin_only)):
    u = S.get_owned(ctx.db, User, wid, ctx.cid)
    if u.role == ADMIN:
        raise HTTPException(400, "Adminni bu yerda o‘zgartirib bo‘lmaydi")
    d = data.model_dump(exclude_none=True)
    apply_login(ctx.db, u, d.pop("phone", None), d.pop("pin", None))
    role, roles, rates = d.pop("role", None), d.pop("roles", None), d.pop("rates", None)
    if roles is not None or role:
        u.set_roles(roles if roles is not None else [role])
    for k, v in d.items():
        setattr(u, k, v)
    if rates is not None:
        u.set_rates(rates)
    ctx.db.commit()
    return user_out(u, True)


# ---------- non turlari, retsept, xomashyo ----------
def _type_out(ctx: Ctx, bt: BreadType, mats: dict) -> dict:
    d = dict(id=bt.id, name=bt.name, per_kg=bt.per_kg, price=bt.price, active=bt.active,
             recipe=[dict(material_id=r.material_id, name=mats[r.material_id].name, unit=mats[r.material_id].unit, per=r.per, qty=r.qty)
                     for r in bt.recipe if r.material_id in mats])
    last = ctx.db.scalar(select(PriceChange).where(PriceChange.type_id == bt.id).order_by(PriceChange.id.desc()))
    d["last_change"] = dict(old=last.old, at=last.at.strftime("%d.%m %H:%M")) if last else None
    if ctx.is_admin:
        b = ctx.db.scalar(select(Batch).where(Batch.type_id == bt.id, Batch.stage >= 4).order_by(Batch.id.desc()))
        if b:
            d["unit"] = round(S.unit_cost(b))
        else:  # 50 kg xamir bo'yicha taxmin
            plan = max(1, round(50 * bt.per_kg))
            tot = sum(sum(x["amount"] for x in S.default_costs(ctx.db, ctx.company, bt, 50, plan, [], st)) for st in ["qorish", "oshirish", "zuvala", "pishirish"])
            d["unit"] = round(tot / plan)
    return d


@router.get("/types")
def types(ctx: Ctx = Depends(any_company_user)):
    mats = S.materials_map(ctx.db, ctx.cid)
    return [_type_out(ctx, bt, mats) for bt in ctx.db.scalars(select(BreadType).where(BreadType.company_id == ctx.cid, BreadType.active).order_by(BreadType.id))]


class RecipeIn(BaseModel):
    material_id: int
    per: Literal["kg", "dona", "un"]  # un — aralashmadagi ulush (0..1)
    qty: float = Field(ge=0)


class TypeIn(BaseModel):
    name: str | None = None
    price: int | None = Field(default=None, ge=0)
    per_kg: float | None = Field(default=None, gt=0)
    recipe: list[RecipeIn] | None = None
    active: bool | None = None


def _set_recipe(ctx: Ctx, bt: BreadType, recipe: list[RecipeIn]):
    mats = S.materials_map(ctx.db, ctx.cid)
    bt.recipe.clear()
    for r in recipe:
        m = mats.get(r.material_id)
        # un turlari faqat aralashmada (per="un"), qolgan xomashyo faqat kg/dona bo'yicha
        if m and r.qty > 0 and (r.per == "un") == m.is_flour:
            bt.recipe.append(RecipeItem(material_id=r.material_id, per=r.per, qty=r.qty))


@router.post("/types")
def create_type(data: TypeIn, ctx: Ctx = Depends(admin_only)):
    if not data.name or data.price is None:
        raise HTTPException(400, "Nomi va narxini kiriting")
    bt = BreadType(company_id=ctx.cid, name=data.name.strip(), price=data.price, per_kg=data.per_kg or 3)
    ctx.db.add(bt)
    ctx.db.flush()
    if data.recipe is not None:
        _set_recipe(ctx, bt, data.recipe)
    else:
        mats = {m.code: m for m in S.materials_map(ctx.db, ctx.cid).values()}
        for code, q in (("tuz", .015), ("xamirturush", .01)):
            if code in mats:
                bt.recipe.append(RecipeItem(material_id=mats[code].id, per="kg", qty=q))
    ctx.db.commit()
    return _type_out(ctx, bt, S.materials_map(ctx.db, ctx.cid))


@router.patch("/types/{tid}")
def patch_type(tid: int, data: TypeIn, ctx: Ctx = Depends(admin_only)):
    bt = S.get_owned(ctx.db, BreadType, tid, ctx.cid)
    if data.price is not None and data.price != bt.price:
        ctx.db.add(PriceChange(type_id=bt.id, old=bt.price, new=data.price))
        bt.price = data.price
    for k in ("name", "per_kg", "active"):
        v = getattr(data, k)
        if v is not None:
            setattr(bt, k, v)
    if data.recipe is not None:
        _set_recipe(ctx, bt, data.recipe)
    ctx.db.commit()
    return _type_out(ctx, bt, S.materials_map(ctx.db, ctx.cid))


class MaterialIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    unit: Literal["kg", "l", "dona"] = "kg"
    price: int = Field(default=0, ge=0)
    is_flour: bool | None = None  # un turi (birligi doim kg)


def _mat_out(m: Material, admin: bool = True) -> dict:
    return dict(id=m.id, code=m.code, name=m.name, unit=m.unit, is_flour=m.is_flour, **({"price": m.price} if admin else {}))


@router.get("/materials")
def materials(ctx: Ctx = Depends(any_company_user)):
    S.flour(ctx.db, ctx.cid)
    ctx.db.commit()
    return [_mat_out(m, ctx.is_admin) for m in sorted(S.materials_map(ctx.db, ctx.cid).values(), key=lambda m: m.id)]


@router.post("/materials")
def create_material(data: MaterialIn, ctx: Ctx = Depends(admin_only)):
    fl = bool(data.is_flour)
    m = Material(company_id=ctx.cid, name=data.name.strip(), unit="kg" if fl else data.unit, price=data.price, is_flour=fl)
    ctx.db.add(m)
    ctx.db.commit()
    return _mat_out(m)


@router.patch("/materials/{mid}")
def patch_material(mid: int, data: MaterialIn, ctx: Ctx = Depends(admin_only)):
    m = S.get_owned(ctx.db, Material, mid, ctx.cid)
    m.name, m.price = data.name.strip(), data.price
    if data.is_flour is not None and m.code != "un":  # asosiy un doim un bo'lib qoladi
        m.is_flour = data.is_flour
    m.unit = "kg" if m.is_flour else data.unit
    ctx.db.commit()
    return _mat_out(m)
