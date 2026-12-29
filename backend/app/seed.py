from datetime import timedelta
import random

from sqlalchemy.orm import Session

from .models import ConsumptionRecord, InventoryComponent, PurchaseOrder, Supplier
from .services import SNAPSHOT_DATE

SEED_SUPPLIERS = [
    {
        "code": "SUP-SCB",
        "name": "SteelCity Bearings Co.",
        "lead_time_days": 5,
        "location": "Jamshedpur, Jharkhand",
        "contact_email": "orders@steelcitybearings.example",
        "notes": "Primary rolling element bearing vendor supporting Plant A & B.",
    },
    {
        "code": "SUP-KFL",
        "name": "Kalinga Fasteners Ltd.",
        "lead_time_days": 4,
        "location": "Rourkela, Odisha",
        "contact_email": "dispatch@kalingafasteners.example",
        "notes": "High-tensile bolts, socket screws, and lock nuts.",
    },
    {
        "code": "SUP-CGS",
        "name": "Chotanagpur Seals",
        "lead_time_days": 6,
        "location": "Ranchi, Jharkhand",
        "contact_email": "supply@chotanagpurseals.example",
        "notes": "Elastomer shaft seals, O-ring kits, and flange gaskets.",
    },
    {
        "code": "SUP-EFS",
        "name": "Eastern Filtration Systems",
        "lead_time_days": 7,
        "location": "Kolkata, West Bengal",
        "contact_email": "orders@easternfiltration.example",
        "notes": "Hydraulic return elements, air intake cartridges, and lube filters.",
    },
    {
        "code": "SUP-DPD",
        "name": "Deccan Power Drives",
        "lead_time_days": 6,
        "location": "Pune, Maharashtra",
        "contact_email": "sales@deccanpowerdrives.example",
        "notes": "Industrial V-belts and HTD timing belts.",
    },
]

# Exact 16 manufacturing components carried over from Stage 1 with added operational_criticality
# `recent_deltas` correspond to the 6-day actual consumption window leading into SNAPSHOT_DATE.
SEED_COMPONENTS = [
    {
        "slug": "brg-6205",
        "sku": "BRG-6205-2RS",
        "name": "Deep Groove Ball Bearing 6205-2RS",
        "category": "Bearings",
        "plant_zone": "Plant A · Line 02",
        "unit": "pcs",
        "current_stock": 84,
        "safety_stock": 60,
        "reorder_point": 130,
        "max_capacity": 400,
        "daily_usage": 14.0,
        "lead_time_days": 5,
        "unit_cost_inr": 420.0,
        "operational_criticality": "high",
        "supplier_code": "SUP-SCB",
        "alert_note": "Stockout window overlaps 5-day supplier lead time.",
        "recent_deltas": [16, 12, 18, 13, 15, 14],
    },
    {
        "slug": "blt-m12",
        "sku": "BLT-M12-109",
        "name": "Hex Flange Bolt M12 × 60 (Grade 10.9)",
        "category": "Bolts & Fasteners",
        "plant_zone": "Assembly Bay 01",
        "unit": "pcs",
        "current_stock": 420,
        "safety_stock": 350,
        "reorder_point": 780,
        "max_capacity": 2400,
        "daily_usage": 95.0,
        "lead_time_days": 4,
        "unit_cost_inr": 28.0,
        "operational_criticality": "high",
        "supplier_code": "SUP-KFL",
        "alert_note": "Consumption exceeds remaining lead-time buffer.",
        "recent_deltas": [104, 88, 112, 92, 98, 90],
    },
    {
        "slug": "sel-v48",
        "sku": "SEL-VIT-48X62",
        "name": "Viton Rotary Shaft Seal 48×62×8",
        "category": "Seals & Gaskets",
        "plant_zone": "Press Shop · Cell 03",
        "unit": "pcs",
        "current_stock": 46,
        "safety_stock": 40,
        "reorder_point": 95,
        "max_capacity": 260,
        "daily_usage": 7.0,
        "lead_time_days": 6,
        "unit_cost_inr": 680.0,
        "operational_criticality": "high",
        "supplier_code": "SUP-CGS",
        "alert_note": "High seal wear noted across continuous shift cycle.",
        "recent_deltas": [9, 6, 8, 7, 8, 6],
    },
    {
        "slug": "flt-hyd10",
        "sku": "FLT-HYD-10M",
        "name": "Hydraulic Return Filter Element 10μm",
        "category": "Filters",
        "plant_zone": "Plant B · Hydraulics",
        "unit": "pcs",
        "current_stock": 18,
        "safety_stock": 16,
        "reorder_point": 42,
        "max_capacity": 120,
        "daily_usage": 3.0,
        "lead_time_days": 7,
        "unit_cost_inr": 1950.0,
        "operational_criticality": "high",
        "supplier_code": "SUP-EFS",
        "alert_note": "Projected depletion precedes 7-day replenishment window.",
        "recent_deltas": [3, 4, 2, 4, 3, 3],
    },
    {
        "slug": "blv-b68",
        "sku": "BEL-V-B68",
        "name": "Industrial V-Belt B68 Classical",
        "category": "Drive Belts",
        "plant_zone": "Plant A · Conveyors",
        "unit": "pcs",
        "current_stock": 68,
        "safety_stock": 35,
        "reorder_point": 76,
        "max_capacity": 200,
        "daily_usage": 6.0,
        "lead_time_days": 6,
        "unit_cost_inr": 540.0,
        "operational_criticality": "medium",
        "supplier_code": "SUP-DPD",
        "alert_note": "Approaching reorder point ahead of quarterly belt swap.",
        "recent_deltas": [6, 5, 7, 6, 7, 5],
    },
    {
        "slug": "brg-32208",
        "sku": "BRG-32208-TAP",
        "name": "Tapered Roller Bearing 32208",
        "category": "Bearings",
        "plant_zone": "Plant B · Gearbox Bay",
        "unit": "pcs",
        "current_stock": 74,
        "safety_stock": 32,
        "reorder_point": 82,
        "max_capacity": 220,
        "daily_usage": 6.0,
        "lead_time_days": 7,
        "unit_cost_inr": 1280.0,
        "operational_criticality": "high",
        "supplier_code": "SUP-SCB",
        "alert_note": "Below target reorder point; schedule purchase order this week.",
        "recent_deltas": [5, 7, 6, 5, 7, 6],
    },
    {
        "slug": "flt-air04",
        "sku": "FLT-AIR-P04",
        "name": "Compressor Air Intake Filter Cart.",
        "category": "Filters",
        "plant_zone": "Utility Room · North",
        "unit": "pcs",
        "current_stock": 34,
        "safety_stock": 18,
        "reorder_point": 38,
        "max_capacity": 110,
        "daily_usage": 3.0,
        "lead_time_days": 6,
        "unit_cost_inr": 1450.0,
        "operational_criticality": "medium",
        "supplier_code": "SUP-EFS",
        "alert_note": "Steady depletion moving toward minimum safety threshold.",
        "recent_deltas": [3, 2, 4, 3, 3, 4],
    },
    {
        "slug": "sel-oring",
        "sku": "SEL-NBR-OR120",
        "name": "Nitrile O-Ring Kit (ID 12–50mm)",
        "category": "Seals & Gaskets",
        "plant_zone": "Maintenance Crib 02",
        "unit": "sets",
        "current_stock": 92,
        "safety_stock": 45,
        "reorder_point": 98,
        "max_capacity": 280,
        "daily_usage": 8.0,
        "lead_time_days": 5,
        "unit_cost_inr": 360.0,
        "operational_criticality": "medium",
        "supplier_code": "SUP-CGS",
        "alert_note": "Crossed slightly below reorder trigger during preventive maintenance.",
        "recent_deltas": [9, 7, 8, 9, 7, 8],
    },
    {
        "slug": "blv-htd8",
        "sku": "BEL-HTD-8M960",
        "name": "HTD Timing Belt 8M-960-30",
        "category": "Drive Belts",
        "plant_zone": "Plant A · Line 04",
        "unit": "pcs",
        "current_stock": 52,
        "safety_stock": 24,
        "reorder_point": 56,
        "max_capacity": 160,
        "daily_usage": 4.0,
        "lead_time_days": 8,
        "unit_cost_inr": 1620.0,
        "operational_criticality": "high",
        "supplier_code": "SUP-DPD",
        "alert_note": "Longer 8-day vendor lead time narrows the planning window.",
        "recent_deltas": [4, 5, 3, 4, 5, 4],
    },
    {
        "slug": "blt-m10",
        "sku": "BLT-M10-88Z",
        "name": "Socket Head Cap Screw M10 × 40",
        "category": "Bolts & Fasteners",
        "plant_zone": "Assembly Bay 03",
        "unit": "pcs",
        "current_stock": 1940,
        "safety_stock": 420,
        "reorder_point": 900,
        "max_capacity": 2800,
        "daily_usage": 68.0,
        "lead_time_days": 3,
        "unit_cost_inr": 18.0,
        "operational_criticality": "low",
        "supplier_code": "SUP-KFL",
        "alert_note": "Buffer comfortably covers multiple replenishment cycles.",
        "recent_deltas": [64, 72, 66, 70, 65, 69],
    },
    {
        "slug": "blt-m16n",
        "sku": "NUT-M16-NYL",
        "name": "Nylon Lock Nut M16 (Zinc Plated)",
        "category": "Bolts & Fasteners",
        "plant_zone": "Assembly Bay 02",
        "unit": "pcs",
        "current_stock": 1580,
        "safety_stock": 360,
        "reorder_point": 760,
        "max_capacity": 2200,
        "daily_usage": 52.0,
        "lead_time_days": 3,
        "unit_cost_inr": 14.0,
        "operational_criticality": "low",
        "supplier_code": "SUP-KFL",
        "alert_note": "Stock trajectory remains well above safety floor.",
        "recent_deltas": [50, 55, 48, 54, 52, 51],
    },
    {
        "slug": "brg-6306",
        "sku": "BRG-6306-ZZ",
        "name": "Shielded Ball Bearing 6306-ZZ",
        "category": "Bearings",
        "plant_zone": "Plant A · Motor Bench",
        "unit": "pcs",
        "current_stock": 245,
        "safety_stock": 50,
        "reorder_point": 115,
        "max_capacity": 320,
        "daily_usage": 8.0,
        "lead_time_days": 5,
        "unit_cost_inr": 610.0,
        "operational_criticality": "medium",
        "supplier_code": "SUP-SCB",
        "alert_note": "Healthy reserve following recent vendor receipt.",
        "recent_deltas": [7, 9, 8, 7, 8, 9],
    },
    {
        "slug": "sel-gsk-fl",
        "sku": "GSK-FLG-DN80",
        "name": "Spiral Wound Flange Gasket DN80",
        "category": "Seals & Gaskets",
        "plant_zone": "Utility Piping · Zone C",
        "unit": "pcs",
        "current_stock": 196,
        "safety_stock": 42,
        "reorder_point": 90,
        "max_capacity": 260,
        "daily_usage": 6.0,
        "lead_time_days": 5,
        "unit_cost_inr": 295.0,
        "operational_criticality": "low",
        "supplier_code": "SUP-CGS",
        "alert_note": "Stable draw rate with ample stock coverage.",
        "recent_deltas": [6, 5, 7, 6, 5, 6],
    },
    {
        "slug": "blv-a54",
        "sku": "BEL-V-A54",
        "name": "Wrapped V-Belt A54 Heavy Duty",
        "category": "Drive Belts",
        "plant_zone": "Plant B · HVAC Units",
        "unit": "pcs",
        "current_stock": 148,
        "safety_stock": 30,
        "reorder_point": 68,
        "max_capacity": 200,
        "daily_usage": 4.0,
        "lead_time_days": 5,
        "unit_cost_inr": 390.0,
        "operational_criticality": "low",
        "supplier_code": "SUP-DPD",
        "alert_note": "No shortage risk within the current planning horizon.",
        "recent_deltas": [4, 4, 3, 5, 4, 4],
    },
    {
        "slug": "flt-oil07",
        "sku": "FLT-OIL-SP07",
        "name": "Spin-On Lubricant Filter SP07",
        "category": "Filters",
        "plant_zone": "Plant A · CNC Bank",
        "unit": "pcs",
        "current_stock": 122,
        "safety_stock": 26,
        "reorder_point": 58,
        "max_capacity": 175,
        "daily_usage": 4.0,
        "lead_time_days": 6,
        "unit_cost_inr": 720.0,
        "operational_criticality": "medium",
        "supplier_code": "SUP-EFS",
        "alert_note": "On-hand units comfortably cover scheduled CNC servicing.",
        "recent_deltas": [4, 3, 5, 4, 3, 4],
    },
    {
        "slug": "brg-ucp205",
        "sku": "BRG-UCP-205",
        "name": "Pillow Block Bearing Unit UCP 205",
        "category": "Bearings",
        "plant_zone": "Packaging Line 01",
        "unit": "pcs",
        "current_stock": 112,
        "safety_stock": 28,
        "reorder_point": 60,
        "max_capacity": 160,
        "daily_usage": 3.0,
        "lead_time_days": 6,
        "unit_cost_inr": 1140.0,
        "operational_criticality": "medium",
        "supplier_code": "SUP-SCB",
        "alert_note": "Inventory balanced for planned packaging throughput.",
        "recent_deltas": [3, 3, 2, 4, 3, 3],
    },
]

SEED_PURCHASE_ORDERS = [
    {
        "po_number": "PO-2026-0412",
        "component_slug": "brg-6205",
        "quantity_ordered": 200,
        "days_ago_ordered": 3,
        "eta_days": 2,
        "status": "in_transit",
        "notes": "Expedited road freight from Jamshedpur depot.",
    },
    {
        "po_number": "PO-2026-0415",
        "component_slug": "blt-m12",
        "quantity_ordered": 1200,
        "days_ago_ordered": 2,
        "eta_days": 2,
        "status": "in_transit",
        "notes": "Partial replenishment batch dispatched.",
    },
    {
        "po_number": "PO-2026-0418",
        "component_slug": "flt-hyd10",
        "quantity_ordered": 50,
        "days_ago_ordered": 2,
        "eta_days": 5,
        "status": "ordered",
        "notes": "Vendor confirmed dispatch within 48 hours.",
    },
    {
        "po_number": "PO-2026-0421",
        "component_slug": "sel-v48",
        "quantity_ordered": 100,
        "days_ago_ordered": 1,
        "eta_days": 5,
        "status": "ordered",
        "notes": "Standard batch aligned with Press Shop cycle.",
    },
    {
        "po_number": "PO-2026-0424",
        "component_slug": "blv-htd8",
        "quantity_ordered": 60,
        "days_ago_ordered": 0,
        "eta_days": 8,
        "status": "scheduled",
        "notes": "Scheduled replenishment awaiting carrier slot.",
    },
]


def _generate_consumption_rows(
    component: InventoryComponent,
    recent_deltas: list[int],
    rng: random.Random,
    days: int = 30,
) -> list[ConsumptionRecord]:
    """Generate 30 days of synthetic daily consumption history ending on SNAPSHOT_DATE."""
    # Day 0 (SNAPSHOT_DATE) has end-of-day stock equal to current_stock.
    # For the 6 preceding days (-5..0 or -6..-1), use the exact Stage 1 deltas so the chart matches cleanly.
    deltas: list[int] = []
    older_count = days - len(recent_deltas)
    for _ in range(older_count):
        base = component.daily_usage
        jitter = rng.uniform(0.82, 1.18)
        deltas.append(max(1, int(round(base * jitter))))
    deltas.extend(recent_deltas)

    # Work backward from current_stock on SNAPSHOT_DATE to compute realistic EOD stock values.
    # Reset stock upward when it would exceed max_capacity? Clamp smoothly for synthetic history.
    eod_stocks = [0] * days
    eod_stocks[-1] = component.current_stock
    for idx in range(days - 2, -1, -1):
        prev_stock = eod_stocks[idx + 1] + deltas[idx + 1]
        if prev_stock > component.max_capacity:
            # Simulate an earlier stock receipt inside the 30-day window
            prev_stock = max(component.safety_stock + deltas[idx + 1], prev_stock - int(component.max_capacity * 0.6))
        eod_stocks[idx] = prev_stock

    shift_notes = [
        "Normal 2-shift run",
        "Routine preventive swap",
        "Peak assembly batch",
        "Standard line draw",
        None,
        None,
    ]

    rows: list[ConsumptionRecord] = []
    for idx in range(days):
        offset = idx - (days - 1)  # -(days-1) .. 0
        record_date = SNAPSHOT_DATE + timedelta(days=offset)
        note = shift_notes[rng.randrange(len(shift_notes))] if idx >= days - 10 else None
        rows.append(
            ConsumptionRecord(
                component_id=component.id,
                record_date=record_date,
                units_consumed=deltas[idx],
                stock_end_of_day=eod_stocks[idx],
                shift_note=note,
            )
        )
    return rows


# Category-based realistic supplier MOQ & pack size defaults for existing/seeded SKUs
CATEGORY_ORDER_RULES: dict[str, tuple[int, int]] = {
    "Bearings": (20, 10),
    "Bolts & Fasteners": (200, 100),
    "Seals & Gaskets": (20, 5),
    "Drive Belts": (10, 2),
    "Filters": (8, 4),
}


def apply_default_order_rules(db: Session) -> None:
    """
    Ensure existing seeded components receive realistic MOQ and pack_size values
    when migrating a Stage 2–4 SQLite database non-destructively.
    """
    components = db.query(InventoryComponent).all()
    changed = False
    for comp in components:
        default_moq, default_pack = CATEGORY_ORDER_RULES.get(comp.category, (10, 1))
        if comp.min_order_qty == 10 and comp.pack_size == 1 and (default_moq, default_pack) != (10, 1):
            comp.min_order_qty = default_moq
            comp.pack_size = default_pack
            changed = True
    if changed:
        db.commit()


def seed_database(db: Session) -> dict[str, int]:
    """Idempotently seed suppliers, 16 manufacturing components, 30-day consumption history, and incoming POs."""
    existing_count = db.query(InventoryComponent).count()
    if existing_count > 0:
        apply_default_order_rules(db)
        return {
            "suppliers": db.query(Supplier).count(),
            "components": existing_count,
            "consumption_records": db.query(ConsumptionRecord).count(),
            "purchase_orders": db.query(PurchaseOrder).count(),
        }

    rng = random.Random(17)  # Deterministic seed for reproducible synthetic history

    supplier_map: dict[str, Supplier] = {}
    for sup_data in SEED_SUPPLIERS:
        supplier = db.query(Supplier).filter_by(code=sup_data["code"]).first()
        if supplier is None:
            supplier = Supplier(**sup_data)
            db.add(supplier)
            db.flush()
        supplier_map[sup_data["code"]] = supplier

    component_map: dict[str, InventoryComponent] = {}
    for comp_data in SEED_COMPONENTS:
        supplier = supplier_map[comp_data["supplier_code"]]
        default_moq, default_pack = CATEGORY_ORDER_RULES.get(comp_data["category"], (10, 1))
        component = InventoryComponent(
            slug=comp_data["slug"],
            sku=comp_data["sku"],
            name=comp_data["name"],
            category=comp_data["category"],
            plant_zone=comp_data["plant_zone"],
            unit=comp_data["unit"],
            current_stock=comp_data["current_stock"],
            safety_stock=comp_data["safety_stock"],
            reorder_point=comp_data["reorder_point"],
            max_capacity=comp_data["max_capacity"],
            daily_usage=comp_data["daily_usage"],
            unit_cost_inr=comp_data["unit_cost_inr"],
            operational_criticality=comp_data["operational_criticality"],
            supplier_lead_time_days=comp_data["lead_time_days"],
            min_order_qty=default_moq,
            pack_size=default_pack,
            alert_note=comp_data["alert_note"],
            supplier_id=supplier.id,
        )
        db.add(component)
        db.flush()
        component_map[comp_data["slug"]] = component

        rows = _generate_consumption_rows(component, comp_data["recent_deltas"], rng, days=30)
        db.add_all(rows)

    for po_data in SEED_PURCHASE_ORDERS:
        component = component_map[po_data["component_slug"]]
        po = PurchaseOrder(
            po_number=po_data["po_number"],
            component_id=component.id,
            supplier_id=component.supplier_id,
            quantity_ordered=po_data["quantity_ordered"],
            unit_cost_inr=component.unit_cost_inr,
            order_date=SNAPSHOT_DATE - timedelta(days=po_data["days_ago_ordered"]),
            expected_arrival_date=SNAPSHOT_DATE + timedelta(days=po_data["eta_days"]),
            status=po_data["status"],
            notes=po_data["notes"],
        )
        db.add(po)

    db.commit()
    return {
        "suppliers": db.query(Supplier).count(),
        "components": db.query(InventoryComponent).count(),
        "consumption_records": db.query(ConsumptionRecord).count(),
        "purchase_orders": db.query(PurchaseOrder).count(),
    }
