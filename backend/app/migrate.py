"""Mavjud bazani kodning yangi versiyasiga moslash. Servis har ishga tushganda chaqiriladi.

create_all faqat yangi jadvallarni yaratadi, mavjud jadvalga ustun qo'shmaydi — shuning uchun
yangi ustunlar shu yerda qo'shiladi. Har bir qadam qayta bajarilsa ham zarar qilmaydi.
"""
from sqlalchemy import inspect, text

from .db import Base, engine, SessionLocal


def _add_column(table: str, column: str, ddl: str, after: str | None = None) -> bool:
    if column in {c["name"] for c in inspect(engine).get_columns(table)}:
        return False
    with engine.begin() as conn:
        conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}"))
        if after:
            conn.execute(text(after))
    return True


def run():
    Base.metadata.create_all(engine)
    # 2026-12: bir nechta un turi
    _add_column("materials", "is_flour", "BOOLEAN NOT NULL DEFAULT 0", "UPDATE materials SET is_flour = 1 WHERE code = 'un'")
    # 2026-12: xodimga bir nechta rol
    _add_column("users", "roles", "JSON",
                "UPDATE users SET roles = '[\"' || role || '\"]' WHERE role IN ('xamirchi', 'zuvalachi', 'yopuvchi', 'sotuvchi')")
    # 2026-12: har bir rol uchun alohida haq
    _add_column("users", "rates", "JSON")
    _add_column("batch_costs", "role", "VARCHAR(20)")
    # 2026-12: telefon kaliti davlat kodi bilan to'liq raqam
    from .security import migrate_phone_keys
    with SessionLocal() as db:
        migrate_phone_keys(db)
