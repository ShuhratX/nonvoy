import os
import tempfile

_tmp = tempfile.mkdtemp()
os.environ["NONVOY_DB"] = f"sqlite:///{_tmp}/test.db"
os.environ["NONVOY_FRONTEND"] = os.path.join(_tmp, "nofront")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from app.seed import create_super  # noqa: E402

c = TestClient(app)


def login(phone, pin):
    r = c.post("/api/auth/login", json={"phone": phone, "pin": pin})
    assert r.status_code == 200, r.text
    return {"Authorization": "Bearer " + r.json()["token"]}


@pytest.fixture(scope="module")
def env():
    create_super("+998 90 999 99 99", "0000")
    su = login("+998 90 999 99 99", "0000")
    r = c.post("/api/super/companies", headers=su, json=dict(name="Test non", city="Toshkent", admin_name="Ali", admin_phone="+998 99 100 00 01", admin_pin="1234"))
    assert r.status_code == 200, r.text
    cid = r.json()["id"]
    ad = login("+998 99 100 00 01", "1234")
    c.patch("/api/settings", headers=ad, json=dict(cash_initial=1_000_000, use_mediators=True, use_debt=True))
    ids = {}
    for name, role, ph, rate in (("Xamirchi", "xamirchi", "+998 99 100 00 11", 40000), ("Zuvalachi", "zuvalachi", "+998 99 100 00 12", 30000),
                                 ("Yopuvchi", "yopuvchi", "+998 99 100 00 13", 35000), ("Sotuvchi", "sotuvchi", "+998 99 100 00 14", 25000)):
        r = c.post("/api/workers", headers=ad, json=dict(name=name, role=role, rate=rate, phone=ph, pin="1111"))
        assert r.status_code == 200, r.text
        ids[role] = r.json()["id"]
    hs = {role: login(ph, "1111") for role, ph in (("xamirchi", "+998 99 100 00 11"), ("zuvalachi", "+998 99 100 00 12"),
                                                    ("yopuvchi", "+998 99 100 00 13"), ("sotuvchi", "+998 99 100 00 14"))}
    types = {t["name"]: t for t in c.get("/api/types", headers=ad).json()}
    return dict(su=su, ad=ad, cid=cid, ids=ids, h=hs, types=types)


def test_login_errors_and_lockout(env):
    for _ in range(5):
        assert c.post("/api/auth/login", json={"phone": "+998 99 100 00 13", "pin": "0000"}).status_code == 401
    assert c.post("/api/auth/login", json={"phone": "+998 99 100 00 13", "pin": "1111"}).status_code == 429


def test_production_flow_roles_and_split(env):
    h, ad, ids, obi, patir = env["h"], env["ad"], env["ids"], env["types"]["Obi non"], env["types"]["Patir"]
    crew = [ids["xamirchi"], ids["zuvalachi"], ids["yopuvchi"]]
    # sotuvchi xamir qora olmaydi
    assert c.post("/api/batches", headers=h["sotuvchi"], json=dict(type_id=obi["id"], kg=50, plan=150, crew=crew)).status_code == 403
    r = c.post("/api/batches", headers=h["xamirchi"], json=dict(type_id=obi["id"], kg=50, plan=150, crew=crew))
    assert r.status_code == 200, r.text
    b = r.json()
    assert b["label"] == "1" and b["stage"] == 1 and "costs" not in b  # xodim xarajatni ko'rmaydi
    bid = b["id"]
    # zuvalachi oshirishni bajara olmaydi
    assert c.post(f"/api/batches/{bid}/advance", headers=h["zuvalachi"], json={}).status_code == 403
    assert c.post(f"/api/batches/{bid}/advance", headers=h["xamirchi"], json={}).status_code == 200
    before = c.get(f"/api/batches/{bid}", headers=ad).json()["total"]
    r = c.post(f"/api/batches/{bid}/split", headers=h["zuvalachi"], json=dict(share=0.4, type_id=patir["id"], plan_keep=90, plan_new=48))
    assert r.status_code == 200, r.text
    a, n = r.json()
    assert (a["label"], n["label"]) == ("1A", "1B")
    A = c.get(f"/api/batches/{a['id']}", headers=ad).json()
    N = c.get(f"/api/batches/{n['id']}", headers=ad).json()
    assert A["total"] + N["total"] == before
    assert abs(A["kg"] - 30) < 0.01 and abs(N["kg"] - 20) < 0.01
    # ishchi haqi bo'lingandan keyin ham to'liq qoladi, xamir bitta sanaladi
    led = c.get(f"/api/workers/{ids['xamirchi']}", headers=ad).json()
    assert led["today"]["earned"] == 40000 and led["today"]["count"] == 1
    for x in (a["id"], n["id"]):
        assert c.post(f"/api/batches/{x}/advance", headers=h["zuvalachi"], json={}).status_code == 200
        assert c.post(f"/api/batches/{x}/advance", headers=h["yopuvchi"], json={"brak": 2}).status_code == 200
    A = c.get(f"/api/batches/{a['id']}", headers=ad).json()
    assert A["stage"] == 4 and A["qty"] == 88 and A["left"] == 88
    env["ready"] = A


def test_sales_credit_and_cash(env):
    h, ad, A = env["h"], env["ad"], env["ready"]
    cash0 = c.get("/api/cash", headers=ad).json()["balance"]
    assert c.post("/api/sales", headers=h["sotuvchi"], json=dict(batch_id=A["id"], qty=1000, price=5000)).status_code == 400
    r = c.post("/api/sales", headers=h["sotuvchi"], json=dict(batch_id=A["id"], qty=20, price=5000))
    assert r.status_code == 200 and "profit" not in r.json()
    r = c.post("/api/sales", headers=h["sotuvchi"], json=dict(batch_id=A["id"], qty=10, price=5000, new_customer={"name": "Anvar aka do‘koni"}, paid=20000))
    assert r.status_code == 200, r.text
    cust = r.json()["customer_id"]
    cs = c.get("/api/customers", headers=h["sotuvchi"]).json()
    assert cs["total"] == 30000
    assert c.post(f"/api/customers/{cust}/repay", headers=h["sotuvchi"], json={"amount": 50000}).status_code == 400
    assert c.post(f"/api/customers/{cust}/repay", headers=h["sotuvchi"], json={"amount": 10000}).status_code == 200
    cash1 = c.get("/api/cash", headers=ad).json()["balance"]
    assert cash1 - cash0 == 100000 + 20000 + 10000
    mine = c.get("/api/sales", headers=h["sotuvchi"]).json()
    assert mine["collected"] == 130000 and "cost" not in mine["items"][0]
    assert c.get("/api/cash", headers=h["sotuvchi"]).status_code == 403
    assert c.get(f"/api/batches/{A['id']}", headers=ad).json()["left"] == 58


def test_supply_payouts_report(env):
    ad, ids = env["ad"], env["ids"]
    mats = {m["code"] or m["name"]: m for m in c.get("/api/materials", headers=ad).json()}
    cash = c.get("/api/cash", headers=ad).json()["balance"]
    big = dict(new_supplier={"name": "Don MChJ"}, items=[{"material_id": mats["un"]["id"], "qty": 1000, "price": 7000}], paid=cash + 1)
    assert c.post("/api/purchases", headers=ad, json=big).status_code == 400
    r = c.post("/api/purchases", headers=ad, json=dict(big, paid=1_000_000))
    assert r.status_code == 200, r.text
    sid = r.json()["supplier_id"]
    sup = c.get("/api/supply", headers=ad).json()
    un = next(m for m in sup["materials"] if m["code"] == "un")
    assert un["price"] == 7000 and un["stock"] == 1000 - 50
    assert sup["debt"] == 6_000_000
    assert c.post(f"/api/suppliers/{sid}/pay", headers=ad, json={"amount": 100000}).status_code == 200
    assert c.post("/api/payouts", headers=ad, json=dict(worker_id=ids["xamirchi"], amount=10**9)).status_code == 400
    assert c.post("/api/payouts", headers=ad, json=dict(worker_id=ids["xamirchi"], amount=15000, kind="Avans")).status_code == 200
    led = c.get("/api/me/ledger", headers=env["h"]["xamirchi"]).json()
    assert led["balance"] == 40000 - 15000
    assert c.post("/api/expenses", headers=ad, json=dict(amount=5000, category="Boshqa")).status_code == 200
    rep = c.get("/api/reports/month", headers=ad).json()
    cashnow = c.get("/api/cash", headers=ad).json()["balance"]
    assert 1_000_000 + rep["cash"]["net"] == cashnow
    assert rep["suppliers"]["end"] == 5_900_000
    w = next(x for x in rep["workers"] if x["id"] == ids["xamirchi"])
    assert (w["earned"], w["paid"], w["end"]) == (40000, 15000, 25000)


def test_tenant_isolation_and_block(env):
    su = env["su"]
    r = c.post("/api/super/companies", headers=su, json=dict(name="Boshqa", admin_name="B", admin_phone="+998 99 200 00 01", admin_pin="5555"))
    other = login("+998 99 200 00 01", "5555")
    assert c.get(f"/api/batches/{env['ready']['id']}", headers=other).status_code == 404
    assert c.get("/api/super/companies", headers=env["ad"]).status_code == 403
    rows = c.get("/api/super/companies", headers=su).json()
    st = {x["name"]: x["status"] for x in rows}
    assert st["Test non"] == "faol" and st["Boshqa"] == "new"
    c.patch(f"/api/super/companies/{r.json()['id']}", headers=su, json={"blocked": True})
    assert c.get("/api/dashboard", headers=other).status_code == 403
    assert c.post("/api/auth/login", json={"phone": "+998 99 200 00 01", "pin": "5555"}).status_code == 403


def test_profile_and_admin_pin_reset(env):
    su = env["su"]
    c.post("/api/super/companies", headers=su, json=dict(name="Profil non", admin_name="Vali", admin_phone="+998 99 300 00 01", admin_pin="1234"))
    cid2 = [k for k in c.get("/api/super/companies", headers=su).json() if k["name"] == "Profil non"][0]["id"]
    ad = login("+998 99 300 00 01", "1234")
    me = c.get("/api/auth/me", headers=ad).json()["user"]
    assert me["phone"] == "+998 99 300 00 01"
    # joriy PIN noto'g'ri — rad etiladi
    assert c.patch("/api/auth/me", headers=ad, json=dict(current_pin="0000", name="X")).status_code == 400
    # boshqa foydalanuvchining telefoni band
    assert c.patch("/api/auth/me", headers=ad, json=dict(current_pin="1234", phone="+998 99 100 00 11")).status_code == 400
    assert c.patch("/api/auth/me", headers=ad, json=dict(current_pin="1234", new_pin="12")).status_code == 400
    r = c.patch("/api/auth/me", headers=ad, json=dict(current_pin="1234", name="Vali Karimov", phone="+998 99 300 00 02", new_pin="5678"))
    assert r.status_code == 200, r.text
    assert r.json()["user"]["name"] == "Vali Karimov"
    assert c.post("/api/auth/login", json={"phone": "+998 99 300 00 01", "pin": "1234"}).status_code == 401
    ad = login("+998 99 300 00 02", "5678")
    # korxona nomi sozlamalarda o'zgaradi
    assert c.patch("/api/settings", headers=ad, json=dict(name="Profil non 2")).json()["name"] == "Profil non 2"
    # xodim o'z profilini o'zgartira olmaydi
    assert c.patch("/api/auth/me", headers=env["h"]["xamirchi"], json=dict(current_pin="1111", name="X")).status_code == 403

    # admin PIN ni unutdi: 5 marta xato -> bloklangan, asosiy admin tiklaydi
    for _ in range(5):
        c.post("/api/auth/login", json={"phone": "+998 99 300 00 02", "pin": "0000"})
    assert c.post("/api/auth/login", json={"phone": "+998 99 300 00 02", "pin": "5678"}).status_code == 429
    assert c.patch(f"/api/super/companies/{cid2}/admin", headers=ad, json=dict(pin="4321")).status_code == 403
    r = c.patch(f"/api/super/companies/{cid2}/admin", headers=su, json=dict(pin="4321", name="Vali K."))
    assert r.status_code == 200 and r.json()["admin"]["name"] == "Vali K."
    login("+998 99 300 00 02", "4321")
    assert c.patch("/api/super/companies/99999/admin", headers=su, json=dict(pin="4321")).status_code == 404
    # asosiy admin ham o'z PIN kodini o'zgartira oladi
    assert c.patch("/api/auth/me", headers=su, json=dict(current_pin="0000", new_pin="0000")).status_code == 200


def test_cash_never_negative(env):
    ad = env["ad"]
    bal = c.get("/api/cash", headers=ad).json()["balance"]
    assert bal >= 0
    # kassadagidan ko'p chiqim qilib bo'lmaydi
    assert c.post("/api/expenses", headers=ad, json=dict(amount=bal + 1, category="Boshqa")).status_code == 400
    assert c.post("/api/payouts", headers=ad, json=dict(worker_id=env["ids"]["xamirchi"], amount=bal + 1)).status_code == 400
    # boshlang'ich qoldiqni kamaytirib kassani minusga tushirib bo'lmaydi
    ini = c.get("/api/settings", headers=ad).json()["cash_initial"]
    assert c.patch("/api/settings", headers=ad, json=dict(cash_initial=ini - bal - 1)).status_code in (400, 422)
    assert c.patch("/api/settings", headers=ad, json=dict(cash_initial=-5)).status_code == 422
    # hamma pulni chiqim qilish mumkin — kassa 0 bo'ladi
    if bal > 0:
        assert c.post("/api/expenses", headers=ad, json=dict(amount=bal, category="Egasiga topshirildi")).status_code == 200
    assert c.get("/api/cash", headers=ad).json()["balance"] == 0
    assert c.post("/api/expenses", headers=ad, json=dict(amount=1)).status_code == 400


def test_phone_key_countries():
    from app.security import phone_key
    assert phone_key("+998 90 123 45 67") == phone_key("90 123 45 67") == "998901234567"
    assert phone_key("+7 701 234 56 78") == "77012345678"
    assert phone_key("+996 555 123 456") != phone_key("+992 55 512 34 56")  # oxirgi 9 raqami bir xil bo'lsa ham
    assert phone_key("+998 90 12") == ""


def test_foreign_phone_login_and_legacy_keys(env):
    from app.db import SessionLocal
    from app.models import User
    from app.security import migrate_phone_keys
    su = env["su"]
    r = c.post("/api/super/companies", headers=su, json=dict(name="Qozoq non", admin_name="Asan", admin_phone="+7 701 234 56 78", admin_pin="2468"))
    assert r.status_code == 200, r.text
    login("+7 701 234 56 78", "2468")
    # eski formatdagi kalit (oxirgi 9 raqam) ishga tushishda yangilanadi
    with SessionLocal() as db:
        u = db.query(User).filter(User.phone_key == "77012345678").one()
        u.phone_key = "012345678"
        db.commit()
        assert migrate_phone_keys(db) >= 1
    login("+7 701 234 56 78", "2468")


def test_flour_mix(env):
    su = env["su"]
    c.post("/api/super/companies", headers=su, json=dict(name="Aralash non", admin_name="Olim", admin_phone="+998 99 400 00 01", admin_pin="1234"))
    ad = login("+998 99 400 00 01", "1234")
    mats = c.get("/api/materials", headers=ad).json()
    un = next(m for m in mats if m["code"] == "un")
    tuz = next(m for m in mats if m["code"] == "tuz")
    assert un["is_flour"] and not tuz["is_flour"]
    r = c.post("/api/materials", headers=ad, json=dict(name="Un 1-nav", unit="l", price=5000, is_flour=True))
    un2 = r.json()
    assert un2["is_flour"] and un2["unit"] == "kg"
    obi = next(t for t in c.get("/api/types", headers=ad).json() if t["name"] == "Obi non")
    keep = [dict(material_id=x["material_id"], per=x["per"], qty=x["qty"]) for x in obi["recipe"]]
    # aralashma 60/40; un retseptning kg qismiga kirmaydi, tuz esa aralashmaga kirmaydi
    r = c.patch(f"/api/types/{obi['id']}", headers=ad, json=dict(recipe=keep + [
        dict(material_id=un["id"], per="un", qty=.6), dict(material_id=un2["id"], per="un", qty=.4),
        dict(material_id=un2["id"], per="kg", qty=.1), dict(material_id=tuz["id"], per="un", qty=.5)]))
    mix = [x for x in r.json()["recipe"] if x["per"] == "un"]
    assert sorted((x["material_id"], x["qty"]) for x in mix) == sorted([(un["id"], .6), (un2["id"], .4)])
    assert not any(x["material_id"] == un2["id"] and x["per"] == "kg" for x in r.json()["recipe"])

    # un turlari berilmasa — odatiy aralashma
    b = c.post("/api/batches", headers=ad, json=dict(type_id=obi["id"], kg=50, plan=150)).json()
    assert b["kg"] == 50 and sorted((f["name"], f["kg"]) for f in b["flours"]) == [("Un", 30), ("Un 1-nav", 20)]
    flour_cost = sum(i["amount"] for i in b["costs"][0]["items"] if i["label"].startswith("Un"))
    assert flour_cost == 30 * 6500 + 20 * 5000

    # qo'lda berilgan un turlari: jami kg ularning yig'indisi
    b = c.post("/api/batches", headers=ad, json=dict(type_id=obi["id"], kg=1, plan=120,
                                                     flours=[dict(material_id=un["id"], qty=25), dict(material_id=un2["id"], qty=15)])).json()
    assert b["kg"] == 40 and len(b["flours"]) == 2
    nxt = c.get(f"/api/batches/{b['id']}/next", headers=ad).json()
    heat = c.get("/api/auth/me", headers=ad).json()["company"]["heat_per_kg"]
    assert nxt["items"] == [dict(label="Issiqlik va elektr", amount=round(40 * heat))]  # jami un bo'yicha
    assert c.post("/api/batches", headers=ad, json=dict(type_id=obi["id"], plan=10, flours=[dict(material_id=tuz["id"], qty=5)])).status_code == 400
    assert c.post("/api/batches", headers=ad, json=dict(type_id=obi["id"], plan=10, flours=[])).status_code == 400

    stock = {m["name"]: m["stock"] for m in c.get("/api/supply", headers=ad).json()["materials"]}
    assert stock["Un 1-nav"] == -35


def test_worker_multiple_roles(env):
    ad, obi = env["ad"], env["types"]["Obi non"]
    r = c.post("/api/workers", headers=ad, json=dict(name="Ko'p ishli", roles=["sotuvchi", "xamirchi", "xamirchi"], rate=30000,
                                                    phone="+998 99 500 00 01", pin="1111"))
    assert r.status_code == 200, r.text
    w = r.json()
    assert w["roles"] == ["xamirchi", "sotuvchi"] and w["role"] == "xamirchi" and w["role_name"] == "Xamirchi, Sotuvchi"
    assert c.post("/api/workers", headers=ad, json=dict(name="Rolsiz", roles=[])).status_code == 400
    assert c.post("/api/workers", headers=ad, json=dict(name="Eski usul", role="yopuvchi")).json()["roles"] == ["yopuvchi"]

    h = login("+998 99 500 00 01", "1111")
    me = c.get("/api/auth/me", headers=h).json()["user"]
    assert me["roles"] == ["xamirchi", "sotuvchi"]
    # xamirchi sifatida xamir qoradi va oshiradi, lekin zuvala qila olmaydi
    b = c.post("/api/batches", headers=h, json=dict(type_id=obi["id"], kg=20, plan=60, crew=[w["id"]])).json()
    assert c.post(f"/api/batches/{b['id']}/advance", headers=h, json={}).status_code == 200
    assert c.post(f"/api/batches/{b['id']}/advance", headers=h, json={}).status_code == 403
    # sotuvchi sifatida sotuv bo'limiga kira oladi
    assert c.get("/api/sales", headers=h).status_code == 200
    assert c.get("/api/customers", headers=h).status_code == 200

    # rolni o'zgartirish: endi faqat zuvalachi — sotuvga kira olmaydi
    r = c.patch(f"/api/workers/{w['id']}", headers=ad, json=dict(roles=["zuvalachi"]))
    assert r.json()["roles"] == ["zuvalachi"] and r.json()["role"] == "zuvalachi"
    assert c.get("/api/sales", headers=h).status_code == 403
    assert c.post(f"/api/batches/{b['id']}/advance", headers=h, json={}).status_code == 200
    assert c.patch(f"/api/workers/{w['id']}", headers=ad, json=dict(roles=[])).status_code == 400


def test_rate_per_role(env):
    ad, obi = env["ad"], env["types"]["Obi non"]
    w = c.post("/api/workers", headers=ad, json=dict(name="Ali", roles=["xamirchi", "zuvalachi"],
                                                    rates=dict(xamirchi=40000, zuvalachi=30000))).json()
    assert w["rates"] == dict(xamirchi=40000, zuvalachi=30000) and w["rate"] == 40000
    y = c.post("/api/workers", headers=ad, json=dict(name="Yolg'iz", role="yopuvchi", rate=35000)).json()
    assert y["rates"] == dict(yopuvchi=35000)  # alohida berilmasa — umumiy haq

    # ikkala rol tanlansa — ikkala haq; eski usulda (faqat id) — asosiy rol haqi
    crew = [dict(worker_id=w["id"], role="xamirchi"), dict(worker_id=w["id"], role="zuvalachi"), y["id"]]
    b = c.post("/api/batches", headers=ad, json=dict(type_id=obi["id"], kg=10, plan=30, crew=crew)).json()
    got = sorted((x["name"], x["role"], x["amount"]) for x in b["crew"])
    assert got == [("Ali", "xamirchi", 40000), ("Ali", "zuvalachi", 30000), ("Yolg'iz", "yopuvchi", 35000)]
    led = c.get(f"/api/workers/{w['id']}", headers=ad).json()
    assert led["balance"] == 70000 and led["batches"][0]["amount"] == 70000 and len(led["batches"]) == 1

    # berilmagan rol — xato
    bad = [dict(worker_id=y["id"], role="xamirchi")]
    assert c.post("/api/batches", headers=ad, json=dict(type_id=obi["id"], kg=10, plan=30, crew=bad)).status_code == 400

    # ishchilarni o'zgartirish: Alidan faqat zuvalachi qoladi
    r = c.post(f"/api/batches/{b['id']}/crew", headers=ad, json=dict(crew=[dict(worker_id=w["id"], role="zuvalachi")]))
    assert [(x["role"], x["amount"]) for x in r.json()["crew"]] == [("zuvalachi", 30000)]
    assert c.get(f"/api/workers/{w['id']}", headers=ad).json()["balance"] == 30000

    # haqni o'zgartirish keyingi xamirlarga qo'llanadi
    c.patch(f"/api/workers/{w['id']}", headers=ad, json=dict(rates=dict(xamirchi=45000, zuvalachi=30000)))
    b2 = c.post("/api/batches", headers=ad, json=dict(type_id=obi["id"], kg=10, plan=30, crew=[dict(worker_id=w["id"], role="xamirchi")])).json()
    assert b2["crew"][0]["amount"] == 45000


def test_migration_adds_flour_column():
    from sqlalchemy import inspect, text
    from app import migrate
    from app.db import engine
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE materials DROP COLUMN is_flour"))
    assert "is_flour" not in {x["name"] for x in inspect(engine).get_columns("materials")}
    migrate.run()
    migrate.run()  # ikkinchi marta ham xatosiz
    with engine.connect() as conn:
        rows = conn.execute(text("SELECT code, is_flour FROM materials")).all()
    assert rows and all(bool(f) == (code == "un") for code, f in rows)


def test_migration_adds_roles_column():
    import json
    from sqlalchemy import text
    from app import migrate
    from app.db import engine
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE users DROP COLUMN roles"))
    migrate.run()
    with engine.connect() as conn:
        rows = conn.execute(text("SELECT role, roles FROM users")).all()
    staff = [(r, json.loads(rs)) for r, rs in rows if r not in ("admin", "super")]
    assert staff and all(rs == [r] for r, rs in staff)
    assert all(rs is None for r, rs in rows if r in ("admin", "super"))
    login("+998 99 100 00 11", "1111")  # migratsiyadan keyin ham kira oladi


def test_demo_seed_cash_not_negative():  # oxirida turishi kerak: bazani qayta yaratadi
    from datetime import timedelta
    from app import seed, services as S
    from app.config import today
    from app.db import SessionLocal
    from app.models import Company
    seed.demo()
    with SessionLocal() as db:
        for co in db.query(Company).all():
            d = co.created_at.date()
            while d <= today():
                assert S.cash_balance(db, co, before=d + timedelta(days=1)) >= 0, (co.name, d)
                d += timedelta(days=1)
