# Nonvoy — nonvoyxona uchun ishlab chiqarish va savdo hisobi

Xamir jarayonlari, tannarx, sotuv, kassa, ish haqi, mijoz va ta’minotchi qarzlari, xomashyo ombori.
Bir nechta korxona bitta serverda ishlaydi, har bir foydalanuvchi o‘z rolidagi ekranlarni ko‘radi.

- **Backend:** FastAPI, SQLAlchemy 2, SQLite (PostgreSQL'ga o‘tish — bitta sozlama)
- **Frontend:** React 18 + Vite, PWA (Android va iPhone'da bosh ekranga o‘rnatiladi)

## Rollar

| Rol | Ko‘radigan va qiladigan ishlari |
|---|---|
| Asosiy admin | Korxonalar ro‘yxati va faolligi, korxona + admin qo‘shish, bloklash |
| Korxona admini | Hamma bo‘limlar: xamir, sotuv, kassa, hisobot, xodimlar, narx va retsept, mijozlar, ta’minot |
| Xamirchi | Yangi xamir qorish, oshirish, xamirni bo‘lish, o‘z hisobi |
| Zuvalachi | Zuvala, xamirni bo‘lish, o‘z hisobi |
| Yopuvchi | Pishirish va brak, o‘z hisobi |
| Sotuvchi | Tayyor non ombori, sotish (naqd/qarzga), mijozlar va qarz to‘lovi, o‘z hisobi |

Xodimlar tannarx, foyda, kassa va boshqalarning ish haqini ko‘rmaydi — bu cheklov serverda ham tekshiriladi.

## Papkalar

```
backend/
  app/
    main.py          FastAPI ilova, frontend/dist ni ham beradi
    models.py        jadvallar
    services.py      hisob-kitoblar: tannarx, kassa, qarzlar, ombor, faollik
    routers/         API yo‘llari (auth, superadmin, company, batches, sales, money)
    seed.py          asosiy admin yaratish yoki namunaviy ma’lumot
  tests/test_flow.py rollar, xamir oqimi, bo‘lish, sotuv, qarz, ta’minot, hisobot testlari
frontend/
  src/pages/         ekranlar (Admin, Staff, Shared, Super)
  src/sheets/        pastdan chiqadigan oynalar (xamir, sotuv, kassa, ta’minot)
deploy/              systemd va nginx namunalari
```

## Kompyuterda ishga tushirish

```bash
# 1) backend
cd backend
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements-dev.txt
python -m app.seed --demo                 # namunaviy ma'lumotlar (bazani noldan yaratadi!)
NONVOY_DEMO=1 uvicorn app.main:app --reload --port 8000

# 2) frontend (boshqa oynada)
cd frontend
npm install
npm run dev                               # http://localhost:5173 (API 8000-portga yo'naltiriladi)
```

Namunaviy kirishlar (`--demo`):

| Kim | Telefon | PIN |
|---|---|---|
| Asosiy admin | +998 90 999 99 99 | 0000 |
| Bifoza non admini | +998 90 000 00 01 | 1111 |
| Xamirchi / Zuvalachi / Yopuvchi / Sotuvchi | +998 90 111 11 11 / 222.. / 333.. / 444.. | 1111 |

API hujjatlari: `http://localhost:8000/api/docs`

Testlar: `cd backend && pytest -q`

## Ubuntu serverga o‘rnatish

```bash
sudo mkdir -p /opt/nonvoy/data && sudo chown -R $USER /opt/nonvoy
# loyihani /opt/nonvoy ga ko'chiring (backend/, frontend/, deploy/)

cd /opt/nonvoy/frontend && npm ci && npm run build       # frontend/dist tayyor bo'ladi

cd /opt/nonvoy/backend
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env && nano .env                          # NONVOY_SECRET ni albatta o'zgartiring
set -a && . ./.env && set +a
.venv/bin/python -m app.seed --super "+998 90 123 45 67" 1234   # asosiy admin

sudo chown -R www-data:www-data /opt/nonvoy/data
sudo cp ../deploy/nonvoy.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now nonvoy

sudo cp ../deploy/nginx.conf /etc/nginx/sites-available/nonvoy   # server_name ni o'zgartiring
sudo ln -s /etc/nginx/sites-available/nonvoy /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d nonvoy.example.uz                  # PWA uchun HTTPS majburiy
```

Yangilash: kodni almashtiring → `npm run build` → `sudo systemctl restart nonvoy`. Jadvallar ilova ishga tushganda yaratiladi.

### Zaxira nusxa (SQLite)

```bash
sqlite3 /opt/nonvoy/data/nonvoy.db ".backup '/opt/nonvoy/data/backup-$(date +%F).db'"
```
Buni cron orqali har kuni ishga tushirib qo‘yish tavsiya etiladi.

### Qachon PostgreSQL kerak

SQLite (WAL rejimida) bir serverda o‘nlab korxona va bir vaqtda bir necha o‘nta foydalanuvchiga yetadi.
Korxonalar soni ko‘payib, yozish so‘rovlari bir vaqtda juda ko‘p bo‘lsa: `pip install "psycopg[binary]"`
va `.env` da `NONVOY_DB=postgresql+psycopg://user:parol@localhost/nonvoy`.

## Hisob-kitob qoidalari

- **Tannarx** — xamirning hamma bosqich xarajatlari ÷ sifatli non soni. Sotuvda shu paytdagi tannarx saqlanadi.
- **Kassa** — boshlang‘ich qoldiq + naqd savdo + mijoz to‘lovlari − ish haqi − xarid to‘lovlari − ta’minotchiga to‘lov − boshqa chiqimlar.
  Qarzga yozilgan summa kassaga kirmaydi.
- **Ish haqi** — xamirda qatnashgan ishchiga belgilangan haq yoziladi; kassadan berilgan pul ayiriladi → haqdor yoki qarzdor.
- **Xamirni bo‘lish** — shu paytgacha bo‘lgan xarajat, xomashyo sarfi va ish haqi ulushga qarab bo‘linadi; ishchiga bitta xamir sanaladi.
- **Xomashyo ombori** — sotib olingan miqdor − xamirlarga yozilgan miqdor. Xarid narxi xomashyoning yangi narxi bo‘ladi.
- **Korxona faolligi** — so‘nggi amal 0–1 kun oldin: faol, 2–7 kun: sust, undan ko‘p: to‘xtagan.

## Xavfsizlik

- PIN kodlar bcrypt bilan saqlanadi, 5 ta xato urinishdan keyin 5 daqiqa kutiladi.
- Har bir so‘rovda foydalanuvchi korxonasi tekshiriladi; boshqa korxona ma’lumotiga kirish 404 qaytaradi.
- Bloklangan korxona foydalanuvchilari darhol chiqariladi.
- `NONVOY_SECRET` ni o‘zgartirmasdan ishlab chiqarishga chiqarmang; `NONVOY_DEMO=1` ni faqat sinov serverida yoqing.
