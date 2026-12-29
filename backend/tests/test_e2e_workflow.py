import csv
import io
from pathlib import Path
import sys

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.cache import clear_forecast_cache, reset_cache_stats  # noqa: E402
from app.database import Base, ensure_sqlite_columns, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.seed import seed_database  # noqa: E402


@pytest.fixture()
def e2e_client(tmp_path: Path):
    """Isolated SQLite database for full end-to-end workflow integration testing."""
    clear_forecast_cache()
    reset_cache_stats()
    db_path = tmp_path / "e2e_inventoro.db"
    engine = create_engine(
        f"sqlite:///{db_path.as_posix()}",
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
    with TestClient(app) as client:
        yield client
    app.dependency_overrides.clear()
    clear_forecast_cache()
    reset_cache_stats()
    engine.dispose()


def test_complete_inventoro_workflow_e2e(e2e_client: TestClient):
    # 1. Health & reproducible demo dataset check
    health = e2e_client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    suppliers = e2e_client.get("/api/suppliers").json()
    assert len(suppliers) == 5

    # 2. Inventory management: list, add SKU, update stock
    comps_before = e2e_client.get("/api/components").json()
    assert len(comps_before) == 16

    new_sku_res = e2e_client.post(
        "/api/components",
        json={
            "sku": "E2E-GKT-001",
            "name": "E2E Demo High-Temp Gasket",
            "category": "Seals & Gaskets",
            "plant_zone": "Plant A · Demo Line",
            "unit": "pcs",
            "current_stock": 120,
            "safety_stock": 30,
            "reorder_point": 60,
            "max_capacity": 240,
            "daily_usage": 4.0,
            "unit_cost_inr": 450.0,
            "operational_criticality": "medium",
            "supplier_id": suppliers[0]["id"],
            "min_order_qty": 20,
            "pack_size": 5,
        },
    )
    assert new_sku_res.status_code == 201
    new_slug = new_sku_res.json()["slug"]

    # Update stock on new SKU -> cache invalidated & new stock reflected
    stock_patch = e2e_client.patch(
        f"/api/components/{new_slug}/stock",
        json={"current_stock": 90, "note": "E2E cycle count adjustment"},
    )
    assert stock_patch.status_code == 200
    assert stock_patch.json()["current_stock"] == 90

    # 3. Demand forecasting (7/14/30d + insufficient-history fallback on newly added SKU)
    for horizon in (7, 14, 30):
        fc = e2e_client.get(f"/api/forecasts/brg-6205?horizon={horizon}")
        assert fc.status_code == 200
        assert len(fc.json()["forecast"]) == horizon

    fallback_fc = e2e_client.get(f"/api/forecasts/{new_slug}?horizon=14")
    assert fallback_fc.status_code == 200
    assert fallback_fc.json()["data_sufficiency"] == "insufficient"
    assert fallback_fc.json()["selected_model_key"] == "seasonal_naive"

    comp_metrics = e2e_client.get("/api/forecasts/comparison?horizon=14")
    assert comp_metrics.status_code == 200
    assert comp_metrics.json()["total_components"] == 17

    # 4. Early warning alerts + overdue date visibility + separate "Order now" action
    summary = e2e_client.get("/api/summary").json()
    alerts_resp = e2e_client.get("/api/alerts?horizon=30").json()
    assert summary["total_components"] == alerts_resp["total_components"] == 17
    assert summary["critical_risks"] == alerts_resp["critical_count"]
    assert summary["upcoming_warnings"] == alerts_resp["warning_count"]
    assert summary["healthy_stock"] == alerts_resp["healthy_count"]

    overdue_alerts = [
        a for a in alerts_resp["alerts"] if (a["days_remaining_to_order"] or 0) < 0
    ]
    assert len(overdue_alerts) >= 1
    for overdue in overdue_alerts:
        # Calculated overdue date must remain visible (NOT masked as Dec 28)
        assert overdue["order_by_date"] != "Dec 28"
        assert overdue["order_deadline_label"].startswith("Overdue by ")
        # Separate recommended action field must explicitly say "Order now"
        assert overdue["recommended_action"] == "Order now"

    # 5. Reorder calculations & cross-page parity
    reorders = e2e_client.get("/api/reorders?review_period_days=14").json()
    assert reorders["total_estimated_cost_inr"] == summary["estimated_reorder_cost_inr"]
    assert len(reorders["recommendations"]) == len(summary["reorder_recommendations"])

    target_rec = reorders["recommendations"][0]
    summary_match = next(
        r for r in summary["reorder_recommendations"] if r["component_slug"] == target_rec["component_slug"]
    )
    assert summary_match["order_by_date"] == target_rec["order_by_date"]
    assert summary_match["order_deadline_label"] == target_rec["order_deadline_label"]
    assert summary_match["recommended_action"] == target_rec["recommended_action"]
    assert summary_match["recommended_qty"] == target_rec["recommended_qty"]
    assert summary_match["estimated_cost_inr"] == target_rec["estimated_cost_inr"]

    # 6. Draft creation & editing
    draft_create = e2e_client.post(
        "/api/reorders/drafts",
        json={
            "component_id": target_rec["component_id"],
            "draft_qty": target_rec["recommended_qty"],
            "notes": "E2E created draft",
        },
    )
    assert draft_create.status_code == 201
    draft = draft_create.json()
    assert draft["status"] == "draft"

    edited_qty = target_rec["recommended_qty"] + 20
    draft_edit = e2e_client.patch(
        f"/api/reorders/drafts/{draft['id']}",
        json={"draft_qty": edited_qty, "notes": "E2E edited quantity"},
    )
    assert draft_edit.status_code == 200
    assert draft_edit.json()["draft_qty"] == edited_qty
    assert (
        abs(
            draft_edit.json()["estimated_cost_inr"]
            - (edited_qty * draft_edit.json()["unit_cost_inr"])
        )
        < 0.01
    )

    # 7. CSV export verification
    csv_res = e2e_client.get("/api/reorders/drafts/export.csv")
    assert csv_res.status_code == 200
    rows = list(csv.DictReader(io.StringIO(csv_res.text)))
    assert len(rows) == 1
    assert rows[0]["Draft Number"] == draft["draft_number"]
    assert rows[0]["Status"] == "DRAFT - HUMAN REVIEW"
    assert int(rows[0]["Draft Qty"]) == edited_qty

    # 8. Scenario simulation (Combined disruption) must NOT mutate SQLite state
    before_brg = e2e_client.get("/api/components/brg-6205").json()
    before_pos = e2e_client.get("/api/purchase-orders").json()

    sim_combined = e2e_client.post(
        "/api/simulator/run",
        json={
            "demand_change_pct": 40,
            "supplier_delay_days": 5,
            "delay_existing_pos": True,
            "chart_component_slug": "brg-6205",
        },
    )
    assert sim_combined.status_code == 200
    sim_data = sim_combined.json()
    assert sim_data["deltas"]["cost_delta_inr"] > 0
    assert sim_data["chart_component"]["scenario_stockout_day"] is not None

    # Verify DB untouched
    assert e2e_client.get("/api/components/brg-6205").json()["current_stock"] == before_brg["current_stock"]
    assert e2e_client.get("/api/purchase-orders").json() == before_pos
    assert len(e2e_client.get("/api/reorders/drafts").json()) == 1

    # 9. Reset to baseline matches Summary / Alerts / Reorders exactly
    sim_reset = e2e_client.post(
        "/api/simulator/run",
        json={"demand_change_pct": 0, "supplier_delay_days": 0},
    ).json()
    assert sim_reset["is_baseline"] is True
    assert sim_reset["deltas"]["critical_delta"] == 0
    assert sim_reset["deltas"]["cost_delta_inr"] == 0.0
    assert sim_reset["baseline_summary"]["critical_risks"] == summary["critical_risks"]
    assert sim_reset["baseline_summary"]["total_estimated_cost_inr"] == reorders["total_estimated_cost_inr"]

    # 10. Clean up draft
    del_res = e2e_client.delete(f"/api/reorders/drafts/{draft['id']}")
    assert del_res.status_code == 204
    assert e2e_client.get("/api/reorders/drafts").json() == []
