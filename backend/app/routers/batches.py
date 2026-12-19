from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select, or_

from ..config import today
from ..models import Batch, BreadType, PriceChange, Sale, User, XAMIRCHI, STAGES
from ..security import any_company_user, admin_only, Ctx
from ..serializers import batch_out
from .. import services as S

router = APIRouter(tags=["xamirlar"])


def _out(ctx: Ctx, bs: list[Batch]) -> list[dict]:
    sold = S.sold_map(ctx.db, [b.id for b in bs])
    return [batch_out(ctx.db, b, sold.get(b.id, 0), ctx.is_admin, ctx.company) for b in bs]


def _can_stage(ctx: Ctx, stage: str) -> bool:
    return ctx.is_admin or stage in ctx.user.stages


@router.get("/batches")
def list_batches(scope: Literal["board", "work", "ready", "today"] = "board", ctx: Ctx = Depends(any_company_user)):
    q = select(Batch).where(Batch.company_id == ctx.cid)
    if scope == "work":
        q = q.where(Batch.stage < 4)
    elif scope == "today":
        q = q.where(Batch.day == today())
    else:  # board/ready: sotilmay qolganlar uchun oxirgi 60 kun
        q = q.where(or_(Batch.day == today(), Batch.stage < 4, Batch.day >= today() - timedelta(days=60)))
    bs = ctx.db.scalars(q.order_by(Batch.day.desc(), Batch.no.desc(), Batch.part)).all()
    out = _out(ctx, bs)
    if scope == "board":  # bugungi, jarayondagi va sotilmay qolgan xamirlar
        out = [x for x in out if x["day"] == today().isoformat() or x["stage"] < 4 or x["left"] > 0]
    if scope == "ready":
        out = [x for x in out if x["left"] > 0]
    return out


@router.get("/batches/{bid}")
def get_batch(bid: int, ctx: Ctx = Depends(any_company_user)):
    return _out(ctx, [S.get_owned(ctx.db, Batch, bid, ctx.cid)])[0]


class IngIn(BaseModel):
    material_id: int
    qty: float = Field(ge=0)


class CrewItem(BaseModel):
    worker_id: int
    role: str | None = None  # berilmasa — asosiy rol


class NewBatchIn(BaseModel):
    type_id: int
    kg: float = Field(default=0, ge=0, le=10000)  # flours berilsa, ularning yig'indisi olinadi
    plan: int = Field(gt=0, le=100000)
    crew: list[CrewItem | int] = []  # eski mijozlar faqat id yuboradi
    ingredients: list[IngIn] | None = None
    flours: list[IngIn] | None = None  # un turlari: [{material_id, qty (kg)}]


def _check_new(ctx: Ctx, data: NewBatchIn) -> tuple[BreadType, float, list[dict] | None]:
    """Tekshiradi va (non turi, jami un kg, un turlari) qaytaradi."""
    if not _can_stage(ctx, "qorish"):
        raise HTTPException(403, "Xamir qorishga ruxsat yo‘q")
    bt = S.get_owned(ctx.db, BreadType, data.type_id, ctx.cid)
    mats = S.materials_map(ctx.db, ctx.cid)
    for x in data.ingredients or []:
        if x.material_id not in mats:
            raise HTTPException(400, "Noma'lum xomashyo")
    flours, kg = None, data.kg
    if data.flours is not None:
        flours = [x.model_dump() for x in data.flours if x.qty > 0]
        for x in flours:
            if x["material_id"] not in mats or not mats[x["material_id"]].is_flour:
                raise HTTPException(400, "Noma'lum un turi")
        kg = round(sum(x["qty"] for x in flours), 3)
    if not 0 < kg <= 10000:
        raise HTTPException(400, "Un miqdorini kiriting")
    for x in data.crew:
        S.get_owned(ctx.db, User, x if isinstance(x, int) else x.worker_id, ctx.cid)
    return bt, kg, flours


def _crew(data) -> list:
    return [x if isinstance(x, int) else x.model_dump() for x in data.crew]


@router.post("/batches/preview")
def preview(data: NewBatchIn, ctx: Ctx = Depends(admin_only)):
    bt, kg, flours = _check_new(ctx, data)
    ing = [x.model_dump() for x in data.ingredients] if data.ingredients is not None else None
    items = S.default_costs(ctx.db, ctx.company, bt, kg, data.plan, _crew(data), "qorish", ing, flours)
    est = sum(x["amount"] for x in items) + sum(sum(x["amount"] for x in S.default_costs(ctx.db, ctx.company, bt, kg, data.plan, [], st)) for st in STAGES[1:])
    return dict(items=items, total=sum(x["amount"] for x in items), est_total=est, kg=kg)


@router.post("/batches")
def create_batch(data: NewBatchIn, ctx: Ctx = Depends(any_company_user)):
    bt, kg, flours = _check_new(ctx, data)
    db = ctx.db
    b = Batch(company_id=ctx.cid, day=today(), no=S.next_no(db, ctx.cid, today()), type_id=bt.id, kg=kg, plan=data.plan,
              crew=S.crew_json(db, ctx.cid, _crew(data)), times={}, created_by=ctx.user.id)
    db.add(b)
    db.flush()
    db.refresh(b)
    ing = [x.model_dump() for x in data.ingredients] if data.ingredients is not None else None
    S.complete_stage(db, b, "qorish", S.default_costs(db, ctx.company, bt, kg, data.plan, _crew(data), "qorish", ing, flours))
    S.log(db, ctx.cid, ctx.user.id, "batch")
    db.commit()
    db.refresh(b)
    return get_batch(b.id, ctx)


@router.get("/batches/{bid}/next")
def next_costs(bid: int, ctx: Ctx = Depends(admin_only)):
    b = S.get_owned(ctx.db, Batch, bid, ctx.cid)
    if b.stage >= 4:
        raise HTTPException(400, "Xamir tayyor")
    st = STAGES[b.stage]
    return dict(stage=st, items=S.default_costs(ctx.db, ctx.company, b.type, b.kg, b.plan, [], st), base=S.batch_total(b))


class CostIn(BaseModel):
    label: str
    amount: int = Field(ge=0)
    material_id: int | None = None
    qty: float | None = None


class AdvanceIn(BaseModel):
    items: list[CostIn] | None = None
    brak: int = Field(default=0, ge=0)


@router.post("/batches/{bid}/advance")
def advance(bid: int, data: AdvanceIn, ctx: Ctx = Depends(any_company_user)):
    db = ctx.db
    b = S.get_owned(db, Batch, bid, ctx.cid)
    if b.stage >= 4:
        raise HTTPException(400, "Xamir allaqachon tayyor")
    st = STAGES[b.stage]
    if not _can_stage(ctx, st):
        raise HTTPException(403, "Bu bosqich sizga tegishli emas")
    if ctx.is_admin and data.items is not None:
        mats = S.materials_map(db, ctx.cid)
        items = [dict(label=i.label, amount=i.amount, material_id=i.material_id if i.material_id in mats else None,
                      qty=i.qty if i.material_id in mats else None) for i in data.items]
    else:
        items = S.default_costs(db, ctx.company, b.type, b.kg, b.plan, [], st)
    S.complete_stage(db, b, st, items, data.brak)
    S.log(db, ctx.cid, ctx.user.id, st)
    db.commit()
    db.refresh(b)
    return get_batch(b.id, ctx)


class CrewIn(BaseModel):
    crew: list[CrewItem] | None = None
    worker_ids: list[int] | None = None  # eski mijozlar uchun


@router.post("/batches/{bid}/crew")
def crew(bid: int, data: CrewIn, ctx: Ctx = Depends(admin_only)):
    b = S.get_owned(ctx.db, Batch, bid, ctx.cid)
    items = [x.model_dump() for x in data.crew] if data.crew is not None else list(data.worker_ids or [])
    for x in items:
        S.get_owned(ctx.db, User, x["worker_id"] if isinstance(x, dict) else x, ctx.cid)
    S.set_crew(ctx.db, b, items)
    ctx.db.commit()
    ctx.db.refresh(b)
    return get_batch(b.id, ctx)


class SplitIn(BaseModel):
    share: float
    type_id: int
    plan_keep: int = Field(gt=0)
    plan_new: int = Field(gt=0)


@router.post("/batches/{bid}/split")
def split(bid: int, data: SplitIn, ctx: Ctx = Depends(any_company_user)):
    db = ctx.db
    b = S.get_owned(db, Batch, bid, ctx.cid)
    if not ctx.is_admin and not (b.stage < 4 and STAGES[b.stage] in ctx.user.stages + (["oshirish"] if ctx.user.has_role(XAMIRCHI) else [])):
        raise HTTPException(403, "Xamirni bo‘lishga ruxsat yo‘q")
    nb = S.split_batch(db, b, data.share, data.type_id, data.plan_keep, data.plan_new)
    S.log(db, ctx.cid, ctx.user.id, "split")
    db.commit()
    db.refresh(b)
    db.refresh(nb)
    return _out(ctx, [b, nb])


class PriceIn(BaseModel):
    price: int = Field(gt=0)
    scope: Literal["batch", "type"] = "batch"


@router.patch("/batches/{bid}/price")
def batch_price(bid: int, data: PriceIn, ctx: Ctx = Depends(admin_only)):
    b = S.get_owned(ctx.db, Batch, bid, ctx.cid)
    if data.scope == "batch":
        b.price = data.price
    else:
        if data.price != b.type.price:
            ctx.db.add(PriceChange(type_id=b.type_id, old=b.type.price, new=data.price))
            b.type.price = data.price
        b.price = None
    ctx.db.commit()
    return get_batch(b.id, ctx)


@router.get("/stock")
def stock(ctx: Ctx = Depends(any_company_user)):
    """Tayyor non ombori: sotuvchi va admin uchun."""
    db = ctx.db
    bs = db.scalars(select(Batch).where(Batch.company_id == ctx.cid, or_(Batch.stage < 4, Batch.day >= today() - timedelta(days=60)))
                    .order_by(Batch.day.desc(), Batch.no.desc(), Batch.part)).all()
    sold = S.sold_map(db, [b.id for b in bs])
    tsold: dict[int, int] = {}
    for tid, q in db.execute(select(Batch.type_id, Sale.qty).join(Batch, Batch.id == Sale.batch_id).where(Sale.company_id == ctx.cid, Sale.day == today())):
        tsold[tid] = tsold.get(tid, 0) + q
    ready = [b for b in bs if b.stage >= 4 and S.left_of(b, sold.get(b.id, 0)) > 0]
    baking = [b for b in bs if b.stage < 4]
    baked = [b for b in bs if b.stage >= 4 and b.day == today()]
    types = db.scalars(select(BreadType).where(BreadType.company_id == ctx.cid).order_by(BreadType.id)).all()
    rows = []
    for t in types:
        r = dict(type_id=t.id, name=t.name, price=t.price,
                 ready=sum(S.left_of(b, sold.get(b.id, 0)) for b in ready if b.type_id == t.id),
                 baked=sum(S.batch_qty(b) for b in baked if b.type_id == t.id), sold=tsold.get(t.id, 0),
                 coming=sum(b.plan for b in baking if b.type_id == t.id))
        if r["ready"] or r["baked"] or r["sold"] or r["coming"]:
            rows.append(r)
    return dict(types=rows, ready=_out(ctx, ready), baking=_out(ctx, baking),
                totals=dict(ready=sum(r["ready"] for r in rows), baked=sum(r["baked"] for r in rows),
                            sold=sum(tsold.values()), coming=sum(b.plan for b in baking)))
