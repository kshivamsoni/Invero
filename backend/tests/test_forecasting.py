from datetime import date, timedelta
from pathlib import Path
import sys

from fastapi.testclient import TestClient
import pandas as pd
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.database import Base, get_db  # noqa: E402
from app.forecasting import (  # noqa: E402
    build_feature_frame,
    generate_component_forecast,
    project_daily_stock_balance,
)
from app.main import app  # noqa: E402
from app.models import ConsumptionRecord, InventoryComponent, PurchaseOrder, Supplier  # noqa: E402
from app.seed import seed_database  # noqa: E402
from app.services import SNAPSHOT_DATE  # noqa: E402


@pytest.fixture()
def test_env(tmp_path: Path):
    test_db_path = tmp_path / "test_forecast.db"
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
    with TestClient(app) as client:
        yield client, TestingSessionLocal
    app.dependency_overrides.clear()
    engine.dispose()


def test_causal_features_have_no_future_data_leakage():
    dates = [SNAPSHOT_DATE - timedelta(days=29 - i) for i in range(30)]
    base_values = [10 + (i % 7) for i in range(30)]

    df_original = pd.DataFrame({"record_date": dates, "units_consumed": base_values})
    df_mutated = df_original.copy()
    # Dramatically alter the last 5 holdout days
    df_mutated.loc[25:, "units_consumed"] = 9999

    feat_orig = build_feature_frame(df_original)
    feat_mut = build_feature_frame(df_mutated)

    # All rows strictly before index 26 must be completely unaffected by mutating 25..29
    cols = ["lag_1", "lag_7", "rolling_mean_7", "rolling_mean_14", "day_of_week", "trend"]
    pd.testing.assert_frame_equal(
        feat_orig.loc[:25, cols],
        feat_mut.loc[:25, cols],
    )


def test_forecast_horizons_7_14_30(test_env):
    client, _ = test_env
    for horizon in (7, 14, 30):
        res = client.get(f"/api/forecasts/brg-6205?horizon={horizon}")
        assert res.status_code == 200
        data = res.json()
        assert data["horizon"] == horizon
        assert len(data["forecast"]) == horizon
        assert len(data["stock_projection"]) == horizon
        assert data["data_sufficiency"] == "sufficient"
        assert data["selected_model_key"] in ("seasonal_naive", "random_forest")
        assert data["holdout_days"] >= 4
        assert data["train_days"] >= 6

        # Both models evaluated with non-negative MAE/RMSE
        metrics_by_key = {m["key"]: m for m in data["model_metrics"]}
        assert metrics_by_key["seasonal_naive"]["mae"] >= 0
        assert metrics_by_key["seasonal_naive"]["rmse"] >= 0
        assert metrics_by_key["random_forest"]["mae"] >= 0
        assert metrics_by_key["random_forest"]["rmse"] >= 0

        # Non-negative predictions and consistent totals
        preds = [pt["predicted_demand"] for pt in data["forecast"]]
        assert all(p >= 0 for p in preds)
        assert abs(sum(preds) - data["total_predicted_demand"]) <= 0.25

        # Chronological holdout dates must be strictly increasing and end at snapshot_date
        holdout_dates = [h["date"] for h in data["holdout_comparison"]]
        assert holdout_dates == sorted(holdout_dates)
        assert holdout_dates[-1] == str(SNAPSHOT_DATE)


def test_forecast_by_sku_and_invalid_inputs(test_env):
    client, _ = test_env
    by_sku = client.get("/api/forecasts/BRG-6205-2RS?horizon=7")
    assert by_sku.status_code == 200
    assert by_sku.json()["slug"] == "brg-6205"

    bad_horizon = client.get("/api/forecasts/brg-6205?horizon=10")
    assert bad_horizon.status_code == 422

    missing = client.get("/api/forecasts/UNKNOWN-SKU?horizon=14")
    assert missing.status_code == 404


def test_model_comparison_endpoint(test_env):
    client, _ = test_env
    res = client.get("/api/forecasts/comparison?horizon=14")
    assert res.status_code == 200
    data = res.json()
    assert data["horizon"] == 14
    assert data["total_components"] == 16
    assert (
        data["random_forest_selected_count"] + data["seasonal_naive_selected_count"] == 16
    )
    assert len(data["components"]) == 16
    assert data["avg_seasonal_naive_mae"] is not None
    assert data["avg_random_forest_mae"] is not None


def test_stock_projection_applies_incoming_po_on_arrival_date():
    supplier = Supplier(
        id=1,
        code="SUP-T",
        name="Test Vendor",
        lead_time_days=3,
        location="Test",
        contact_email="test@example.com",
    )
    component = InventoryComponent(
        id=1,
        slug="test-part",
        sku="TST-001",
        name="Test Bearing",
        category="Bearings",
        plant_zone="Plant A",
        unit="pcs",
        current_stock=30,
        safety_stock=10,
        reorder_point=20,
        max_capacity=150,
        daily_usage=10.0,
        unit_cost_inr=100.0,
        operational_criticality="high",
        supplier_lead_time_days=3,
        supplier_id=1,
        supplier=supplier,
    )

    forecast_dates = [SNAPSHOT_DATE + timedelta(days=i) for i in range(1, 8)]
    demand = [10.0] * 7

    # Without PO: 30 -> 20 -> 10 -> 0 (stockout on Day 3)
    rows_no_po, stockout_no_po, _, _ = project_daily_stock_balance(
        component, forecast_dates, demand, []
    )
    assert stockout_no_po == 3
    assert rows_no_po[2]["projected_stock"] == 0

    # With PO of +50 arriving on Day 2: 30 -> 20 -> (20+50-10)=60 -> 50 -> 40 -> 30 -> 20 -> 10
    po = PurchaseOrder(
        id=1,
        po_number="PO-TEST-01",
        component_id=1,
        supplier_id=1,
        quantity_ordered=50,
        unit_cost_inr=100.0,
        order_date=SNAPSHOT_DATE,
        expected_arrival_date=SNAPSHOT_DATE + timedelta(days=2),
        status="in_transit",
        supplier=supplier,
    )
    rows_with_po, stockout_with_po, _, incoming = project_daily_stock_balance(
        component, forecast_dates, demand, [po]
    )
    assert stockout_with_po is None
    assert rows_with_po[1]["incoming_po_qty"] == 50
    assert rows_with_po[1]["po_numbers"] == ["PO-TEST-01"]
    assert rows_with_po[1]["projected_stock"] == 60
    assert rows_with_po[-1]["projected_stock"] == 10
    assert len(incoming) == 1


def test_graceful_handling_of_insufficient_and_limited_history(test_env):
    client, SessionLocal = test_env
    suppliers = client.get("/api/suppliers").json()
    supplier_id = suppliers[0]["id"]

    # Newly added component has only 1 day of consumption history
    created = client.post(
        "/api/components",
        json={
            "sku": "NEW-INSUF-01",
            "name": "Brand New Sensor Bracket",
            "category": "Bolts & Fasteners",
            "current_stock": 50,
            "safety_stock": 10,
            "reorder_point": 20,
            "max_capacity": 100,
            "daily_usage": 5.0,
            "unit_cost_inr": 250.0,
            "operational_criticality": "low",
            "supplier_id": supplier_id,
        },
    )
    assert created.status_code == 201
    slug = created.json()["slug"]

    insuf_res = client.get(f"/api/forecasts/{slug}?horizon=7")
    assert insuf_res.status_code == 200
    insuf_data = insuf_res.json()
    assert insuf_data["data_sufficiency"] == "insufficient"
    assert insuf_data["selected_model_key"] == "seasonal_naive"
    assert len(insuf_data["forecast"]) == 7
    rf_metric = next(m for m in insuf_data["model_metrics"] if m["key"] == "random_forest")
    assert rf_metric["status"] == "unavailable"
    assert rf_metric["mae"] is None

    # Directly test limited history (15 days -> Naive evaluated, RF unavailable)
    db = SessionLocal()
    try:
        comp = db.query(InventoryComponent).filter_by(slug=slug).first()
        assert comp is not None
        limited_records = [
            ConsumptionRecord(
                component_id=comp.id,
                record_date=date(2026, 12, 14) + timedelta(days=i),
                units_consumed=4 + (i % 3),
                stock_end_of_day=100 - i * 4,
            )
            for i in range(15)
        ]
        result = generate_component_forecast(comp, limited_records, [], horizon=14)
        assert result["data_sufficiency"] == "limited"
        assert result["selected_model_key"] == "seasonal_naive"
        assert len(result["forecast"]) == 14
        sn_m = next(m for m in result["model_metrics"] if m["key"] == "seasonal_naive")
        rf_m = next(m for m in result["model_metrics"] if m["key"] == "random_forest")
        assert sn_m["status"] == "evaluated"
        assert rf_m["status"] == "unavailable"
    finally:
        db.close()
