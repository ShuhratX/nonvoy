from sqlalchemy.orm import Session

from .models import Batch, Material, User, Sale, Company, STAGES
from . import services as S

ROLE_NAMES = {"xamirchi": "Xamirchi", "zuvalachi": "Zuvalachi", "yopuvchi": "Yopuvchi", "sotuvchi": "Sotuvchi",
              "admin": "Admin", "super": "Asosiy admin"}


def role_name(u: User) -> str:
    return ", ".join(ROLE_NAMES.get(r, r) for r in u.role_list)


def user_out(u: User, with_login: bool = False) -> dict:
    d = dict(id=u.id, name=u.name, role=u.role, roles=u.role_list, role_name=role_name(u), rate=u.rate,
             rates={r: u.rate_of(r) for r in u.role_list}, active=u.active)
    if with_login:
        d.update(phone=u.phone, has_pin=bool(u.pin_hash))
    return d


def company_out(c: Company) -> dict:
    return dict(id=c.id, name=c.name, city=c.city, use_mediators=c.use_mediators, use_debt=c.use_debt,
                cash_initial=c.cash_initial, heat_per_kg=c.heat_per_kg, gas_per_piece=c.gas_per_piece)


def _flours(db: Session, b: Batch) -> list[dict]:
    """Xamirdagi un turlari: [{name, kg}]."""
    out: dict[int, dict] = {}
    for c in b.costs:
        if c.stage == "qorish" and c.material_id and c.qty:
            m = db.get(Material, c.material_id)
            if m and m.is_flour:
                x = out.setdefault(m.id, dict(name=m.name, kg=0.0))
                x["kg"] = round(x["kg"] + c.qty, 3)
    return list(out.values())


def batch_out(db: Session, b: Batch, sold: int, admin: bool, company: Company | None = None) -> dict:
    users = {}
    crew = []
    for c in b.costs:
        if c.worker_id:
            u = users.get(c.worker_id) or db.get(User, c.worker_id)
            users[c.worker_id] = u
            role = c.role or u.role
            crew.append(dict(id=u.id, name=u.name, role=role, role_name=ROLE_NAMES.get(role, role), **({"amount": c.amount} if admin else {})))
    d = dict(id=b.id, no=b.no, part=b.part, label=f"{b.no}{b.part}", day=b.day.isoformat(), type_id=b.type_id,
             type_name=b.type.name, kg=b.kg, plan=b.plan, good=b.good, brak=b.brak, qty=S.batch_qty(b), stage=b.stage,
             next_stage=STAGES[b.stage] if b.stage < 4 else None, times=b.times or {}, price=S.price_of(b),
             own_price=b.price is not None, sold=sold, left=S.left_of(b, sold), crew=crew, flours=_flours(db, b))
    if admin:
        groups = []
        for st in STAGES:
            items = [dict(label=c.label, amount=c.amount) for c in b.costs if c.stage == st]
            if items:
                groups.append(dict(stage=st, items=items, total=sum(i["amount"] for i in items)))
        d.update(costs=groups, total=S.batch_total(b), unit=round(S.unit_cost(b)))
        if company and b.stage < 4:
            d["est_total"] = S.estimate_total(db, company, b)
    return d


def sale_out(s: Sale, b: Batch | None, names: dict, admin: bool) -> dict:
    d = dict(id=s.id, day=s.day.isoformat(), time=S.hm(s.created_at), batch_id=s.batch_id,
             batch_label=f"{b.no}{b.part}" if b else "", type_name=b.type.name if b else "", qty=s.qty, price=s.price,
             total=s.qty * s.price, paid=s.paid, debt=s.qty * s.price - s.paid, mediator_id=s.mediator_id,
             mediator=names.get(("m", s.mediator_id)), customer_id=s.customer_id, customer=names.get(("c", s.customer_id)),
             by=names.get(("u", s.by_id)))
    if admin:
        d.update(cost=s.cost, commission=s.commission, profit=s.qty * s.price - s.cost - s.commission)
    return d
