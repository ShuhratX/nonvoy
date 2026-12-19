"""Biznes hisob-kitoblari: xamir xarajatlari, tannarx, kassa, qarzlar, ombor."""
from collections import defaultdict
from datetime import date, datetime, timedelta

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .config import now, today
from .models import (
    Activity, Batch, BatchCost, BreadType, Company, Customer, Expense, Material, Mediator, Payout,
    Purchase, PurchaseItem, Repay, Sale, Supplier, SupplierPay, User, STAGES,
)


# ---------- umumiy ----------
def log(db: Session, cid: int, uid: int | None, action: str):
    db.add(Activity(company_id=cid, user_id=uid, day=today(), action=action))


def get_owned(db: Session, model, oid: int, cid: int):
    obj = db.get(model, oid)
    if not obj or getattr(obj, "company_id", None) != cid:
        raise HTTPException(404, "Topilmadi")
    return obj


def month_range(m: str) -> tuple[date, date]:
    y, mo = map(int, m.split("-"))
    start = date(y, mo, 1)
    end = date(y + (mo == 12), mo % 12 + 1, 1)
    return start, end


def hm(dt: datetime) -> str:
    return dt.strftime("%H:%M")


# ---------- xamir ----------
def next_no(db: Session, cid: int, day: date) -> int:
    return (db.scalar(select(func.max(Batch.no)).where(Batch.company_id == cid, Batch.day == day)) or 0) + 1


def flour(db: Session, cid: int) -> Material:
    m = db.scalar(select(Material).where(Material.company_id == cid, Material.code == "un"))
    if not m:
        m = Material(company_id=cid, code="un", name="Un", unit="kg", price=0, is_flour=True)
        db.add(m)
        db.flush()
    return m


def materials_map(db: Session, cid: int) -> dict[int, Material]:
    return {m.id: m for m in db.scalars(select(Material).where(Material.company_id == cid))}


def flour_mix(db: Session, cid: int, bt: BreadType, kg: float) -> list[dict]:
    """Non turining odatiy un aralashmasi bo'yicha `kg` unni turlarga taqsimlaydi."""
    mats = materials_map(db, cid)
    mix = [(r.material_id, r.qty) for r in bt.recipe
           if r.per == "un" and r.qty > 0 and r.material_id in mats and mats[r.material_id].is_flour]
    tot = sum(q for _, q in mix)
    if not tot:
        return [dict(material_id=flour(db, cid).id, qty=kg)]
    out = [dict(material_id=mid, qty=round(kg * q / tot, 3)) for mid, q in mix]
    out[-1]["qty"] = round(kg - sum(x["qty"] for x in out[:-1]), 3)  # yaxlitlashdan keyin ham jami aynan kg
    return out


SUB = {"kg": ("g", 1000), "l": ("ml", 1000), "dona": ("dona", 1)}


def qty_label(q: float, unit: str) -> str:
    u, k = SUB.get(unit, (unit, 1))
    v = round(q * k, 3)
    return f"{v:g}".replace(".", ",") + " " + u


def default_costs(db: Session, company: Company, bt: BreadType, kg: float, plan: int, crew: list[int],
                  stage: str, ingredients: list[dict] | None = None, flours: list[dict] | None = None) -> list[dict]:
    """Bosqich uchun xarajatlar ro'yxati (admin o'zgartirishi mumkin).
    flours — xamirdagi un turlari [{material_id, qty}]; berilmasa non turining odatiy aralashmasi olinadi."""
    if stage == "qorish":
        fl = flours if flours is not None else flour_mix(db, company.id, bt, kg)
        mats = materials_map(db, company.id)
        items = []
        for x in fl:
            m = mats.get(x["material_id"])
            if m and x["qty"] > 0:
                items.append(dict(label=f"{m.name} — {round(x['qty'], 3):g} kg", amount=round(x["qty"] * m.price),
                                  material_id=m.id, qty=x["qty"]))
        ing = ingredients if ingredients is not None else [
            {"material_id": r.material_id, "qty": r.qty * kg} for r in bt.recipe if r.per == "kg"]
        for x in ing:
            m = mats.get(x["material_id"])
            if m and not m.is_flour and x["qty"] > 0:  # un yuqorida alohida hisoblangan
                items.append(dict(label=f"{m.name} — {qty_label(x['qty'], m.unit)}", amount=round(x["qty"] * m.price),
                                  material_id=m.id, qty=x["qty"]))
        items += crew_costs(db, company.id, crew)
        return items
    mats = materials_map(db, company.id)
    if stage == "oshirish":
        return [dict(label="Issiqlik va elektr", amount=round(kg * company.heat_per_kg))]
    if stage == "zuvala":
        out = []
        for r in bt.recipe:
            m = mats.get(r.material_id)
            if r.per == "dona" and m and r.qty > 0:
                q = r.qty * plan
                out.append(dict(label=f"{m.name} — {qty_label(q, m.unit)}", amount=round(q * m.price), material_id=m.id, qty=q))
        return out
    if stage == "pishirish":
        return [dict(label="Gaz, o‘tin", amount=round(plan * company.gas_per_piece))]
    return []


ROLE_LABELS = {"xamirchi": "xamirchi", "zuvalachi": "zuvalachi", "yopuvchi": "yopuvchi", "sotuvchi": "sotuvchi"}


def crew_pairs(db: Session, cid: int, crew: list) -> list[tuple[User, str]]:
    """Xamirdagi ishchilar: [(xodim, rol)]. Element — {worker_id, role}, [id, rol] yoki eski usulda faqat id (asosiy rol)."""
    out, seen = [], set()
    for x in crew or []:
        if isinstance(x, dict):
            wid, role = x.get("worker_id"), x.get("role")
        elif isinstance(x, (list, tuple)):
            wid, role = x[0], x[1]
        else:
            wid, role = x, None
        w = db.get(User, wid)
        if not w or w.company_id != cid:
            continue
        role = role or w.role
        if role not in w.role_list:
            raise HTTPException(400, f"{w.name} — bu rol unga berilmagan")
        if (w.id, role) not in seen:
            seen.add((w.id, role))
            out.append((w, role))
    return out


def crew_costs(db: Session, cid: int, crew: list) -> list[dict]:
    out = []
    for w, role in crew_pairs(db, cid, crew):
        lbl = f"Ish haqi — {w.name}" + (f" ({ROLE_LABELS.get(role, role)})" if len(w.role_list) > 1 else "")
        out.append(dict(label=lbl, amount=w.rate_of(role), worker_id=w.id, role=role))
    return out


def crew_json(db: Session, cid: int, crew: list) -> list[list]:
    return [[w.id, role] for w, role in crew_pairs(db, cid, crew)]


def add_costs(db: Session, b: Batch, stage: str, items: list[dict]):
    for it in items:
        db.add(BatchCost(batch_id=b.id, stage=stage, label=it["label"][:120], amount=int(round(it.get("amount") or 0)),
                         worker_id=it.get("worker_id"), material_id=it.get("material_id"), qty=it.get("qty"), role=it.get("role")))


def complete_stage(db: Session, b: Batch, stage: str, items: list[dict], brak: int | None = None):
    if b.stage >= 4 or STAGES[b.stage] != stage:
        raise HTTPException(400, "Bu bosqich hozir bajarilmaydi")
    if stage == "pishirish":
        br = max(0, min(int(brak or 0), b.plan))
        b.brak, b.good = br, b.plan - br
    add_costs(db, b, stage, items)
    b.times = {**(b.times or {}), stage: hm(now())}
    b.stage += 1


def batch_total(b: Batch) -> int:
    return sum(c.amount for c in b.costs)


def batch_qty(b: Batch) -> int:
    return b.good if b.good is not None else b.plan


def unit_cost(b: Batch) -> float:
    q = batch_qty(b)
    return batch_total(b) / q if q else 0


def sold_map(db: Session, ids: list[int]) -> dict[int, int]:
    if not ids:
        return {}
    rows = db.execute(select(Sale.batch_id, func.sum(Sale.qty)).where(Sale.batch_id.in_(ids)).group_by(Sale.batch_id))
    return {i: int(s or 0) for i, s in rows}


def left_of(b: Batch, sold: int) -> int:
    return batch_qty(b) - sold if b.stage >= 4 else 0


def price_of(b: Batch) -> int:
    return b.price if b.price is not None else b.type.price


def estimate_total(db: Session, company: Company, b: Batch) -> int:
    """Hali bajarilmagan bosqichlar bilan taxminiy jami xarajat."""
    t = batch_total(b)
    for st in STAGES[b.stage:]:
        t += sum(x["amount"] for x in default_costs(db, company, b.type, b.kg, b.plan, [], st))
    return t


def set_crew(db: Session, b: Batch, crew: list):
    if b.part:
        raise HTTPException(400, "Bo‘lingan xamirda ishchilarni o‘zgartirib bo‘lmaydi")
    items = crew_costs(db, b.company_id, crew)  # avval tekshiradi, keyin o'chiradi
    for c in list(b.costs):
        if c.worker_id:
            b.costs.remove(c)
            db.delete(c)
    db.flush()
    b.crew = crew_json(db, b.company_id, crew)
    add_costs(db, b, "qorish", items)


def split_batch(db: Session, b: Batch, share: float, type_id: int, plan_keep: int, plan_new: int) -> Batch:
    if not (1 <= b.stage < 3):
        raise HTTPException(400, "Xamirni faqat qorilgandan keyin, zuvala tugaguncha bo‘lish mumkin")
    if not (0.05 <= share <= 0.95):
        raise HTTPException(400, "Ulush 5% dan 95% gacha bo‘lishi kerak")
    bt = get_owned(db, BreadType, type_id, b.company_id)
    siblings = db.scalars(select(Batch).where(Batch.company_id == b.company_id, Batch.day == b.day, Batch.no == b.no)).all()
    nb = Batch(company_id=b.company_id, day=b.day, no=b.no, part=chr(65 + len(siblings)), type_id=bt.id,
               kg=round(b.kg * share, 2), plan=plan_new, stage=b.stage, crew=b.crew, times=dict(b.times or {}),
               created_by=b.created_by)
    db.add(nb)
    db.flush()
    for c in b.costs:
        a = round(c.amount * share)
        q = c.qty * share if c.qty is not None else None
        db.add(BatchCost(batch_id=nb.id, stage=c.stage, label=c.label, amount=a, worker_id=c.worker_id,
                         material_id=c.material_id, qty=q, role=c.role))
        c.amount -= a
        if q is not None:
            c.qty -= q
    if not b.part:
        b.part = "A"
    b.kg = round(b.kg - nb.kg, 2)
    b.plan = plan_keep
    return nb


# ---------- sotuv ----------
def commission(med: Mediator | None, qty: int, price: int) -> int:
    if not med:
        return 0
    return round(med.value * qty) if med.kind == "per" else round(qty * price * med.value / 100)


# ---------- kassa ----------
def cash_flows(db: Session, cid: int, start: date | None = None, end: date | None = None) -> dict:
    """[start, end) oralig'idagi kassa harakatlari yig'indisi."""
    def s(col, model):
        q = select(func.coalesce(func.sum(col), 0)).where(model.company_id == cid)
        if start:
            q = q.where(model.day >= start)
        if end:
            q = q.where(model.day < end)
        return int(db.scalar(q) or 0)
    return dict(
        sales=s(Sale.paid, Sale), repays=s(Repay.amount, Repay), payouts=s(Payout.amount, Payout),
        purchases=s(Purchase.paid, Purchase), supplier_pays=s(SupplierPay.amount, SupplierPay), expenses=s(Expense.amount, Expense),
    )


def flows_net(f: dict) -> int:
    return f["sales"] + f["repays"] - f["payouts"] - f["purchases"] - f["supplier_pays"] - f["expenses"]


def cash_balance(db: Session, company: Company, before: date | None = None) -> int:
    return company.cash_initial + flows_net(cash_flows(db, company.id, end=before))


def require_cash(db: Session, company: Company, amount: int):
    bal = cash_balance(db, company)
    if amount > bal:
        raise HTTPException(400, f"Kassada yetarli pul yo‘q (kassada {bal:,} so‘m)".replace(",", " "))


# ---------- ish haqi ----------
def earned(db: Session, wid: int, start: date | None = None, end: date | None = None) -> int:
    q = select(func.coalesce(func.sum(BatchCost.amount), 0)).join(Batch, Batch.id == BatchCost.batch_id).where(BatchCost.worker_id == wid)
    if start:
        q = q.where(Batch.day >= start)
    if end:
        q = q.where(Batch.day < end)
    return int(db.scalar(q) or 0)


def paid_to(db: Session, wid: int, start: date | None = None, end: date | None = None) -> int:
    q = select(func.coalesce(func.sum(Payout.amount), 0)).where(Payout.worker_id == wid)
    if start:
        q = q.where(Payout.day >= start)
    if end:
        q = q.where(Payout.day < end)
    return int(db.scalar(q) or 0)


def dough_count(db: Session, wid: int, start: date | None = None, end: date | None = None) -> int:
    """Qatnashgan xamirlar soni (bo'lingan xamir bitta hisoblanadi)."""
    q = select(Batch.day, Batch.no).join(BatchCost, BatchCost.batch_id == Batch.id).where(BatchCost.worker_id == wid)
    if start:
        q = q.where(Batch.day >= start)
    if end:
        q = q.where(Batch.day < end)
    return len(set(db.execute(q.distinct()).all()))


def worker_balance(db: Session, wid: int) -> int:
    return earned(db, wid) - paid_to(db, wid)


# ---------- mijoz va ta'minotchi qarzlari ----------
def customer_debts(db: Session, cid: int, end: date | None = None) -> dict[int, int]:
    d: dict[int, int] = defaultdict(int)
    q = select(Sale.customer_id, func.sum(Sale.qty * Sale.price - Sale.paid)).where(Sale.company_id == cid, Sale.customer_id.is_not(None))
    r = select(Repay.customer_id, func.sum(Repay.amount)).where(Repay.company_id == cid)
    if end:
        q, r = q.where(Sale.day < end), r.where(Repay.day < end)
    for k, v in db.execute(q.group_by(Sale.customer_id)):
        d[k] += int(v or 0)
    for k, v in db.execute(r.group_by(Repay.customer_id)):
        d[k] -= int(v or 0)
    return d


def supplier_debts(db: Session, cid: int, end: date | None = None) -> dict[int, int]:
    d: dict[int, int] = defaultdict(int)
    q = select(Purchase.supplier_id, func.sum(Purchase.total - Purchase.paid)).where(Purchase.company_id == cid)
    r = select(SupplierPay.supplier_id, func.sum(SupplierPay.amount)).where(SupplierPay.company_id == cid)
    if end:
        q, r = q.where(Purchase.day < end), r.where(SupplierPay.day < end)
    for k, v in db.execute(q.group_by(Purchase.supplier_id)):
        d[k] += int(v or 0)
    for k, v in db.execute(r.group_by(SupplierPay.supplier_id)):
        d[k] -= int(v or 0)
    return d


# ---------- xomashyo ombori ----------
def material_stock(db: Session, cid: int) -> list[dict]:
    mats = db.scalars(select(Material).where(Material.company_id == cid).order_by(Material.id)).all()
    bought = dict(db.execute(select(PurchaseItem.material_id, func.sum(PurchaseItem.qty)).join(Purchase)
                             .where(Purchase.company_id == cid).group_by(PurchaseItem.material_id)).all())
    used = dict(db.execute(select(BatchCost.material_id, func.sum(BatchCost.qty)).join(Batch)
                           .where(Batch.company_id == cid, BatchCost.material_id.is_not(None)).group_by(BatchCost.material_id)).all())
    wk = today() - timedelta(days=7)
    used7 = dict(db.execute(select(BatchCost.material_id, func.sum(BatchCost.qty)).join(Batch)
                            .where(Batch.company_id == cid, BatchCost.material_id.is_not(None), Batch.day >= wk, Batch.day < today())
                            .group_by(BatchCost.material_id)).all())
    out = []
    for m in mats:
        st = float(bought.get(m.id) or 0) - float(used.get(m.id) or 0)
        avg = float(used7.get(m.id) or 0) / 7
        out.append(dict(id=m.id, code=m.code, name=m.name, unit=m.unit, price=m.price, stock=round(st, 3),
                        per_day=round(avg, 3), days=(st / avg if avg else None)))
    return out


# ---------- korxona faolligi ----------
def activity_info(db: Session, cid: int) -> dict:
    start = today() - timedelta(days=13)
    rows = dict(db.execute(select(Activity.day, func.count()).where(Activity.company_id == cid, Activity.day >= start)
                           .group_by(Activity.day)).all())
    series = [int(rows.get(start + timedelta(days=i), 0)) for i in range(14)]
    last = db.scalar(select(func.max(Activity.day)).where(Activity.company_id == cid))
    staff = db.scalar(select(func.count()).select_from(User).where(User.company_id == cid, User.role != "admin", User.active)) or 0
    return dict(series=series, last=last.isoformat() if last else None, staff=int(staff))


def company_status(c: Company, info: dict) -> str:
    if c.blocked:
        return "blok"
    if not info["last"]:
        return "new"
    n = (today() - date.fromisoformat(info["last"])).days
    return "faol" if n <= 1 else "sust" if n <= 7 else "off"
