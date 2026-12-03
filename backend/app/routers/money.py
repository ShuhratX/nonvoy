from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select, func

from ..config import today
from ..models import (Batch, Customer, Expense, Material, Payout, Purchase, PurchaseItem, Repay, Sale, Supplier, SupplierPay, User,
                      STAFF_ROLES)
from ..security import admin_only, Ctx
from .. import services as S
from .sales import totals

router = APIRouter(tags=["kassa va hisobot"])


# ---------- kassa ----------
@router.get("/cash")
def cash(ctx: Ctx = Depends(admin_only)):
    db, cid, d = ctx.db, ctx.cid, today()
    f = S.cash_flows(db, cid, d, None)
    ops = []
    for s in db.scalars(select(Sale).where(Sale.company_id == cid, Sale.day == d, Sale.paid > 0)):
        b = db.get(Batch, s.batch_id)
        ops.append(dict(t=S.hm(s.created_at), inn=True, amount=s.paid, title=f"{s.qty} × {b.type.name}", sub="Savdo"))
    for r in db.scalars(select(Repay).where(Repay.company_id == cid, Repay.day == d)):
        ops.append(dict(t=S.hm(r.created_at), inn=True, amount=r.amount, title=f"{db.get(Customer, r.customer_id).name} — qarz to‘lovi", sub="Mijoz"))
    for p in db.scalars(select(Payout).where(Payout.company_id == cid, Payout.day == d)):
        ops.append(dict(t=S.hm(p.created_at), inn=False, amount=p.amount, title=f"{db.get(User, p.worker_id).name} — ish haqi", sub=p.kind + (f" · {p.note}" if p.note else "")))
    for x in db.scalars(select(Purchase).where(Purchase.company_id == cid, Purchase.day == d, Purchase.paid > 0)):
        ops.append(dict(t=S.hm(x.created_at), inn=False, amount=x.paid, title=f"{db.get(Supplier, x.supplier_id).name} — xarid", sub=_items_txt(db, x)))
    for x in db.scalars(select(SupplierPay).where(SupplierPay.company_id == cid, SupplierPay.day == d)):
        ops.append(dict(t=S.hm(x.created_at), inn=False, amount=x.amount, title=f"{db.get(Supplier, x.supplier_id).name} — qarz to‘lovi", sub="Ta’minotchi"))
    for x in db.scalars(select(Expense).where(Expense.company_id == cid, Expense.day == d)):
        ops.append(dict(t=S.hm(x.created_at), inn=False, amount=x.amount, title=x.category, sub=x.note or "Boshqa chiqim"))
    ops.sort(key=lambda o: o["t"], reverse=True)
    return dict(balance=S.cash_balance(db, ctx.company), open=S.cash_balance(db, ctx.company, before=d),
                inflow=f["sales"] + f["repays"], outflow=f["payouts"] + f["purchases"] + f["supplier_pays"] + f["expenses"], ops=ops)


class ExpenseIn(BaseModel):
    amount: int = Field(gt=0)
    category: Literal["Egasiga topshirildi", "Ijara", "Kommunal", "Ta'mirlash", "Boshqa"] = "Boshqa"
    note: str = ""


@router.post("/expenses")
def expense(data: ExpenseIn, ctx: Ctx = Depends(admin_only)):
    S.require_cash(ctx.db, ctx.company, data.amount)
    ctx.db.add(Expense(company_id=ctx.cid, day=today(), amount=data.amount, category=data.category, note=data.note.strip()))
    S.log(ctx.db, ctx.cid, ctx.user.id, "expense")
    ctx.db.commit()
    return dict(cash=S.cash_balance(ctx.db, ctx.company))


class PayoutIn(BaseModel):
    worker_id: int
    amount: int = Field(gt=0)
    kind: Literal["Avans", "Oylik", "Bonus"] = "Avans"
    note: str = ""


@router.post("/payouts")
def payout(data: PayoutIn, ctx: Ctx = Depends(admin_only)):
    w = S.get_owned(ctx.db, User, data.worker_id, ctx.cid)
    if w.role not in STAFF_ROLES:
        raise HTTPException(400, "Faqat xodimga pul beriladi")
    S.require_cash(ctx.db, ctx.company, data.amount)
    ctx.db.add(Payout(company_id=ctx.cid, day=today(), worker_id=w.id, amount=data.amount, kind=data.kind, note=data.note.strip()))
    S.log(ctx.db, ctx.cid, ctx.user.id, "payout")
    ctx.db.commit()
    return dict(balance=S.worker_balance(ctx.db, w.id), cash=S.cash_balance(ctx.db, ctx.company))


# ---------- ta'minot ----------
def _items_txt(db, x: Purchase) -> str:
    return ", ".join(f"{db.get(Material, i.material_id).name} {i.qty:g} {db.get(Material, i.material_id).unit}" for i in x.items)


def _purchase_out(db, x: Purchase) -> dict:
    return dict(id=x.id, day=x.day.isoformat(), time=S.hm(x.created_at), supplier_id=x.supplier_id,
                supplier=db.get(Supplier, x.supplier_id).name, total=x.total, paid=x.paid, debt=x.total - x.paid, items_txt=_items_txt(db, x))


@router.get("/supply")
def supply(ctx: Ctx = Depends(admin_only)):
    db, cid = ctx.db, ctx.cid
    start, end = S.month_range(today().strftime("%Y-%m"))
    debts = S.supplier_debts(db, cid)
    sups = db.scalars(select(Supplier).where(Supplier.company_id == cid)).all()
    mp = db.scalars(select(Purchase).where(Purchase.company_id == cid, Purchase.day >= start, Purchase.day < end)).all()
    msp = db.scalars(select(SupplierPay).where(SupplierPay.company_id == cid, SupplierPay.day >= start, SupplierPay.day < end)).all()
    recent = db.scalars(select(Purchase).where(Purchase.company_id == cid).order_by(Purchase.id.desc()).limit(8)).all()
    return dict(
        debt=sum(max(0, debts.get(s.id, 0)) for s in sups), month_total=sum(x.total for x in mp),
        month_paid=sum(x.paid for x in mp) + sum(x.amount for x in msp), materials=S.material_stock(db, cid),
        suppliers=sorted([dict(id=s.id, name=s.name, phone=s.phone, note=s.note, debt=debts.get(s.id, 0)) for s in sups], key=lambda x: -x["debt"]),
        recent=[_purchase_out(db, x) for x in recent])


class SupplierIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    phone: str = ""
    note: str = ""


@router.post("/suppliers")
def create_supplier(data: SupplierIn, ctx: Ctx = Depends(admin_only)):
    s = Supplier(company_id=ctx.cid, name=data.name.strip(), phone=data.phone.strip(), note=data.note.strip())
    ctx.db.add(s)
    ctx.db.commit()
    return dict(id=s.id, name=s.name, phone=s.phone, note=s.note, debt=0)


@router.patch("/suppliers/{sid}")
def patch_supplier(sid: int, data: SupplierIn, ctx: Ctx = Depends(admin_only)):
    s = S.get_owned(ctx.db, Supplier, sid, ctx.cid)
    s.name, s.phone, s.note = data.name.strip(), data.phone.strip(), data.note.strip()
    ctx.db.commit()
    return dict(id=s.id)


@router.get("/suppliers/{sid}")
def supplier(sid: int, ctx: Ctx = Depends(admin_only)):
    db = ctx.db
    s = S.get_owned(db, Supplier, sid, ctx.cid)
    start, end = S.month_range(today().strftime("%Y-%m"))
    ps = db.scalars(select(Purchase).where(Purchase.supplier_id == sid)).all()
    pays = db.scalars(select(SupplierPay).where(SupplierPay.supplier_id == sid)).all()
    hist = [dict(k=x.created_at.isoformat(), kind="purchase", amount=x.total, paid=x.paid, day=x.day.isoformat(), time=S.hm(x.created_at),
                 title="Xarid: " + _items_txt(db, x)) for x in ps]
    hist += [dict(k=x.created_at.isoformat(), kind="pay", amount=x.amount, day=x.day.isoformat(), time=S.hm(x.created_at),
                  title="Qarz to‘lovi", note=x.note) for x in pays]
    hist.sort(key=lambda h: h["k"], reverse=True)
    return dict(id=s.id, name=s.name, phone=s.phone, note=s.note, debt=S.supplier_debts(db, ctx.cid).get(sid, 0),
                month_total=sum(x.total for x in ps if start <= x.day < end),
                month_paid=sum(x.paid for x in ps if start <= x.day < end) + sum(x.amount for x in pays if start <= x.day < end),
                last_day=max((x.day for x in ps), default=None), history=hist[:20])


class PItemIn(BaseModel):
    material_id: int
    qty: float = Field(gt=0)
    price: int = Field(ge=0)


class PurchaseIn(BaseModel):
    supplier_id: int | None = None
    new_supplier: SupplierIn | None = None
    items: list[PItemIn] = Field(min_length=1)
    paid: int = Field(ge=0)


@router.post("/purchases")
def create_purchase(data: PurchaseIn, ctx: Ctx = Depends(admin_only)):
    db = ctx.db
    mats = S.materials_map(db, ctx.cid)
    for i in data.items:
        if i.material_id not in mats:
            raise HTTPException(400, "Noma'lum xomashyo")
    total = round(sum(i.qty * i.price for i in data.items))
    if data.paid > total:
        raise HTTPException(400, "To‘lov xarid summasidan ko‘p")
    S.require_cash(db, ctx.company, data.paid)
    if data.new_supplier:
        sup = Supplier(company_id=ctx.cid, name=data.new_supplier.name.strip(), phone=data.new_supplier.phone.strip(),
                       note=data.new_supplier.note.strip() or ", ".join(mats[i.material_id].name for i in data.items))
        db.add(sup)
        db.flush()
    elif data.supplier_id:
        sup = S.get_owned(db, Supplier, data.supplier_id, ctx.cid)
    else:
        raise HTTPException(400, "Ta’minotchini tanlang")
    x = Purchase(company_id=ctx.cid, day=today(), supplier_id=sup.id, total=total, paid=data.paid, by_id=ctx.user.id)
    db.add(x)
    db.flush()
    for i in data.items:
        db.add(PurchaseItem(purchase_id=x.id, material_id=i.material_id, qty=i.qty, price=i.price))
        mats[i.material_id].price = i.price  # keyingi xamirlar shu narxdan hisoblanadi
    S.log(db, ctx.cid, ctx.user.id, "purchase")
    db.commit()
    db.refresh(x)
    return _purchase_out(db, x)


class SPayIn(BaseModel):
    amount: int = Field(gt=0)
    note: str = ""


@router.post("/suppliers/{sid}/pay")
def pay_supplier(sid: int, data: SPayIn, ctx: Ctx = Depends(admin_only)):
    db = ctx.db
    S.get_owned(db, Supplier, sid, ctx.cid)
    debt = S.supplier_debts(db, ctx.cid).get(sid, 0)
    if data.amount > debt:
        raise HTTPException(400, "Summa qarzdan ko‘p")
    S.require_cash(db, ctx.company, data.amount)
    db.add(SupplierPay(company_id=ctx.cid, day=today(), supplier_id=sid, amount=data.amount, note=data.note.strip()))
    S.log(db, ctx.cid, ctx.user.id, "supplier_pay")
    db.commit()
    return dict(debt=debt - data.amount)


# ---------- oylik hisobot ----------
@router.get("/reports/month")
def month_report(m: str | None = None, ctx: Ctx = Depends(admin_only)):
    db, cid = ctx.db, ctx.cid
    m = m or today().strftime("%Y-%m")
    try:
        start, end = S.month_range(m)
    except ValueError:
        raise HTTPException(400, "Oy noto‘g‘ri")
    sales = db.scalars(select(Sale).where(Sale.company_id == cid, Sale.day >= start, Sale.day < end)).all()
    t = totals(sales)
    t["days"] = len({s.day for s in sales})
    workers = db.scalars(select(User).where(User.company_id == cid, User.role.in_(STAFF_ROLES)).order_by(User.id)).all()
    wrows = []
    for w in workers:
        st = S.earned(db, w.id, end=start) - S.paid_to(db, w.id, end=start)
        ea, pa = S.earned(db, w.id, start, end), S.paid_to(db, w.id, start, end)
        if st or ea or pa:
            wrows.append(dict(id=w.id, name=w.name, start=st, earned=ea, paid=pa, count=S.dough_count(db, w.id, start, end), end=st + ea - pa))
    pays = db.scalars(select(Payout).where(Payout.company_id == cid, Payout.day >= start, Payout.day < end).order_by(Payout.id.desc())).all()
    names = {w.id: w.name for w in workers}
    # mijozlar
    d_end = S.customer_debts(db, cid, end)
    reps = db.scalars(select(Repay).where(Repay.company_id == cid, Repay.day >= start, Repay.day < end)).all()
    crows = []
    for c in db.scalars(select(Customer).where(Customer.company_id == cid)):
        cr = sum(s.qty * s.price - s.paid for s in sales if s.customer_id == c.id)
        rp = sum(r.amount for r in reps if r.customer_id == c.id)
        if cr or rp or d_end.get(c.id):
            crows.append(dict(id=c.id, name=c.name, credit=cr, repaid=rp, end=d_end.get(c.id, 0)))
    # ta'minotchilar
    ps = db.scalars(select(Purchase).where(Purchase.company_id == cid, Purchase.day >= start, Purchase.day < end)).all()
    sp = db.scalars(select(SupplierPay).where(SupplierPay.company_id == cid, SupplierPay.day >= start, SupplierPay.day < end)).all()
    f = S.cash_flows(db, cid, start, end)
    first = min([x for x in (db.scalar(select(func.min(Sale.day)).where(Sale.company_id == cid)),
                             db.scalar(select(func.min(Payout.day)).where(Payout.company_id == cid))) if x] or [today()])
    return dict(
        month=m, first_month=first.strftime("%Y-%m"), current_month=today().strftime("%Y-%m"), totals=t,
        workers=wrows, workers_total=dict(earned=sum(r["earned"] for r in wrows), paid=sum(r["paid"] for r in wrows),
                                          owed=sum(r["end"] for r in wrows if r["end"] > 0), over=-sum(r["end"] for r in wrows if r["end"] < 0)),
        payouts=[dict(id=p.id, day=p.day.isoformat(), time=S.hm(p.created_at), name=names.get(p.worker_id, ""), kind=p.kind, note=p.note, amount=p.amount) for p in pays],
        customers=crows, customers_total=dict(credit=sum(s.qty * s.price - s.paid for s in sales), repaid=sum(r.amount for r in reps),
                                              end=sum(v for v in d_end.values() if v > 0)),
        suppliers=dict(total=sum(x.total for x in ps), paid=sum(x.paid for x in ps) + sum(x.amount for x in sp),
                       end=sum(v for v in S.supplier_debts(db, cid, end).values() if v > 0)),
        cash=dict(sales=f["sales"], repays=f["repays"], payouts=f["payouts"], suppliers=f["purchases"] + f["supplier_pays"],
                  expenses=f["expenses"], net=S.flows_net(f)),
    )
