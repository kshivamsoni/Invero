from datetime import date, datetime, timezone

from sqlalchemy import (
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Supplier(Base):
    __tablename__ = "suppliers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    lead_time_days: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    location: Mapped[str] = mapped_column(String(120), nullable=False)
    contact_email: Mapped[str] = mapped_column(String(160), nullable=False)
    notes: Mapped[str] = mapped_column(String(255), nullable=False, default="")

    components: Mapped[list["InventoryComponent"]] = relationship(
        back_populates="supplier",
    )
    purchase_orders: Mapped[list["PurchaseOrder"]] = relationship(
        back_populates="supplier",
    )


class InventoryComponent(Base):
    __tablename__ = "components"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    slug: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    sku: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    category: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    plant_zone: Mapped[str] = mapped_column(String(120), nullable=False, default="Plant A · General")
    unit: Mapped[str] = mapped_column(String(24), nullable=False, default="pcs")

    current_stock: Mapped[int] = mapped_column(Integer, nullable=False)
    safety_stock: Mapped[int] = mapped_column(Integer, nullable=False)
    reorder_point: Mapped[int] = mapped_column(Integer, nullable=False)
    max_capacity: Mapped[int] = mapped_column(Integer, nullable=False)
    daily_usage: Mapped[float] = mapped_column(Float, nullable=False)
    unit_cost_inr: Mapped[float] = mapped_column(Float, nullable=False)

    operational_criticality: Mapped[str] = mapped_column(
        String(16), nullable=False, default="medium", index=True
    )  # high | medium | low
    supplier_lead_time_days: Mapped[int] = mapped_column(Integer, nullable=False)
    min_order_qty: Mapped[int] = mapped_column(Integer, nullable=False, default=10)
    pack_size: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    alert_note: Mapped[str] = mapped_column(String(255), nullable=False, default="")

    supplier_id: Mapped[int] = mapped_column(
        ForeignKey("suppliers.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, onupdate=_utcnow
    )

    supplier: Mapped["Supplier"] = relationship(back_populates="components")
    consumption_records: Mapped[list["ConsumptionRecord"]] = relationship(
        back_populates="component",
        cascade="all, delete-orphan",
        order_by="ConsumptionRecord.record_date",
    )
    purchase_orders: Mapped[list["PurchaseOrder"]] = relationship(
        back_populates="component",
        cascade="all, delete-orphan",
        order_by="PurchaseOrder.expected_arrival_date",
    )


class ConsumptionRecord(Base):
    __tablename__ = "consumption_history"
    __table_args__ = (
        UniqueConstraint("component_id", "record_date", name="uq_component_record_date"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    component_id: Mapped[int] = mapped_column(
        ForeignKey("components.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    record_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    units_consumed: Mapped[int] = mapped_column(Integer, nullable=False)
    stock_end_of_day: Mapped[int] = mapped_column(Integer, nullable=False)
    shift_note: Mapped[str | None] = mapped_column(String(160), nullable=True)

    component: Mapped["InventoryComponent"] = relationship(
        back_populates="consumption_records"
    )


class PurchaseOrder(Base):
    __tablename__ = "purchase_orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    po_number: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, index=True)
    component_id: Mapped[int] = mapped_column(
        ForeignKey("components.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    supplier_id: Mapped[int] = mapped_column(
        ForeignKey("suppliers.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    quantity_ordered: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_cost_inr: Mapped[float] = mapped_column(Float, nullable=False)
    order_date: Mapped[date] = mapped_column(Date, nullable=False)
    expected_arrival_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="ordered", index=True
    )  # in_transit | ordered | scheduled | received
    notes: Mapped[str | None] = mapped_column(String(255), nullable=True)

    component: Mapped["InventoryComponent"] = relationship(back_populates="purchase_orders")
    supplier: Mapped["Supplier"] = relationship(back_populates="purchase_orders")


class PurchaseOrderDraft(Base):
    __tablename__ = "purchase_order_drafts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    draft_number: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, index=True)
    component_id: Mapped[int] = mapped_column(
        ForeignKey("components.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    supplier_id: Mapped[int] = mapped_column(
        ForeignKey("suppliers.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    recommended_qty: Mapped[int] = mapped_column(Integer, nullable=False)
    draft_qty: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_cost_inr: Mapped[float] = mapped_column(Float, nullable=False)
    estimated_cost_inr: Mapped[float] = mapped_column(Float, nullable=False)
    latest_safe_order_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    order_deadline_label: Mapped[str] = mapped_column(String(64), nullable=False)
    risk_level: Mapped[str] = mapped_column(String(24), nullable=False, default="warning")
    projected_stock_after: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    calculation_note: Mapped[str] = mapped_column(String(500), nullable=False, default="")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="draft")
    notes: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, onupdate=_utcnow
    )

    component: Mapped["InventoryComponent"] = relationship()
    supplier: Mapped["Supplier"] = relationship()
