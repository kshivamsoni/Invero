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
from app.seed import seed_database  # noqa: E402


@pytest.fixture()
def client(tmp_path: Path):
    test_db_path = tmp_path / "test_sim.db"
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


def test_presets_endpoint(client: TestClient):
    res = client.get("/api/simulator/presets")
    assert res.status_code == 200
    presets = res.json()
    ids = {p["id"] for p in presets}
    assert {"demand_surge", "supplier_delay", "combined_disruption"}.issubset(ids)


def test_baseline_restoration_matches_zero_deltas(client: TestClient):
    res = client.post(
        "/api/simulator/run",
        json={"demand_change_pct": 0, "supplier_delay_days": 0},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["is_baseline"] is True
    assert data["deltas"]["critical_delta"] == 0
    assert data["deltas"]["warning_delta"] == 0
    assert data["deltas"]["qty_delta"] == 0
    assert data["deltas"]["cost_delta_inr"] == 0.0
    assert all(
        r["baseline_recommended_qty"] == r["scenario_recommended_qty"]
        and r["baseline_severity"] == r["scenario_severity"]
        for r in data["comparisons"]
    )


def test_demand_surge_and_reduction(client: TestClient):
    surge = client.post(
        "/api/simulator/run",
        json={"demand_change_pct": 40, "supplier_delay_days": 0},
    ).json()
    assert surge["deltas"]["qty_delta"] > 0
    assert surge["deltas"]["cost_delta_inr"] > 0

    drop = client.post(
        "/api/simulator/run",
        json={"demand_change_pct": -40, "supplier_delay_days": 0},
    ).json()
    assert drop["deltas"]["qty_delta"] < 0
    assert drop["deltas"]["cost_delta_inr"] < 0


def test_supplier_delay_policy_for_existing_incoming_pos(client: TestClient):
    # brg-6205 has PO-2026-0412 (+200 pcs) arriving on Day 2 (Dec 30)
    with_po_delay = client.post(
        "/api/simulator/run",
        json={
            "demand_change_pct": 0,
            "supplier_delay_days": 5,
            "delay_existing_pos": True,
            "chart_component_slug": "brg-6205",
        },
    ).json()
    series_delayed = with_po_delay["chart_component"]["series"]
    base_po_days = [pt["day_offset"] for pt in series_delayed if pt["baseline_po_qty"] > 0]
    scen_po_days = [pt["day_offset"] for pt in series_delayed if pt["scenario_po_qty"] > 0]
    assert base_po_days == [2]
    assert scen_po_days == [7]  # 2 + 5 days!

    without_po_delay = client.post(
        "/api/simulator/run",
        json={
            "demand_change_pct": 0,
            "supplier_delay_days": 5,
            "delay_existing_pos": False,
            "chart_component_slug": "brg-6205",
        },
    ).json()
    series_kept = without_po_delay["chart_component"]["series"]
    assert [pt["day_offset"] for pt in series_kept if pt["baseline_po_qty"] > 0] == [2]
    assert [pt["day_offset"] for pt in series_kept if pt["scenario_po_qty"] > 0] == [2]
    brg_row = next(r for r in without_po_delay["comparisons"] if r["component_slug"] == "brg-6205")
    assert brg_row["scenario_lead_time_days"] == brg_row["baseline_lead_time_days"] + 5


def test_selected_component_scope_only_mutates_subset(client: TestClient):
    res = client.post(
        "/api/simulator/run",
        json={
            "demand_change_pct": 60,
            "supplier_delay_days": 4,
            "component_slugs": ["brg-6205"],
        },
    ).json()
    applied = [r for r in res["comparisons"] if r["scenario_applied"]]
    untouched = [r for r in res["comparisons"] if not r["scenario_applied"]]
    assert len(applied) == 1
    assert applied[0]["component_slug"] == "brg-6205"
    assert len(untouched) == 15
    assert all(
        r["baseline_recommended_qty"] == r["scenario_recommended_qty"]
        for r in untouched
    )


def test_simulation_does_not_modify_sqlite_inventory_or_pos(client: TestClient):
    before_comp = client.get("/api/components/brg-6205").json()
    before_pos = client.get("/api/purchase-orders").json()
    before_drafts = client.get("/api/reorders/drafts").json()

    run = client.post(
        "/api/simulator/run",
        json={
            "demand_change_pct": 100,
            "supplier_delay_days": 14,
            "delay_existing_pos": True,
        },
    )
    assert run.status_code == 200

    after_comp = client.get("/api/components/brg-6205").json()
    after_pos = client.get("/api/purchase-orders").json()
    after_drafts = client.get("/api/reorders/drafts").json()

    assert after_comp["current_stock"] == before_comp["current_stock"]
    assert after_comp["supplier_lead_time_days"] == before_comp["supplier_lead_time_days"]
    assert after_pos == before_pos
    assert after_drafts == before_drafts


def test_validation_bounds(client: TestClient):
    assert (
        client.post("/api/simulator/run", json={"demand_change_pct": 150}).status_code
        == 422
    )
    assert (
        client.post("/api/simulator/run", json={"supplier_delay_days": 20}).status_code
        == 422
    )
