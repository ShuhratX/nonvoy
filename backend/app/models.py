from datetime import datetime, date
from typing import Optional

from sqlalchemy import String, Integer, Float, Boolean, ForeignKey, DateTime, Date, JSON, UniqueConstraint, Index
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base
from .config import now

# Rollar
SUPER, ADMIN = "super", "admin"
XAMIRCHI, ZUVALACHI, YOPUVCHI, SOTUVCHI = "xamirchi", "zuvalachi", "yopuvchi", "sotuvchi"
STAFF_ROLES = [XAMIRCHI, ZUVALACHI, YOPUVCHI, SOTUVCHI]
STAGES = ["qorish", "oshirish", "zuvala", "pishirish"]  # stage = bajarilgan bosqichlar soni (0..4)
ROLE_STAGES = {XAMIRCHI: ["qorish", "oshirish"], ZUVALACHI: ["zuvala"], YOPUVCHI: ["pishirish"], SOTUVCHI: []}


def clean_roles(roles: list[str]) -> list[str]:
    """Takrorsiz va doimiy tartibda (xamirchi, zuvalachi, yopuvchi, sotuvchi)."""
    return [r for r in STAFF_ROLES if r in roles]


class Company(Base):
    __tablename__ = "companies"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    city: Mapped[str] = mapped_column(String(120), default="")
    blocked: Mapped[bool] = mapped_column(Boolean, default=False)
    use_mediators: Mapped[bool] = mapped_column(Boolean, default=False)
    use_debt: Mapped[bool] = mapped_column(Boolean, default=True)
    cash_initial: Mapped[int] = mapped_column(Integer, default=0)
    heat_per_kg: Mapped[int] = mapped_column(Integer, default=150)   # oshirish: issiqlik/elektr, 1 kg un uchun
    gas_per_piece: Mapped[int] = mapped_column(Integer, default=220)  # pishirish: gaz/o'tin, 1 dona uchun
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    company_id: Mapped[Optional[int]] = mapped_column(ForeignKey("companies.id"), index=True, nullable=True)
    name: Mapped[str] = mapped_column(String(120))
    role: Mapped[str] = mapped_column(String(20))  # asosiy rol (roles ning birinchisi)
    roles: Mapped[Optional[list]] = mapped_column(JSON, default=list, nullable=True)  # xodimning barcha rollari
    rates: Mapped[Optional[dict]] = mapped_column(JSON, default=dict, nullable=True)  # {rol: 1 xamir uchun haq}
    phone: Mapped[str] = mapped_column(String(32), default="")
    phone_key: Mapped[Optional[str]] = mapped_column(String(16), unique=True, nullable=True)  # davlat kodi bilan to'liq raqam
    pin_hash: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    rate: Mapped[int] = mapped_column(Integer, default=0)  # 1 xamir uchun haq
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)

    @property
    def role_list(self) -> list[str]:
        return list(self.roles or []) or [self.role]

    def has_role(self, *roles: str) -> bool:
        return any(r in self.role_list for r in roles)

    @property
    def stages(self) -> list[str]:
        """Xodim bajara oladigan bosqichlar (barcha rollari bo'yicha)."""
        return [st for r in self.role_list for st in ROLE_STAGES.get(r, [])]

    def rate_of(self, role: str | None) -> int:
        """Shu rol uchun 1 xamir haqi (alohida belgilanmagan bo'lsa — umumiy haq)."""
        r = (self.rates or {}).get(role or self.role)
        return int(r) if r is not None else self.rate

    def set_rates(self, rates: dict[str, int]):
        self.rates = {r: int(v) for r, v in rates.items() if r in STAFF_ROLES and v is not None and v >= 0}
        self.rate = self.rate_of(self.role)  # umumiy haq = asosiy rol haqi (hisobot va eski mijozlar uchun)

    def set_roles(self, roles: list[str]):
        rs = clean_roles(roles)
        if not rs:
            from fastapi import HTTPException
            raise HTTPException(400, "Kamida bitta rol tanlang")
        self.roles, self.role = rs, rs[0]


class BreadType(Base):
    __tablename__ = "bread_types"
    id: Mapped[int] = mapped_column(primary_key=True)
    company_id: Mapped[int] = mapped_column(ForeignKey("companies.id"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    per_kg: Mapped[float] = mapped_column(Float, default=3.0)
    price: Mapped[int] = mapped_column(Integer, default=0)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    recipe: Mapped[list["RecipeItem"]] = relationship(cascade="all, delete-orphan", lazy="selectin")


class PriceChange(Base):
    __tablename__ = "price_changes"
    id: Mapped[int] = mapped_column(primary_key=True)
    type_id: Mapped[int] = mapped_column(ForeignKey("bread_types.id"), index=True)
    old: Mapped[int] = mapped_column(Integer)
    new: Mapped[int] = mapped_column(Integer)
    at: Mapped[datetime] = mapped_column(DateTime, default=now)


class Material(Base):
    __tablename__ = "materials"
    id: Mapped[int] = mapped_column(primary_key=True)
    company_id: Mapped[int] = mapped_column(ForeignKey("companies.id"), index=True)
    code: Mapped[str] = mapped_column(String(30), default="")  # 'un' — asosiy un
    name: Mapped[str] = mapped_column(String(80))
    unit: Mapped[str] = mapped_column(String(10), default="kg")  # kg | l | dona
    price: Mapped[int] = mapped_column(Integer, default=0)
    is_flour: Mapped[bool] = mapped_column(Boolean, default=False)  # un turi (oliy nav, 1-nav, ...)


class RecipeItem(Base):
    __tablename__ = "recipe_items"
    id: Mapped[int] = mapped_column(primary_key=True)
    type_id: Mapped[int] = mapped_column(ForeignKey("bread_types.id"), index=True)
    material_id: Mapped[int] = mapped_column(ForeignKey("materials.id"))
    per: Mapped[str] = mapped_column(String(6))  # kg (1 kg un uchun) | dona (1 non uchun, zuvalada) | un (aralashmadagi ulush)
    qty: Mapped[float] = mapped_column(Float)


class Batch(Base):
    __tablename__ = "batches"
    id: Mapped[int] = mapped_column(primary_key=True)
    company_id: Mapped[int] = mapped_column(ForeignKey("companies.id"), index=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    no: Mapped[int] = mapped_column(Integer)
    part: Mapped[str] = mapped_column(String(2), default="")
    type_id: Mapped[int] = mapped_column(ForeignKey("bread_types.id"))
    kg: Mapped[float] = mapped_column(Float)
    plan: Mapped[int] = mapped_column(Integer)
    good: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    brak: Mapped[int] = mapped_column(Integer, default=0)
    stage: Mapped[int] = mapped_column(Integer, default=0)
    price: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)  # faqat shu xamir uchun narx
    crew: Mapped[list] = mapped_column(JSON, default=list)
    times: Mapped[dict] = mapped_column(JSON, default=dict)
    created_by: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    type: Mapped[BreadType] = relationship(lazy="joined")
    costs: Mapped[list["BatchCost"]] = relationship(cascade="all, delete-orphan", lazy="selectin", order_by="BatchCost.id")
    __table_args__ = (Index("ix_batch_company_day_no", "company_id", "day", "no"),)


class BatchCost(Base):
    __tablename__ = "batch_costs"
    id: Mapped[int] = mapped_column(primary_key=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id", ondelete="CASCADE"), index=True)
    stage: Mapped[str] = mapped_column(String(12))
    label: Mapped[str] = mapped_column(String(120))
    amount: Mapped[int] = mapped_column(Integer, default=0)
    worker_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    material_id: Mapped[Optional[int]] = mapped_column(ForeignKey("materials.id"), nullable=True, index=True)
    qty: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    role: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)  # ish haqi qaysi rol uchun


class Mediator(Base):
    __tablename__ = "mediators"
    id: Mapped[int] = mapped_column(primary_key=True)
    company_id: Mapped[int] = mapped_column(ForeignKey("companies.id"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    place: Mapped[str] = mapped_column(String(160), default="")
    code: Mapped[str] = mapped_column(String(30), default="")
    kind: Mapped[str] = mapped_column(String(4), default="per")  # per | pct
    value: Mapped[float] = mapped_column(Float, default=0)


class Customer(Base):
    __tablename__ = "customers"
    id: Mapped[int] = mapped_column(primary_key=True)
    company_id: Mapped[int] = mapped_column(ForeignKey("companies.id"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str] = mapped_column(String(32), default="")
    limit: Mapped[int] = mapped_column(Integer, default=0)


class Sale(Base):
    __tablename__ = "sales"
    id: Mapped[int] = mapped_column(primary_key=True)
    company_id: Mapped[int] = mapped_column(ForeignKey("companies.id"), index=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id"), index=True)
    qty: Mapped[int] = mapped_column(Integer)
    price: Mapped[int] = mapped_column(Integer)
    cost: Mapped[int] = mapped_column(Integer, default=0)       # sotish paytidagi tannarx
    mediator_id: Mapped[Optional[int]] = mapped_column(ForeignKey("mediators.id"), nullable=True)
    commission: Mapped[int] = mapped_column(Integer, default=0)
    customer_id: Mapped[Optional[int]] = mapped_column(ForeignKey("customers.id"), nullable=True, index=True)
    paid: Mapped[int] = mapped_column(Integer, default=0)
    by_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class Repay(Base):
    __tablename__ = "repays"
    id: Mapped[int] = mapped_column(primary_key=True)
    company_id: Mapped[int] = mapped_column(ForeignKey("companies.id"), index=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    customer_id: Mapped[int] = mapped_column(ForeignKey("customers.id"), index=True)
    amount: Mapped[int] = mapped_column(Integer)
    note: Mapped[str] = mapped_column(String(200), default="")
    by_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class Payout(Base):
    __tablename__ = "payouts"
    id: Mapped[int] = mapped_column(primary_key=True)
    company_id: Mapped[int] = mapped_column(ForeignKey("companies.id"), index=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    worker_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    amount: Mapped[int] = mapped_column(Integer)
    kind: Mapped[str] = mapped_column(String(10), default="Avans")  # Avans | Oylik | Bonus
    note: Mapped[str] = mapped_column(String(200), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class Supplier(Base):
    __tablename__ = "suppliers"
    id: Mapped[int] = mapped_column(primary_key=True)
    company_id: Mapped[int] = mapped_column(ForeignKey("companies.id"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str] = mapped_column(String(32), default="")
    note: Mapped[str] = mapped_column(String(200), default="")


class Purchase(Base):
    __tablename__ = "purchases"
    id: Mapped[int] = mapped_column(primary_key=True)
    company_id: Mapped[int] = mapped_column(ForeignKey("companies.id"), index=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    supplier_id: Mapped[int] = mapped_column(ForeignKey("suppliers.id"), index=True)
    total: Mapped[int] = mapped_column(Integer)
    paid: Mapped[int] = mapped_column(Integer, default=0)
    by_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    items: Mapped[list["PurchaseItem"]] = relationship(cascade="all, delete-orphan", lazy="selectin")


class PurchaseItem(Base):
    __tablename__ = "purchase_items"
    id: Mapped[int] = mapped_column(primary_key=True)
    purchase_id: Mapped[int] = mapped_column(ForeignKey("purchases.id", ondelete="CASCADE"), index=True)
    material_id: Mapped[int] = mapped_column(ForeignKey("materials.id"), index=True)
    qty: Mapped[float] = mapped_column(Float)
    price: Mapped[int] = mapped_column(Integer)


class SupplierPay(Base):
    __tablename__ = "supplier_pays"
    id: Mapped[int] = mapped_column(primary_key=True)
    company_id: Mapped[int] = mapped_column(ForeignKey("companies.id"), index=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    supplier_id: Mapped[int] = mapped_column(ForeignKey("suppliers.id"), index=True)
    amount: Mapped[int] = mapped_column(Integer)
    note: Mapped[str] = mapped_column(String(200), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class Expense(Base):
    """Kassadan boshqa chiqimlar: egasiga topshirish, mayda xarajatlar."""
    __tablename__ = "expenses"
    id: Mapped[int] = mapped_column(primary_key=True)
    company_id: Mapped[int] = mapped_column(ForeignKey("companies.id"), index=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    amount: Mapped[int] = mapped_column(Integer)
    category: Mapped[str] = mapped_column(String(40), default="Boshqa")
    note: Mapped[str] = mapped_column(String(200), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class Activity(Base):
    """Asosiy admin uchun korxona faolligi."""
    __tablename__ = "activity"
    id: Mapped[int] = mapped_column(primary_key=True)
    company_id: Mapped[int] = mapped_column(ForeignKey("companies.id"), index=True)
    user_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    action: Mapped[str] = mapped_column(String(40))
    at: Mapped[datetime] = mapped_column(DateTime, default=now)
