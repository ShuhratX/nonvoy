import logging
import os

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .config import CORS_ORIGINS, FRONTEND_DIST, SECRET_KEY
from .db import Base, engine, SessionLocal
from . import models  # noqa: F401  jadvallarni ro'yxatga olish
from .routers import auth, superadmin, company, batches, sales, money

Base.metadata.create_all(engine)
with SessionLocal() as _db:
    from .security import migrate_phone_keys
    migrate_phone_keys(_db)

if SECRET_KEY == "change-me-in-production" and os.getenv("NONVOY_DEMO") != "1":
    logging.getLogger("uvicorn.error").warning("NONVOY_SECRET o‘rnatilmagan! Ishlab chiqarishda albatta o‘zgartiring.")

app = FastAPI(title="Nonvoy API", version="1.0.0", docs_url="/api/docs", openapi_url="/api/openapi.json")
app.add_middleware(CORSMiddleware, allow_origins=CORS_ORIGINS, allow_methods=["*"], allow_headers=["*"])

for r in (auth, superadmin, company, batches, sales, money):
    app.include_router(r.router, prefix="/api")


@app.get("/api/health")
def health():
    return {"ok": True, "demo": os.getenv("NONVOY_DEMO") == "1"}


# Frontend build (frontend/dist) ni shu server orqali berish
if os.path.isdir(FRONTEND_DIST):
    assets = os.path.join(FRONTEND_DIST, "assets")
    if os.path.isdir(assets):
        app.mount("/assets", StaticFiles(directory=assets), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str, request: Request):
        if path.startswith("api/"):
            return JSONResponse({"detail": "Topilmadi"}, status_code=404)
        f = os.path.join(FRONTEND_DIST, path)
        if path and os.path.isfile(f):
            return FileResponse(f)
        return FileResponse(os.path.join(FRONTEND_DIST, "index.html"))
