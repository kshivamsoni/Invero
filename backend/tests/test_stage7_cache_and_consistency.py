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

from app.cache import clear_forecast_cache, get_cache_stats, reset_cache_stats  # noqa: E402
from app.database import Base, ensure_sqlite_columns, get_db  # noqa: E402
from app.forecasting import generate_component_forecast  # noqa: E402
from app.main import app  # noqa: E402
from app.models import ConsumptionRecord, InventoryComponent, PurchaseOrder  # noqa: E402
from app.seed import seed_database  # noqa: E402
from app.services import SNAPSHOT_DATE  # noqa: E402


@pytest.fixture()
def env(tmp_path: Path):
    clear_forecast_cache()
    reset_cache_stats()
    test_db_path = tmp_path / "test_stage7.db"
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
    with TestClient(app) as client:
        yield client, TestingSessionLocal
    app.dependency_overrides.clear()
    clear_forecast_cache()
    reset_cache_stats()
    engine.dispose()


def test_forecast_cache_hit_and_stock_mutation_invalidation(env):
    client, _ = env
    reset_cache_stats()

    first = client.get("/api/forecasts/brg-6205?horizon=30")
    assert first.status_code == 200
    stats_after_first = get_cache_stats()
    assert stats_after_first["misses"] == 1
    assert stats_after_first["hits"] == 0

    second = client.get("/api/forecasts/brg-6205?horizon=30")
    assert second.status_code == 200
    stats_after_second = get_cache_stats()
    assert stats_after_second["hits"] == 1
    assert stats_after_second["misses"] == 1

    # Mutate stock -> cache must invalidate explicitly and serve updated stock immediately
    patch = client.patch("/api/components/brg-6205/stock", json={"current_stock": 500})
    assert patch.status_code == 200

    third = client.get("/api/forecasts/brg-6205?horizon=30")
    assert third.status_code == 200
    assert third.json()["current_stock"] == 500
    stats_after_third = get_cache_stats()
    assert stats_after_third["invalidations"] >= 1
    assert stats_after_third["misses"] == 2


def test_cache_signature_invalidates_on_consumption_and_po_changes(env):
    _, SessionLocal = env
    db = SessionLocal()
    try:
        comp = db.query(InventoryComponent).filter_by(slug="brg-6205").first()
        assert comp is not None
        reset_cache_stats()

        # Populate cache
        generate_component_forecast(
            comp, list(comp.consumption_records), list(comp.purchase_orders), horizon=30
        )
        assert get_cache_stats()["misses"] == 1

        # Add a consumption row -> signature changes -> cache misses and recomputes
        extra_rec = ConsumptionRecord(
            component_id=comp.id,
            record_date=SNAPSHOT_DATE + timedelta(days=1),
            units_consumed=25,
            stock_end_of_day=max(0, comp.current_stock - 25),
        )
        db.add(extra_rec)
        db.commit()
        db.refresh(comp)

        updated = generate_component_forecast(
            comp, list(comp.consumption_records), list(comp.purchase_orders), horizon=30
        )
        assert updated["history_days"] == 31
        assert get_cache_stats()["misses"] == 2

        # Add an incoming PO -> signature changes -> cache misses and includes new PO
        extra_po = PurchaseOrder(
            po_number="PO-CACHE-TEST",
            component_id=comp.id,
            supplier_id=comp.supplier_id,
            quantity_ordered=150,
            unit_cost_inr=comp.unit_cost_inr,
            order_date=SNAPSHOT_DATE,
            expected_arrival_date=SNAPSHOT_DATE + timedelta(days=4),
            status="ordered",
        )
        db.add(extra_po)
        db.commit()
        db.refresh(comp)

        with_po = generate_component_forecast(
            comp, list(comp.consumption_records), list(comp.purchase_orders), horizon=30
        )
        assert any(o["po_number"] == "PO-CACHE-TEST" for o in with_po["incoming_orders_in_horizon"])
        assert get_cache_stats()["misses"] == 3
    finally:
        db.close()


def test_simulator_reuses_cached_baseline_forecasts_without_retraining(env):
    client, _ = env
    # Warm cache once via baseline summary
    assert client.get("/api/summary").status_code == 200
    stats_warm = get_cache_stats()
    warm_misses = stats_warm["misses"]
    assert warm_misses == 16

    # Run multiple extreme scenarios — ZERO additional cache misses (no RF retraining!)
    for body in (
        {"demand_change_pct": 40, "supplier_delay_days": 0},
        {"demand_change_pct": 0, "supplier_delay_days": 14, "delay_existing_pos": True},
        {"demand_change_pct": -30, "supplier_delay_days": 5, "delay_existing_pos": False},
    ):
        res = client.post("/api/simulator/run", json=body)
        assert res.status_code == 200

    stats_after = get_cache_stats()
    assert stats_after["misses"] == warm_misses
    assert stats_after["hits"] >= stats_warm["hits"] + 48


def test_cross_page_baseline_consistency_and_overdue_deadlines(env):
    client, _ = env
    summary = client.get("/api/summary").json()
    alerts = client.get("/api/alerts?horizon=30").json()
    reorders = client.get("/api/reorders?review_period_days=14").json()
    sim = client.post(
        "/api/simulator/run",
        json={"demand_change_pct": 0, "supplier_delay_days": 0},
    ).json()

    # Exact fleet count parity across Summary, Alerts, and Simulator Baseline
    assert summary["critical_risks"] == alerts["critical_count"] == sim["baseline_summary"]["critical_risks"]
    assert summary["upcoming_warnings"] == alerts["warning_count"] == sim["baseline_summary"]["warning_risks"]
    assert summary["healthy_stock"] == alerts["healthy_count"] == sim["baseline_summary"]["healthy_count"]

    # Exact recommended order cost parity across Summary, Reorders, and Simulator Baseline
    assert summary["estimated_reorder_cost_inr"] == reorders["total_estimated_cost_inr"]
    assert reorders["total_estimated_cost_inr"] == sim["baseline_summary"]["total_estimated_cost_inr"]

    # Exact per-SKU severity & overdue deadline parity across all 4 endpoints
    alerts_by_slug = {a["component_slug"]: a for a in alerts["alerts"]}
    reorders_by_slug = {r["component_slug"]: r for r in reorders["recommendations"]}
    sim_by_slug = {c["component_slug"]: c for c in sim["comparisons"]}

    for s_alert in summary["alerts"]:
        slug = s_alert["component_slug"]
        a_row = alerts_by_slug[slug]
        sim_row = sim_by_slug[slug]
        assert s_alert["severity"] == a_row["severity"] == sim_row["baseline_severity"]
        assert s_alert["order_by_date"] == a_row["order_by_date"] == sim_row["baseline_order_by_date"]
        assert s_alert["order_deadline_label"] == a_row["order_deadline_label"] == sim_row["baseline_order_deadline"]

    for s_rec in summary["reorder_recommendations"]:
        slug = s_rec["component_slug"]
        r_row = reorders_by_slug[slug]
        sim_row = sim_by_slug[slug]
        assert s_rec["recommended_qty"] == r_row["recommended_qty"] == sim_row["baseline_recommended_qty"]
        assert s_rec["estimated_cost_inr"] == r_row["estimated_cost_inr"] == sim_row["baseline_estimated_cost_inr"]
        assert s_rec["order_deadline_label"] == r_row["order_deadline_label"] == sim_row["baseline_order_deadline"]
