"""Yangi korxona uchun boshlang'ich xomashyo, non turlari va retseptlar."""
from sqlalchemy.orm import Session

from .models import Company, Material, BreadType, RecipeItem

DEFAULT_MATERIALS = [
    ("un", "Un", "kg", 6500), ("tuz", "Tuz", "kg", 2500), ("xamirturush", "Xamirturush", "kg", 45000),
    ("yog", "Yog‘", "kg", 24000), ("sedana", "Sedana, kunjut", "kg", 80000),
]
DEFAULT_TYPES = [
    ("Obi non", 3.0, 5000, {"tuz": .015, "xamirturush": .01, "yog": .02}, {"sedana": .0015}),
    ("Patir", 2.4, 8000, {"tuz": .015, "xamirturush": .01, "yog": .08}, {"sedana": .002}),
    ("Kulcha", 5.0, 4000, {"tuz": .015, "xamirturush": .01, "yog": .04}, {"sedana": .001}),
]


def setup_company(db: Session, company: Company) -> dict[str, Material]:
    mats = {}
    for code, name, unit, price in DEFAULT_MATERIALS:
        m = Material(company_id=company.id, code=code, name=name, unit=unit, price=price, is_flour=code == "un")
        db.add(m)
        mats[code] = m
    db.flush()
    for name, per_kg, price, per_kg_items, per_piece in DEFAULT_TYPES:
        bt = BreadType(company_id=company.id, name=name, per_kg=per_kg, price=price)
        db.add(bt)
        db.flush()
        for code, q in per_kg_items.items():
            db.add(RecipeItem(type_id=bt.id, material_id=mats[code].id, per="kg", qty=q))
        for code, q in per_piece.items():
            db.add(RecipeItem(type_id=bt.id, material_id=mats[code].id, per="dona", qty=q))
    db.flush()
    return mats
