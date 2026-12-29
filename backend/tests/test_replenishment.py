from datetime import timedelta
from pathlib import Path
import sys

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.database import Base, ensure_sqlite_columns, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models import InventoryComponent, PurchaseOrder, Supplier  # noqa: E402
from app.replenishment import (  # noqa: E402
    apply_moq_and_pack_rounding,
    calculate_replenishment_plan,
)
from app.seed import seed_database  # noqa: E402
from app.services import SNAPSHOT_DATE  # noqa: E402


def _make_component(
    *,
    current_stock: int,
    safety_stock: int = 20,
    lead_time_days: int = 5,
    min_order_qty: int = 10,
    pack_size: int = 1,
    unit_cost_inr: float = 100.0,
    pos: list[PurchaseOrder] | None = None,
) -> InventoryComponent:
    supplier = Supplier(
        id=1,
        code="SUP-R",
        name="Replenish Test Vendor",
        lead_time_days=lead_time_days,
        location="Jamshedpur",
        contact_email="vendor@example.com",
    )
    comp = InventoryComponent(
        id=77,
        slug="rep-test",
        sku="REP-TST-01",
        name="Replenishment Test Bearing",
        category="Bearings",
        plant_zone="Plant A",
        unit="pcs",
        current_stock=current_stock,
        safety_stock=safety_stock,
        reorder_point=safety_stock + 20,
        max_capacity=400,
        daily_usage=10.0,
        unit_cost_inr=unit_cost_inr,
        operational_criticality="high",
        supplier_lead_time_days=lead_time_days,
        min_order_qty=min_order_qty,
        pack_size=pack_size,
        supplier_id=1,
        supplier=supplier,
    )
    comp.purchase_orders = pos or []
    comp.consumption_records = []
    return comp


def _make_forecast(daily_demand: float, horizon: int = 30) -> dict:
    return {
        "snapshot_date": SNAPSHOT_DATE,
        "horizon": horizon,
        "selected_model": "Seasonal Naive",
        "data_sufficiency": "sufficient",
        "history_days": 30,
        "average_daily_demand": daily_demand,
        "forecast": [
            {
                "date": SNAPSHOT_DATE + timedelta(days=i),
                "day_offset": i,
                "predicted_demand": daily_demand,
            }
            for i in range(1, horizon + 1)
        ],
    }


def _make_risk(stockout_day: int | None = None, delayed_po: bool = False) -> dict:
    return {
        "operational_criticality": "high",
        "severity": "critical" if stockout_day is not None else "warning",
        "risk_flags": [],
        "latest_safe_order_date": SNAPSHOT_DATE + timedelta(days=2),
        "order_by_date": (SNAPSHOT_DATE + timedelta(days=2)).strftime("%b %d"),
        "order_deadline_label": "Order in 2 days",
        "days_remaining_to_order": 2,
        "projected_stockout_date": (
            SNAPSHOT_DATE + timedelta(days=stockout_day) if stockout_day else None
        ),
        "safety_breach_date": SNAPSHOT_DATE + timedelta(days=5),
        "standard_delivery_in_time": True,
        "delayed_po_after_shortage": delayed_po,
    }


@pytest.fixture()
def client(tmp_path: Path):
    test_db_path = tmp_path / "test_reorders.db"
    engine = create_engine(
        f"sqlite:///{test_db_path.as_posix()}",
        connect_args={"check_same_thread": False},
        future=True,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)

    Base.metadata.create_all(bind=engine)
    ensure_sqlite_columns(engine)
    seed_session = TestingSessionLocal()
    try:
        seed_database(seed_session)
    finally:
        seed_session.close()

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    engine.dispose()


def test_moq_and_pack_size_rounding():
    assert apply_moq_and_pack_rounding(0, 20, 10) == 0
    assert apply_moq_and_pack_rounding(-5, 20, 10) == 0
    # Shortfall 7 < MOQ 20 -> 20
    assert apply_moq_and_pack_rounding(7, 20, 10) == 20
    # Shortfall 23 > MOQ 20, pack 10 -> rounds up to 30
    assert apply_moq_and_pack_rounding(23, 20, 10) == 30
    # MOQ 15 with pack size 12 -> rounds MOQ up to next pack multiple 24
    assert apply_moq_and_pack_rounding(5, 15, 12) == 24
    # Exact multiple stays exact
    assert apply_moq_and_pack_rounding(40, 20, 10) == 40


def test_quantity_calculation_with_moq_and_pack():
    # Lead time 5d + review 14d = 19d -> demand = 190
    # Safety = 30 -> target = 220. Current stock = 100 -> raw shortfall = 120
    # Pack size 25 -> rounds up to 125!
    comp = _make_component(
        current_stock=100,
        safety_stock=30,
        lead_time_days=5,
        min_order_qty=50,
        pack_size=25,
        unit_cost_inr=200.0,
    )
    plan = calculate_replenishment_plan(
        comp,
        review_period_days=14,
        forecast_result=_make_forecast(10.0),
        risk_result=_make_risk(),
    )
    assert plan["demand_lead_time"] == 50.0
    assert plan["demand_review_period"] == 140.0
    assert plan["total_coverage_demand"] == 190.0
    assert plan["target_stock_level"] == 220.0
    assert plan["raw_shortfall"] == 120.0
    assert plan["recommended_qty"] == 125
    assert plan["estimated_cost_inr"] == 25000.0
    # Projected stock after consuming 190 from (100 + 125) = 35
    assert plan["projected_stock_after"] == 35


def test_incoming_po_in_window_avoids_duplicate_recommendation():
    # Coverage window = 5d lead + 14d review = 19d -> target 190 + 20 = 210.
    # On hand 60 + timely PO (+180 on Day 4) = 240 >= 210 -> NO duplicate recommendation!
    timely_po = PurchaseOrder(
        id=1,
        po_number="PO-COV-01",
        component_id=77,
        supplier_id=1,
        quantity_ordered=180,
        unit_cost_inr=100.0,
        order_date=SNAPSHOT_DATE,
        expected_arrival_date=SNAPSHOT_DATE + timedelta(days=4),
        status="in_transit",
    )
    comp = _make_component(current_stock=60, safety_stock=20, lead_time_days=5, pos=[timely_po])
    plan = calculate_replenishment_plan(
        comp,
        review_period_days=14,
        forecast_result=_make_forecast(10.0),
        risk_result=_make_risk(),
    )
    assert plan["incoming_covered_qty"] == 180
    assert plan["recommended_qty"] == 0
    assert plan["covered_by_incoming"] is True
    assert plan["needs_order"] is False
    assert "no duplicate order" in plan["explanation"].lower()


def test_incoming_po_after_coverage_window_is_excluded():
    # Coverage window = 19d. PO arrives Day 25 -> MUST NOT cover current cycle!
    late_po = PurchaseOrder(
        id=2,
        po_number="PO-LATE-COV",
        component_id=77,
        supplier_id=1,
        quantity_ordered=300,
        unit_cost_inr=100.0,
        order_date=SNAPSHOT_DATE,
        expected_arrival_date=SNAPSHOT_DATE + timedelta(days=25),
        status="scheduled",
    )
    comp = _make_component(
        current_stock=60,
        safety_stock=20,
        lead_time_days=5,
        min_order_qty=10,
        pack_size=10,
        pos=[late_po],
    )
    plan = calculate_replenishment_plan(
        comp,
        review_period_days=14,
        forecast_result=_make_forecast(10.0),
        risk_result=_make_risk(stockout_day=6, delayed_po=True),
    )
    assert plan["incoming_covered_qty"] == 0
    assert plan["excluded_late_incoming_qty"] == 300
    assert plan["raw_shortfall"] == 150.0
    assert plan["recommended_qty"] == 150
    assert "PO-LATE-COV" in plan["explanation"]


def test_draft_lifecycle_and_csv_export(client: TestClient):
    # Fetch reorder planner
    plan_res = client.get("/api/reorders?review_period_days=14")
    assert plan_res.status_code == 200
    plan_data = plan_res.json()
    assert len(plan_data["recommendations"]) > 0

    item = plan_data["recommendations"][0]
    comp_id = item["component_id"]
    target_qty = item["recommended_qty"]

    # Create a draft in SQLite
    create_res = client.post(
        "/api/reorders/drafts",
        json={
            "component_id": comp_id,
            "draft_qty": target_qty,
            "notes": "Initial review batch",
        },
    )
    assert create_res.status_code == 201
    draft = create_res.json()
    assert draft["status"] == "draft"
    assert draft["draft_number"].startswith("DRF-2026-")
    assert draft["draft_qty"] == target_qty

    draft_id = draft["id"]

    # Edit draft quantity and verify cost recalculates server-side
    new_qty = target_qty + 50
    patch_res = client.patch(
        f"/api/reorders/drafts/{draft_id}",
        json={"draft_qty": new_qty, "notes": "Adjusted after vendor call"},
    )
    assert patch_res.status_code == 200
    updated = patch_res.json()
    assert updated["draft_qty"] == new_qty
    assert abs(updated["estimated_cost_inr"] - (new_qty * updated["unit_cost_inr"])) < 0.01
    assert updated["notes"] == "Adjusted after vendor call"

    # List drafts
    list_res = client.get("/api/reorders/drafts")
    assert list_res.status_code == 200
    assert len(list_res.json()) == 1

    # Export CSV
    csv_res = client.get("/api/reorders/drafts/export.csv")
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res.headers["content-type"]
    assert "inventoro-purchase-drafts.csv" in csv_res.headers["content-disposition"]
    body = csv_res.text
    assert "DRAFT - HUMAN REVIEW" in body
    assert draft["draft_number"] in body
    assert str(new_qty) in body

    # Delete draft
    del_res = client.delete(f"/api/reorders/drafts/{draft_id}")
    assert del_res.status_code == 204
    assert client.get("/api/reorders/drafts").json() == []
