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

from app.database import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models import InventoryComponent, PurchaseOrder, Supplier  # noqa: E402
from app.risk_engine import evaluate_component_risk  # noqa: E402
from app.seed import seed_database  # noqa: E402
from app.services import SNAPSHOT_DATE  # noqa: E402


def _make_component(
    *,
    current_stock: int,
    safety_stock: int = 20,
    reorder_point: int = 50,
    max_capacity: int = 200,
    lead_time_days: int = 5,
    criticality: str = "medium",
    pos: list[PurchaseOrder] | None = None,
) -> InventoryComponent:
    supplier = Supplier(
        id=1,
        code="SUP-TEST",
        name="Test Industrial Supply",
        lead_time_days=lead_time_days,
        location="Jamshedpur",
        contact_email="test@example.com",
    )
    comp = InventoryComponent(
        id=99,
        slug="test-sku",
        sku="TST-RISK-01",
        name="Test Risk Component",
        category="Bearings",
        plant_zone="Plant A",
        unit="pcs",
        current_stock=current_stock,
        safety_stock=safety_stock,
        reorder_point=reorder_point,
        max_capacity=max_capacity,
        daily_usage=10.0,
        unit_cost_inr=250.0,
        operational_criticality=criticality,
        supplier_lead_time_days=lead_time_days,
        supplier_id=1,
        supplier=supplier,
    )
    comp.purchase_orders = pos or []
    comp.consumption_records = []
    return comp


def _make_forecast(daily_demand: float, days: int = 30, sufficiency: str = "sufficient") -> dict:
    return {
        "snapshot_date": SNAPSHOT_DATE,
        "horizon": days,
        "selected_model": "Seasonal Naive",
        "data_sufficiency": sufficiency,
        "history_days": 30 if sufficiency == "sufficient" else 2,
        "average_daily_demand": daily_demand,
        "forecast": [
            {
                "date": SNAPSHOT_DATE + timedelta(days=i),
                "day_offset": i,
                "predicted_demand": daily_demand,
            }
            for i in range(1, days + 1)
        ],
    }


@pytest.fixture()
def client(tmp_path: Path):
    test_db_path = tmp_path / "test_risk.db"
    engine = create_engine(
        f"sqlite:///{test_db_path.as_posix()}",
        connect_args={"check_same_thread": False},
        future=True,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)

    Base.metadata.create_all(bind=engine)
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


def test_critical_unpreventable_shortage():
    # Stock 25, demand 10/day -> stockout Day 3 (< 5-day lead time)
    comp = _make_component(current_stock=25, safety_stock=10, lead_time_days=5)
    result = evaluate_component_risk(comp, horizon=30, forecast_result=_make_forecast(10.0))

    assert result["severity"] == "critical"
    assert result["projected_stockout_day"] == 3
    assert result["projected_stockout_date"] == SNAPSHOT_DATE + timedelta(days=3)
    assert result["safety_breach_day"] == 2
    assert result["standard_delivery_in_time"] is False
    assert "unpreventable_shortage" in result["risk_flags"]
    assert result["days_remaining_to_order"] < 0


def test_warning_approaching_latest_safe_order_date():
    # Stock 100, safety 20, demand 10/day -> safety breach Day 8
    # Lead time 4 -> latest safe order date Day 4 (4 days remaining)
    # High criticality buffer is 7d -> 4 <= 7 -> warning (and delivery IS in time)
    comp = _make_component(
        current_stock=100,
        safety_stock=20,
        reorder_point=60,
        lead_time_days=4,
        criticality="high",
    )
    result = evaluate_component_risk(comp, horizon=30, forecast_result=_make_forecast(10.0))

    assert result["severity"] == "warning"
    assert result["safety_breach_day"] == 8
    assert result["days_remaining_to_order"] == 4
    assert result["latest_safe_order_date"] == SNAPSHOT_DATE + timedelta(days=4)
    assert result["standard_delivery_in_time"] is True
    assert result["delayed_po_after_shortage"] is False


def test_healthy_sufficient_coverage():
    # Stock 400, safety 20, demand 10/day -> no safety breach or stockout in 30d
    comp = _make_component(
        current_stock=400,
        safety_stock=20,
        reorder_point=80,
        max_capacity=500,
        lead_time_days=5,
        criticality="medium",
    )
    result = evaluate_component_risk(comp, horizon=30, forecast_result=_make_forecast(10.0))

    assert result["severity"] == "healthy"
    assert result["projected_stockout_day"] is None
    assert result["safety_breach_day"] is None
    assert result["days_remaining_to_order"] is None
    assert result["standard_delivery_in_time"] is True
    assert result["recommended_order_qty"] == 0


def test_incoming_delivery_in_time_prevents_shortage():
    # Without PO: stock 35, demand 10/day -> stockout on Day 4.
    # PO of +350 arrives on Day 2 -> balance Day 2 = 365 -> no stockout or safety breach in 30d!
    timely_po = PurchaseOrder(
        id=1,
        po_number="PO-TIMELY-01",
        component_id=99,
        supplier_id=1,
        quantity_ordered=350,
        unit_cost_inr=250.0,
        order_date=SNAPSHOT_DATE - timedelta(days=2),
        expected_arrival_date=SNAPSHOT_DATE + timedelta(days=2),
        status="in_transit",
    )
    comp = _make_component(
        current_stock=35,
        safety_stock=15,
        reorder_point=30,
        max_capacity=500,
        lead_time_days=5,
        pos=[timely_po],
    )
    result = evaluate_component_risk(comp, horizon=30, forecast_result=_make_forecast(10.0))

    assert result["projected_stockout_day"] is None
    assert result["delayed_po_after_shortage"] is False
    assert result["standard_delivery_in_time"] is True
    assert len(result["incoming_orders"]) == 1
    assert result["incoming_orders"][0]["arrives_after_stockout"] is False


def test_delayed_delivery_does_not_erase_earlier_shortage():
    # Stock 25, demand 10/day -> stockout Day 3!
    # Huge PO of +500 arrives on Day 6 (AFTER Day 3 stockout!)
    # Risk engine MUST STILL report stockout on Day 3 and flag delayed_po_after_shortage.
    delayed_po = PurchaseOrder(
        id=2,
        po_number="PO-LATE-01",
        component_id=99,
        supplier_id=1,
        quantity_ordered=500,
        unit_cost_inr=250.0,
        order_date=SNAPSHOT_DATE,
        expected_arrival_date=SNAPSHOT_DATE + timedelta(days=6),
        status="ordered",
    )
    comp = _make_component(
        current_stock=25,
        safety_stock=10,
        lead_time_days=5,
        pos=[delayed_po],
    )
    result = evaluate_component_risk(comp, horizon=30, forecast_result=_make_forecast(10.0))

    assert result["severity"] == "critical"
    assert result["projected_stockout_day"] == 3
    assert result["delayed_po_after_shortage"] is True
    assert result["standard_delivery_in_time"] is False
    assert "delayed_po_after_shortage" in result["risk_flags"]
    assert "PO-LATE-01" in result["explanation"]
    assert result["incoming_orders"][0]["arrives_after_stockout"] is True


def test_zero_demand_and_insufficient_history():
    # Zero demand with healthy buffer
    comp_ok = _make_component(current_stock=100, safety_stock=20, reorder_point=40)
    res_ok = evaluate_component_risk(
        comp_ok, horizon=30, forecast_result=_make_forecast(0.0, sufficiency="insufficient")
    )
    assert res_ok["severity"] == "healthy"
    assert res_ok["projected_stockout_day"] is None
    assert "zero_demand" in res_ok["risk_flags"]
    assert "limited_history" in res_ok["risk_flags"]

    # Zero demand while already at/below safety stock
    comp_low = _make_component(current_stock=15, safety_stock=20, reorder_point=40)
    res_low = evaluate_component_risk(comp_low, horizon=30, forecast_result=_make_forecast(0.0))
    assert res_low["safety_breach_day"] == 0
    assert res_low["projected_stockout_day"] is None
    assert "zero_demand" in res_low["risk_flags"]


def test_alerts_api_matches_summary_and_supports_filters(client: TestClient):
    alerts_res = client.get("/api/alerts")
    assert alerts_res.status_code == 200
    alerts_data = alerts_res.json()

    summary_res = client.get("/api/summary")
    assert summary_res.status_code == 200
    summary_data = summary_res.json()

    assert alerts_data["total_components"] == summary_data["total_components"] == 16
    assert alerts_data["critical_count"] == summary_data["critical_risks"]
    assert alerts_data["warning_count"] == summary_data["upcoming_warnings"]
    assert alerts_data["healthy_count"] == summary_data["healthy_stock"]
    assert len(alerts_data["thresholds"]["rules"]) == 3

    # Severity filter
    crit_res = client.get("/api/alerts?severity=critical")
    assert crit_res.status_code == 200
    assert all(a["severity"] == "critical" for a in crit_res.json()["alerts"])

    # Search filter
    search_res = client.get("/api/alerts?search=BRG-6205")
    assert search_res.status_code == 200
    assert len(search_res.json()["alerts"]) == 1
    assert search_res.json()["alerts"][0]["sku"] == "BRG-6205-2RS"

    # Detail endpoint includes daily_simulation
    detail_res = client.get("/api/alerts/brg-6205")
    assert detail_res.status_code == 200
    detail = detail_res.json()
    assert detail["sku"] == "BRG-6205-2RS"
    assert len(detail["daily_simulation"]) == 30

    # Unknown component -> 404
    assert client.get("/api/alerts/NO-SUCH-PART").status_code == 404
