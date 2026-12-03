from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select

from ..config import today
from ..models import Batch, Customer, Mediator, Repay, Sale, User, Payout, ADMIN, SOTUVCHI
from ..security import any_company_user, admin_only, require, Ctx
from ..serializers import sale_out, batch_out
from .. import services as S

router = APIRouter(tags=["sotuv"])
seller = require(ADMIN, SOTUVCHI)


def _names(db, sales) -> dict:
    n = {}
    for s in sales:
        if s.mediator_id and ("m", s.mediator_id) not in n:
            n[("m", s.mediator_id)] = db.get(Mediator, s.mediator_id).name
        if s.customer_id and ("c", s.customer_id) not in n:
            n[("c", s.customer_id)] = db.get(Customer, s.customer_id).name
        if s.by_id and ("u", s.by_id) not in n:
            n[("u", s.by_id)] = db.get(User, s.by_id).name
    return n


def sales_out(ctx: Ctx, sales: list[Sale]) -> list[dict]:
    names = _names(ctx.db, sales)
    bs = {b.id: b for b in ctx.db.scalars(select(Batch).where(Batch.id.in_({s.batch_id for s in sales})))} if sales else {}
    return [sale_out(s, bs.get(s.batch_id), names, ctx.is_admin) for s in sales]


def totals(sales: list[Sale]) -> dict:
    rev = sum(s.qty * s.price for s in sales)
    cost = sum(s.cost for s in sales)
    com = sum(s.commission for s in sales)
    return dict(rev=rev, cost=cost, com=com, profit=rev - cost - com, qty=sum(s.qty for s in sales),
                paid=sum(s.paid for s in sales), count=len(sales))


@router.get("/sales")
def list_sales(day: date | None = None, mine: bool = False, ctx: Ctx = Depends(seller)):
    q = select(Sale).where(Sale.company_id == ctx.cid, Sale.day == (day or today()))
    if mine or not ctx.is_admin:
        q = q.where(Sale.by_id == ctx.user.id)
    sales = ctx.db.scalars(q.order_by(Sale.id.desc())).all()
    t = totals(sales)
    out = dict(items=sales_out(ctx, sales), totals=t if ctx.is_admin else {k: t[k] for k in ("rev", "qty", "paid", "count")})
    if ctx.is_admin:
        med = [s for s in sales if s.mediator_id]
        out["direct"] = totals([s for s in sales if not s.mediator_id])
        out["mediated"] = totals(med)
    else:
        rep = ctx.db.scalars(select(Repay).where(Repay.company_id == ctx.cid, Repay.day == today(), Repay.by_id == ctx.user.id)).all()
        out["collected"] = t["paid"] + sum(r.amount for r in rep)
    return out


class NewCustomerIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    phone: str = ""


class SaleIn(BaseModel):
    batch_id: int
    qty: int = Field(gt=0)
    price: int = Field(gt=0)
    mediator_id: int | None = None
    customer_id: int | None = None
    new_customer: NewCustomerIn | None = None
    paid: int | None = Field(default=None, ge=0)


@router.post("/sales")
def create_sale(data: SaleIn, ctx: Ctx = Depends(seller)):
    db = ctx.db
    b = S.get_owned(db, Batch, data.batch_id, ctx.cid)
    left = S.left_of(b, S.sold_map(db, [b.id]).get(b.id, 0))
    if b.stage < 4:
        raise HTTPException(400, "Bu xamirdan non hali tayyor emas")
    if data.qty > left:
        raise HTTPException(400, f"Omborda faqat {left} dona bor")
    med = None
    if data.mediator_id:
        if not ctx.company.use_mediators:
            raise HTTPException(400, "Vositachi bo‘limi o‘chirilgan")
        med = S.get_owned(db, Mediator, data.mediator_id, ctx.cid)
    total = data.qty * data.price
    cust_id = None
    if data.customer_id or data.new_customer:
        if not ctx.company.use_debt:
            raise HTTPException(400, "Qarzga sotish o‘chirilgan")
        if data.new_customer:
            c = Customer(company_id=ctx.cid, name=data.new_customer.name.strip(), phone=data.new_customer.phone.strip())
            db.add(c)
            db.flush()
        else:
            c = S.get_owned(db, Customer, data.customer_id, ctx.cid)
        cust_id = c.id
        paid = data.paid or 0
        if paid > total:
            raise HTTPException(400, "To‘langan summa savdodan ko‘p")
    else:
        paid = total
    s = Sale(company_id=ctx.cid, day=today(), batch_id=b.id, qty=data.qty, price=data.price, cost=round(S.unit_cost(b) * data.qty),
             mediator_id=med.id if med else None, commission=S.commission(med, data.qty, data.price), customer_id=cust_id,
             paid=paid, by_id=ctx.user.id)
    db.add(s)
    S.log(db, ctx.cid, ctx.user.id, "sale")
    db.commit()
    return sales_out(ctx, [s])[0]


@router.get("/batches/{bid}/sales")
def batch_sales(bid: int, ctx: Ctx = Depends(admin_only)):
    S.get_owned(ctx.db, Batch, bid, ctx.cid)
    return sales_out(ctx, ctx.db.scalars(select(Sale).where(Sale.batch_id == bid).order_by(Sale.id.desc())).all())


# ---------- asosiy ekran ----------
@router.get("/dashboard")
def dashboard(ctx: Ctx = Depends(admin_only)):
    db = ctx.db
    sales = db.scalars(select(Sale).where(Sale.company_id == ctx.cid, Sale.day == today()).order_by(Sale.id.desc())).all()
    t = totals(sales)
    med = totals([s for s in sales if s.mediator_id])
    bs = db.scalars(select(Batch).where(Batch.company_id == ctx.cid, Batch.stage < 4).order_by(Batch.id.desc())).all()
    ready = db.scalars(select(Batch).where(Batch.company_id == ctx.cid, Batch.stage >= 4)).all()
    sold = S.sold_map(db, [b.id for b in ready])
    stock = sum(S.left_of(b, sold.get(b.id, 0)) for b in ready)
    paid_today = sum(p.amount for p in db.scalars(select(Payout).where(Payout.company_id == ctx.cid, Payout.day == today())))
    flow = {str(k): sum(1 for b in bs if b.stage == k) for k in (1, 2, 3)}
    flow["4"] = sum(1 for b in ready if S.left_of(b, sold.get(b.id, 0)) > 0)
    return dict(totals=t, mediated=med, stock=stock, working=[batch_out(db, b, 0, True, ctx.company) for b in bs],
                flow=flow, recent=sales_out(ctx, sales[:4]), cash=S.cash_balance(db, ctx.company), paid_today=paid_today)


# ---------- vositachilar ----------
class MediatorIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    place: str = ""
    code: str = ""
    kind: Literal["per", "pct"] = "per"
    value: float = Field(default=0, ge=0)


@router.get("/mediators")
def mediators(ctx: Ctx = Depends(seller)):
    db = ctx.db
    ms = db.scalars(select(Mediator).where(Mediator.company_id == ctx.cid).order_by(Mediator.id)).all()
    sales = db.scalars(select(Sale).where(Sale.company_id == ctx.cid, Sale.day == today(), Sale.mediator_id.is_not(None))).all()
    out = []
    for m in ms:
        ss = [s for s in sales if s.mediator_id == m.id]
        d = dict(id=m.id, name=m.name, place=m.place, code=m.code, kind=m.kind, value=m.value)
        if ctx.is_admin:
            d["today"] = totals(ss)
        out.append(d)
    if ctx.is_admin:
        all_sales = db.scalars(select(Sale).where(Sale.company_id == ctx.cid, Sale.day == today())).all()
        return dict(items=out, today=totals(sales), all_rev=sum(s.qty * s.price for s in all_sales))
    return dict(items=out)


@router.post("/mediators")
def create_mediator(data: MediatorIn, ctx: Ctx = Depends(admin_only)):
    m = Mediator(company_id=ctx.cid, **data.model_dump())
    m.code = (m.code or m.name.split()[0]).upper()
    ctx.db.add(m)
    ctx.db.commit()
    return dict(id=m.id)


@router.get("/mediators/{mid}")
def mediator(mid: int, ctx: Ctx = Depends(admin_only)):
    m = S.get_owned(ctx.db, Mediator, mid, ctx.cid)
    ss = ctx.db.scalars(select(Sale).where(Sale.mediator_id == mid, Sale.day == today()).order_by(Sale.id.desc())).all()
    return dict(id=m.id, name=m.name, place=m.place, code=m.code, kind=m.kind, value=m.value, today=totals(ss), sales=sales_out(ctx, ss))


# ---------- mijozlar va qarz ----------
class CustomerIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    phone: str = ""
    limit: int = Field(default=0, ge=0)


class CustomerPatch(BaseModel):
    name: str | None = None
    phone: str | None = None
    limit: int | None = Field(default=None, ge=0)


@router.get("/customers")
def customers(ctx: Ctx = Depends(seller)):
    db = ctx.db
    debts = S.customer_debts(db, ctx.cid)
    cs = db.scalars(select(Customer).where(Customer.company_id == ctx.cid)).all()
    items = sorted([dict(id=c.id, name=c.name, phone=c.phone, limit=c.limit, debt=debts.get(c.id, 0)) for c in cs], key=lambda x: -x["debt"])
    tsales = db.scalars(select(Sale).where(Sale.company_id == ctx.cid, Sale.day == today(), Sale.customer_id.is_not(None))).all()
    trep = db.scalars(select(Repay).where(Repay.company_id == ctx.cid, Repay.day == today())).all()
    return dict(items=items, total=sum(max(0, x["debt"]) for x in items),
                today_credit=sum(s.qty * s.price - s.paid for s in tsales), today_repaid=sum(r.amount for r in trep))


@router.post("/customers")
def create_customer(data: CustomerIn, ctx: Ctx = Depends(seller)):
    c = Customer(company_id=ctx.cid, name=data.name.strip(), phone=data.phone.strip(), limit=data.limit)
    ctx.db.add(c)
    ctx.db.commit()
    return dict(id=c.id, name=c.name, phone=c.phone, limit=c.limit, debt=0)


@router.patch("/customers/{cid}")
def patch_customer(cid: int, data: CustomerPatch, ctx: Ctx = Depends(seller)):
    c = S.get_owned(ctx.db, Customer, cid, ctx.cid)
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(c, k, v.strip() if isinstance(v, str) else v)
    ctx.db.commit()
    return dict(id=c.id)


@router.get("/customers/{cid}")
def customer(cid: int, ctx: Ctx = Depends(seller)):
    db = ctx.db
    c = S.get_owned(db, Customer, cid, ctx.cid)
    start, end = S.month_range(today().strftime("%Y-%m"))
    sales = db.scalars(select(Sale).where(Sale.customer_id == cid)).all()
    reps = db.scalars(select(Repay).where(Repay.customer_id == cid)).all()
    bs = {b.id: b for b in db.scalars(select(Batch).where(Batch.id.in_({s.batch_id for s in sales})))} if sales else {}
    hist = [dict(k=s.created_at.isoformat(), kind="credit", amount=s.qty * s.price - s.paid, day=s.day.isoformat(), time=S.hm(s.created_at),
                 title=f"{s.qty} × {bs[s.batch_id].type.name}", paid=s.paid) for s in sales if s.qty * s.price > s.paid]
    hist += [dict(k=r.created_at.isoformat(), kind="repay", amount=r.amount, day=r.day.isoformat(), time=S.hm(r.created_at),
                  title="Qarz to‘lovi", note=r.note) for r in reps]
    hist.sort(key=lambda x: x["k"], reverse=True)
    return dict(id=c.id, name=c.name, phone=c.phone, limit=c.limit, debt=S.customer_debts(db, ctx.cid).get(cid, 0),
                month_credit=sum(s.qty * s.price - s.paid for s in sales if start <= s.day < end),
                month_repaid=sum(r.amount for r in reps if start <= r.day < end), history=hist[:20])


class RepayIn(BaseModel):
    amount: int = Field(gt=0)
    note: str = ""


@router.post("/customers/{cid}/repay")
def repay(cid: int, data: RepayIn, ctx: Ctx = Depends(seller)):
    db = ctx.db
    S.get_owned(db, Customer, cid, ctx.cid)
    debt = S.customer_debts(db, ctx.cid).get(cid, 0)
    if data.amount > debt:
        raise HTTPException(400, "Summa qarzdan ko‘p")
    db.add(Repay(company_id=ctx.cid, day=today(), customer_id=cid, amount=data.amount, note=data.note.strip(), by_id=ctx.user.id))
    S.log(db, ctx.cid, ctx.user.id, "repay")
    db.commit()
    return dict(debt=debt - data.amount)
