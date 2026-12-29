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
from app.seed import seed_database  # noqa: E402


@pytest.fixture()
def client(tmp_path: Path):
    test_db_path = tmp_path / "test_inventoro.db"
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


def test_health_endpoint(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_summary_matches_seeded_counts(client: TestClient):
    res = client.get("/api/summary")
    assert res.status_code == 200
    data = res.json()
    assert data["total_components"] == 16
    assert (
        data["critical_risks"] + data["upcoming_warnings"] + data["healthy_stock"] == 16
    )
    assert data["incoming_orders_count"] == 5
    assert len(data["alerts"]) == data["critical_risks"] + data["upcoming_warnings"]
    assert len(data["reorder_recommendations"]) >= 0
    assert all(r["recommended_qty"] > 0 for r in data["reorder_recommendations"])


def test_list_and_filter_components(client: TestClient):
    all_res = client.get("/api/components")
    assert all_res.status_code == 200
    items = all_res.json()
    assert len(items) == 16

    critical_res = client.get("/api/components?status=critical")
    assert critical_res.status_code == 200
    assert len(critical_res.json()) == 4

    bearings_res = client.get("/api/components?category=Bearings")
    assert bearings_res.status_code == 200
    assert all(c["category"] == "Bearings" for c in bearings_res.json())


def test_get_component_detail_by_slug_and_404(client: TestClient):
    res = client.get("/api/components/brg-6205")
    assert res.status_code == 200
    detail = res.json()
    assert detail["sku"] == "BRG-6205-2RS"
    assert detail["operational_criticality"] == "high"
    assert detail["supplier"]["name"] == "SteelCity Bearings Co."
    assert detail["incoming_quantity"] == 200

    missing = client.get("/api/components/does-not-exist")
    assert missing.status_code == 404


def test_create_component_and_duplicate_sku_conflict(client: TestClient):
    suppliers = client.get("/api/suppliers").json()
    supplier_id = suppliers[0]["id"]

    payload = {
        "sku": "CPL-FLX-110",
        "name": "Flexible Jaw Coupling 110mm",
        "category": "Couplings",
        "plant_zone": "Plant A · Line 05",
        "unit": "pcs",
        "current_stock": 48,
        "safety_stock": 10,
        "reorder_point": 20,
        "max_capacity": 60,
        "daily_usage": 2.0,
        "unit_cost_inr": 890.0,
        "operational_criticality": "medium",
        "supplier_id": supplier_id,
    }

    created = client.post("/api/components", json=payload)
    assert created.status_code == 201
    created_data = created.json()
    assert created_data["sku"] == "CPL-FLX-110"
    assert created_data["status"] == "healthy"

    # Confirm summary reflects the new component
    summary = client.get("/api/summary").json()
    assert summary["total_components"] == 17

    # Duplicate SKU should return 409 Conflict
    dup = client.post("/api/components", json=payload)
    assert dup.status_code == 409


def test_update_stock_recalculates_status(client: TestClient):
    # Initially critical (84 pcs, daily_usage 14, lead time 5)
    before = client.get("/api/components/brg-6205").json()
    assert before["status"] == "critical"
    before_summary = client.get("/api/summary").json()

    # Replenish stock to healthy level
    patch = client.patch(
        "/api/components/brg-6205/stock",
        json={"current_stock": 600, "note": "Received urgent delivery"},
    )
    assert patch.status_code == 200
    after = patch.json()
    assert after["current_stock"] == 600
    assert after["status"] == "healthy"

    summary = client.get("/api/summary").json()
    assert summary["healthy_stock"] == before_summary["healthy_stock"] + 1

    # Negative stock delta should be rejected
    bad = client.patch("/api/components/brg-6205/stock", json={"delta": -9999})
    assert bad.status_code == 422


def test_consumption_history_endpoint(client: TestClient):
    res = client.get("/api/components/brg-6205/consumption?days=10")
    assert res.status_code == 200
    data = res.json()
    assert data["sku"] == "BRG-6205-2RS"
    assert len(data["records"]) == 10
    assert data["records"][-1]["record_date"] == "2026-12-28"
    assert data["records"][-1]["stock_end_of_day"] == 84


def test_purchase_orders_endpoint(client: TestClient):
    all_pos = client.get("/api/purchase-orders")
    assert all_pos.status_code == 200
    orders = all_pos.json()
    assert len(orders) == 5

    transit = client.get("/api/purchase-orders?status=in_transit")
    assert transit.status_code == 200
    assert all(po["status"] == "in_transit" for po in transit.json())

    by_comp = client.get("/api/purchase-orders?component_id=brg-6205")
    assert by_comp.status_code == 200
    assert len(by_comp.json()) == 1
    assert by_comp.json()[0]["po_number"] == "PO-2026-0412"
