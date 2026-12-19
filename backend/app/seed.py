"""Ma'lumotlar bazasini tayyorlash.

  python -m app.seed --super "+998 90 999 99 99" 0000   # faqat asosiy admin (ishlab chiqarish uchun)
  python -m app.seed --demo                              # sinov uchun namunaviy ma'lumotlar bilan
"""
import argparse
import random
from datetime import datetime, timedelta, date, time

from sqlalchemy import select

from .bootstrap import setup_company
from .config import today
from .db import Base, engine, SessionLocal
from .models import (Activity, Batch, BatchCost, BreadType, Company, Customer, Expense, Mediator, Payout, Purchase, PurchaseItem,
                     Repay, Sale, Supplier, SupplierPay, User, ADMIN, SUPER, STAGES)
from .security import hash_pin, phone_key
from . import services as S


def add_user(db, name, role, phone, pin, company_id=None, rate=0):
    u = User(company_id=company_id, name=name, role=role, phone=phone, phone_key=phone_key(phone) if phone else None,
             pin_hash=hash_pin(pin) if pin else None, rate=rate)
    db.add(u)
    db.flush()
    return u


def at(d: date, hhmm: str) -> datetime:
    h, m = map(int, hhmm.split(":"))
    return datetime.combine(d, time(h, m))


def create_super(phone: str, pin: str):
    from .migrate import run as migrate
    migrate()
    with SessionLocal() as db:
        if db.scalar(select(User).where(User.role == SUPER)):
            print("Asosiy admin allaqachon bor")
            return
        add_user(db, "Asosiy admin", SUPER, phone, pin)
        db.commit()
        print("Asosiy admin yaratildi:", phone)


def demo():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    rnd = random.Random(7)
    with SessionLocal() as db:
        add_user(db, "Asosiy admin", SUPER, "+998 90 999 99 99", "0000")
        c = Company(name="Bifoza non", city="Toshkent, Chilonzor", use_mediators=True, use_debt=True, cash_initial=2_000_000,
                    created_at=datetime.combine(today() - timedelta(days=60), time(9)))
        db.add(c)
        db.flush()
        mats = setup_company(db, c)
        add_user(db, "Shuhrat", ADMIN, "+998 90 000 00 01", "1111", c.id)
        W = [add_user(db, n, r, p, "1111", c.id, rate) for n, r, p, rate in (
            ("Botir Qodirov", "xamirchi", "+998 90 111 11 11", 40000), ("Sardor Aliyev", "zuvalachi", "+998 90 222 22 22", 30000),
            ("Jahongir Tursunov", "yopuvchi", "+998 90 333 33 33", 35000), ("Malika Usmonova", "sotuvchi", "+998 90 444 44 44", 25000))]
        types = {t.name: t for t in db.scalars(select(BreadType).where(BreadType.company_id == c.id))}
        obi, patir, kulcha = types["Obi non"], types["Patir"], types["Kulcha"]
        meds = [Mediator(company_id=c.id, name=n, place=pl, code=cd, kind=k, value=v) for n, pl, cd, k, v in (
            ("Akmal Rasulov", "Chorsu bozori, non rastasi", "AKMAL", "per", 300),
            ("Dilnoza Karimova", "Yunusobod, 4-kvartal do‘konlari", "DILNOZA", "pct", 6),
            ("“Bahor” kafesi", "Olmazor, talabalar shaharchasi", "BAHOR", "per", 400))]
        custs = [Customer(company_id=c.id, name=n, phone=p, limit=l) for n, p, l in (
            ("Sobir aka do‘koni", "+998 90 123 45 67", 500000), ("Nodira opa", "+998 93 555 12 34", 0),
            ("“Lazzat” oshxonasi", "+998 97 700 80 90", 1000000))]
        sups = [Supplier(company_id=c.id, name=n, phone=p, note=nt) for n, p, nt in (
            ("“Don mahsulotlari” MChJ", "+998 71 200 30 40", "Un"), ("Akmal aka (yog‘, tuz)", "+998 90 765 11 22", "Yog‘, tuz"),
            ("“Xamirturush savdo”", "+998 99 300 44 55", "Xamirturush, sedana"))]
        db.add_all(meds + custs + sups)
        db.flush()

        def batch(d, bt, kg, plan, crew, times, stages=4, brak=0):
            b = Batch(company_id=c.id, day=d, no=S.next_no(db, c.id, d), type_id=bt.id, kg=kg, plan=plan, crew=[w.id for w in crew],
                      times={}, created_at=at(d, times[0]))
            db.add(b)
            db.flush()
            db.refresh(b)
            for i in range(stages):
                st = STAGES[i]
                S.add_costs(db, b, st, S.default_costs(db, c, bt, kg, plan, b.crew, st))
                b.times = {**b.times, st: times[i]}
                if st == "pishirish":
                    b.brak, b.good = brak, plan - brak
            b.stage = stages
            db.flush()
            db.refresh(b)
            db.add(Activity(company_id=c.id, day=d, action="batch", at=at(d, times[0])))
            return b

        def sale(d, b, qty, hhmm, med=None, cust=None, paid=None):
            total = qty * b.type.price
            s = Sale(company_id=c.id, day=d, batch_id=b.id, qty=qty, price=b.type.price, cost=round(S.unit_cost(b) * qty),
                     mediator_id=med.id if med else None, commission=S.commission(med, qty, b.type.price),
                     customer_id=cust.id if cust else None, paid=total if paid is None else paid,
                     by_id=W[3].id, created_at=at(d, hhmm))
            db.add(s)
            db.add(Activity(company_id=c.id, day=d, action="sale", at=at(d, hhmm)))

        def afford(d, amount):
            """Kassa minusga tushmasin: chiqim shu kungacha kassada bor puldan oshmaydi."""
            db.flush()
            return max(0, min(amount, S.cash_balance(db, c, before=d + timedelta(days=1))))

        def purchase(d, sup, items, paid, hhmm="07:00"):
            tot = round(sum(q * p for _, q, p in items))
            paid = afford(d, tot if paid == "all" else paid)
            x = Purchase(company_id=c.id, day=d, supplier_id=sup.id, total=tot, paid=paid, created_at=at(d, hhmm))
            db.add(x)
            db.flush()
            for code, q, p in items:
                db.add(PurchaseItem(purchase_id=x.id, material_id=mats[code].id, qty=q, price=p))
                mats[code].price = p

        start = (today().replace(day=1) - timedelta(days=1)).replace(day=1)
        d, i = start, 0
        while d < today():
            if i % 5 == 0:
                purchase(d, sups[0], [("un", 800 if i == 0 else 400, 6500)], 0)
            if i % 7 == 0:
                purchase(d, sups[1], [("yog", 40 if i == 0 else 25, 24000)] + ([("tuz", 20, 2500)] if i % 14 == 0 else []), "all", "07:10")
            if i % 10 == 0:
                purchase(d, sups[2], [("xamirturush", 15 if i == 0 else 8, 45000)] + ([("sedana", 8, 80000)] if i % 20 == 0 else []), "all", "07:20")
            for bt, kg, plan, tm in ((obi, 50, 150, ["04:00", "05:10", "05:40", "06:30"]), (patir, 30, 72, ["06:00", "07:20", "07:50", "08:40"])):
                crew = [W[0], W[2], W[3]] if rnd.random() < .15 else W
                b = batch(d, bt, kg, plan, crew, tm, brak=rnd.randint(0, 3))
                rest = S.batch_qty(b)
                a = round(rest * (.4 + rnd.random() * .2)); sale(d, b, a, "07:30"); rest -= a
                if rnd.random() < .45 and rest > 20:
                    k = 8 + rnd.randint(0, 9); sale(d, b, k, "09:00", cust=rnd.choice(custs), paid=0); rest -= k
                m1 = round(rest * .6); sale(d, b, m1, "08:30", med=rnd.choice(meds)); rest -= m1
                if rest > 0:
                    sale(d, b, rest, "10:00", med=rnd.choice(meds))
            db.flush()
            debts = S.customer_debts(db, c.id)
            for cu in custs:
                if d.day % 6 == cu.id % 6:
                    a = int(debts.get(cu.id, 0) * .8 // 10000 * 10000)
                    if a > 0:
                        db.add(Repay(company_id=c.id, day=d, customer_id=cu.id, amount=a, created_at=at(d, "17:00")))
            if i % 10 == 5:
                a = afford(d, int(S.supplier_debts(db, c.id).get(sups[0].id, 0) * .8)) // 100000 * 100000
                if a > 0:
                    db.add(SupplierPay(company_id=c.id, day=d, supplier_id=sups[0].id, amount=a, created_at=at(d, "17:30")))
            if d.day == 15 or (d + timedelta(days=1)).day == 1:  # avans va oylik: ishlab topilganning taxminan 85%
                for w in W:
                    a = afford(d, w.rate * (20 if d.day == 15 else 32))
                    if a > 0:
                        db.add(Payout(company_id=c.id, day=d, worker_id=w.id, amount=a,
                                      kind="Avans" if d.day == 15 else "Oylik", created_at=at(d, "18:00")))
            db.flush()
            bal = S.cash_balance(db, c, before=d + timedelta(days=1))
            if bal > 1_000_000:  # kun oxirida pul egasiga topshiriladi
                db.add(Expense(company_id=c.id, day=d, amount=(bal - 800_000) // 100000 * 100000, category="Egasiga topshirildi", created_at=at(d, "20:00")))
            d += timedelta(days=1)
            i += 1

        # bugun
        t = today()
        purchase(t, sups[0], [("un", 500, 6600)], 500000, "08:00")
        b1 = batch(t, obi, 40, 120, W, ["03:20", "04:30", "04:55", "05:40"], brak=2)
        sale(t, b1, 60, "06:10"); sale(t, b1, 58, "06:40", med=meds[0])
        b2 = batch(t, obi, 50, 150, W, ["05:10", "06:20", "06:45", "07:30"], brak=4)
        sale(t, b2, 40, "08:05"); sale(t, b2, 50, "08:30", med=meds[0]); sale(t, b2, 30, "09:10", med=meds[1])
        sale(t, b2, 10, "09:40", cust=custs[0], paid=0)
        b3 = batch(t, patir, 30, 72, [W[0], W[2], W[3]], ["06:00", "07:20", "07:50", "08:40"], brak=2)
        sale(t, b3, 30, "09:30", med=meds[2]); sale(t, b3, 25, "10:15"); sale(t, b3, 5, "11:00", cust=custs[2], paid=20000)
        batch(t, kulcha, 20, 100, W, ["09:40", "10:50", "11:20"], stages=3)
        batch(t, obi, 50, 150, W, ["12:30"], stages=1)
        if (a := afford(t, 150000)) > 0:
            db.add(Payout(company_id=c.id, day=t, worker_id=W[2].id, amount=a, kind="Avans", note="Shaxsiy ehtiyoj", created_at=at(t, "09:15")))

        # asosiy admin ko'rishi uchun boshqa korxonalar (faollik turlicha)
        for name, city, adm, ph, last, base in (
                ("Samarqand noni", "Samarqand", "Dilshod Rahimov", "+998 91 200 00 02", 0, 24),
                ("Tandir uyi", "Toshkent, Yunusobod", "Aziz Karimov", "+998 93 300 00 03", 1, 15),
                ("Oltin patir", "Namangan", "Rustam Yo‘ldoshev", "+998 94 400 00 04", 4, 9),
                ("Buxoro non markazi", "Buxoro", "Farrux Sobirov", "+998 95 500 00 05", 19, 12),
                ("Mahalla nonvoyxonasi", "Andijon", "Ulug‘bek Nazarov", "+998 97 600 00 06", None, 0)):
            k = Company(name=name, city=city, created_at=datetime.combine(today() - timedelta(days=50 if last is not None else 3), time(10)))
            db.add(k)
            db.flush()
            setup_company(db, k)
            add_user(db, adm, ADMIN, ph, "1111", k.id)
            if last is not None:
                for back in range(last, 40):
                    dd = today() - timedelta(days=back)
                    for _ in range(max(1, round(base * (.6 + rnd.random() * .8)))):
                        db.add(Activity(company_id=k.id, day=dd, action="sale", at=at(dd, "09:00")))
        db.commit()
    print("Namunaviy ma'lumotlar tayyor.")
    print("  Asosiy admin: +998 90 999 99 99 / 0000")
    print("  Bifoza non admini: +998 90 000 00 01 / 1111")
    print("  Xodimlar: +998 90 111 11 11 (xamirchi), 222.. (zuvalachi), 333.. (yopuvchi), 444.. (sotuvchi) / 1111")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--demo", action="store_true")
    ap.add_argument("--super", nargs=2, metavar=("PHONE", "PIN"))
    a = ap.parse_args()
    if a.demo:
        demo()
    elif a.super:
        create_super(*a.super)
    else:
        ap.print_help()
