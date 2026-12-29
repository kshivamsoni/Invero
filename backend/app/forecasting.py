from __future__ import annotations

from datetime import date, timedelta
import math
from typing import Literal

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error

from .cache import (
    build_component_signature,
    get_cached_forecast,
    set_cached_forecast,
)
from .models import ConsumptionRecord, InventoryComponent, PurchaseOrder
from .services import SNAPSHOT_DATE

FEATURE_COLUMNS = [
    "lag_1",
    "lag_7",
    "rolling_mean_7",
    "rolling_mean_14",
    "day_of_week",
    "trend",
]

FEATURE_LABELS = [
    "Previous daily consumption (lag_1)",
    "7-day lag consumption (lag_7)",
    "7-day prior rolling average",
    "14-day prior rolling average",
    "Day of week (0–6)",
    "Linear day trend index",
]

OPEN_PO_STATUSES = {"in_transit", "ordered", "scheduled"}

MIN_HISTORY_FOR_NAIVE = 7
MIN_HISTORY_FOR_RF = 24  # 14 warmup rows + >= 10 supervised rows (6 train + 4 holdout)
MIN_SUPERVISED_FOR_RF = 10

DataSufficiency = Literal["sufficient", "limited", "insufficient"]


def _safe_float(value: float, digits: int = 2) -> float:
    if value is None or math.isnan(value) or math.isinf(value):
        return 0.0
    return round(float(value), digits)


def build_feature_frame(records_df: pd.DataFrame) -> pd.DataFrame:
    """
    Construct strictly causal (leak-free) time-series features.

    Every consumption-derived feature at row t uses observations strictly <= t-1.
    """
    df = records_df.sort_values("record_date").reset_index(drop=True).copy()
    dates = pd.to_datetime(df["record_date"])
    y = df["units_consumed"].astype(float)

    df["lag_1"] = y.shift(1)
    df["lag_7"] = y.shift(7)
    df["rolling_mean_7"] = y.shift(1).rolling(window=7, min_periods=7).mean()
    df["rolling_mean_14"] = y.shift(1).rolling(window=14, min_periods=14).mean()
    df["day_of_week"] = dates.dt.day_of_week.astype(float)
    df["trend"] = np.arange(len(df), dtype=float)
    return df


def _compute_metrics(actual: np.ndarray, predicted: np.ndarray) -> tuple[float, float]:
    mae = mean_absolute_error(actual, predicted)
    rmse = math.sqrt(mean_squared_error(actual, predicted))
    return _safe_float(mae, 2), _safe_float(rmse, 2)


def _forecast_seasonal_naive(values: list[float], horizon: int) -> list[float]:
    if not values:
        return [0.0] * horizon
    if len(values) < 7:
        avg = max(0.0, float(np.mean(values)))
        return [_safe_float(avg, 2)] * horizon

    buf = list(values)
    preds: list[float] = []
    for _ in range(horizon):
        next_val = max(0.0, float(buf[-7]))
        preds.append(_safe_float(next_val, 2))
        buf.append(next_val)
    return preds


def _forecast_random_forest(
    model: RandomForestRegressor,
    values: list[float],
    last_date: date,
    horizon: int,
) -> list[float]:
    buf = list(values)
    preds: list[float] = []
    for step in range(1, horizon + 1):
        target_date = last_date + timedelta(days=step)
        row = pd.DataFrame(
            [
                {
                    "lag_1": float(buf[-1]),
                    "lag_7": float(buf[-7]),
                    "rolling_mean_7": float(np.mean(buf[-7:])),
                    "rolling_mean_14": float(np.mean(buf[-14:])),
                    "day_of_week": float(target_date.weekday()),
                    "trend": float(len(buf)),
                }
            ]
        )
        raw_pred = float(model.predict(row[FEATURE_COLUMNS])[0])
        pred = max(0.0, raw_pred)
        preds.append(_safe_float(pred, 2))
        buf.append(pred)
    return preds


def _make_rf_model() -> RandomForestRegressor:
    return RandomForestRegressor(
        n_estimators=100,
        max_depth=6,
        min_samples_leaf=2,
        random_state=42,
        n_jobs=1,
    )


def project_daily_stock_balance(
    component: InventoryComponent,
    forecast_dates: list[date],
    predicted_demand: list[float],
    purchase_orders: list[PurchaseOrder],
) -> tuple[list[dict], int | None, date | None, list[dict]]:
    """
    Compute projected daily stock balances starting from current_stock,
    incorporating open incoming purchase orders on their expected arrival dates.
    """
    pos_by_date: dict[date, list[PurchaseOrder]] = {}
    horizon_end = forecast_dates[-1] if forecast_dates else SNAPSHOT_DATE
    incoming_in_horizon: list[dict] = []

    for po in purchase_orders:
        if po.status not in OPEN_PO_STATUSES:
            continue
        if SNAPSHOT_DATE < po.expected_arrival_date <= horizon_end:
            pos_by_date.setdefault(po.expected_arrival_date, []).append(po)
            incoming_in_horizon.append(
                {
                    "po_number": po.po_number,
                    "quantity_ordered": po.quantity_ordered,
                    "expected_arrival_date": po.expected_arrival_date,
                    "status": po.status,
                    "supplier_name": po.supplier.name if po.supplier else "",
                }
            )

    incoming_in_horizon.sort(key=lambda item: item["expected_arrival_date"])

    balance = float(component.current_stock)
    stockout_day: int | None = None
    stockout_date: date | None = None
    rows: list[dict] = []

    for idx, (f_date, demand) in enumerate(zip(forecast_dates, predicted_demand), start=1):
        arriving = pos_by_date.get(f_date, [])
        incoming_qty = sum(po.quantity_ordered for po in arriving)
        po_numbers = [po.po_number for po in arriving]

        raw_end = balance + incoming_qty - demand
        hit_stockout = raw_end <= 0
        if hit_stockout and stockout_day is None:
            stockout_day = idx
            stockout_date = f_date

        balance = max(0.0, raw_end)
        rows.append(
            {
                "date": f_date,
                "day_offset": idx,
                "predicted_demand": _safe_float(demand, 2),
                "incoming_po_qty": incoming_qty,
                "po_numbers": po_numbers,
                "projected_stock": round(balance),
                "safety_stock": component.safety_stock,
                "reorder_point": component.reorder_point,
                "is_stockout": hit_stockout,
            }
        )

    return rows, stockout_day, stockout_date, incoming_in_horizon


def generate_component_forecast(
    component: InventoryComponent,
    consumption_records: list[ConsumptionRecord],
    purchase_orders: list[PurchaseOrder],
    horizon: int = 14,
    use_cache: bool = True,
) -> dict:
    """
    Evaluate Seasonal Naive and Random Forest Regressor on a chronological holdout
    split without future data leakage, select the better model, generate multi-step
    demand forecasts, and compute PO-adjusted daily stock projections.

    Results are cached per (component_id, horizon) keyed by a deterministic
    signature of stock, consumption history, lead time, and open purchase orders.
    """
    can_cache = use_cache and component.id is not None and len(consumption_records) > 0
    signature = (
        build_component_signature(component, consumption_records, purchase_orders)
        if can_cache
        else None
    )
    if can_cache and signature is not None:
        cached = get_cached_forecast(component.id, horizon, signature)
        if cached is not None:
            return cached

    sorted_records = sorted(consumption_records, key=lambda r: r.record_date)
    history_days = len(sorted_records)
    base_date = sorted_records[-1].record_date if sorted_records else SNAPSHOT_DATE

    historical_out = [
        {
            "date": r.record_date,
            "units_consumed": r.units_consumed,
            "stock_end_of_day": r.stock_end_of_day,
        }
        for r in sorted_records
    ]

    forecast_dates = [base_date + timedelta(days=step) for step in range(1, horizon + 1)]
    values = [float(r.units_consumed) for r in sorted_records]

    # Case 1: Insufficient data (< 7 days) — cannot even run 7-day Seasonal Naive
    if history_days < MIN_HISTORY_FOR_NAIVE:
        fallback_daily = (
            float(np.mean(values)) if values else max(0.0, float(component.daily_usage))
        )
        naive_preds = [_safe_float(fallback_daily, 2)] * horizon
        data_sufficiency: DataSufficiency = "insufficient"
        sufficiency_note = (
            f"Only {history_days} day(s) of consumption history available. "
            f"At least {MIN_HISTORY_FOR_NAIVE} days are required for Seasonal Naive "
            f"and {MIN_HISTORY_FOR_RF}+ days for Random Forest evaluation. "
            "Showing a constant daily-average baseline."
        )
        model_metrics = [
            {
                "key": "seasonal_naive",
                "model_name": "Seasonal Naive",
                "mae": None,
                "rmse": None,
                "is_selected": True,
                "status": "fallback",
                "note": "Constant average fallback (fewer than 7 days of history).",
            },
            {
                "key": "random_forest",
                "model_name": "Random Forest Regressor",
                "mae": None,
                "rmse": None,
                "is_selected": False,
                "status": "unavailable",
                "note": f"Requires at least {MIN_HISTORY_FOR_RF} days of history to train and evaluate.",
            },
        ]
        forecast_rows = [
            {
                "date": f_date,
                "day_offset": idx,
                "day_of_week": f_date.strftime("%a"),
                "predicted_demand": pred,
                "seasonal_naive_demand": pred,
                "random_forest_demand": None,
            }
            for idx, (f_date, pred) in enumerate(zip(forecast_dates, naive_preds), start=1)
        ]
        projection_rows, stockout_day, stockout_date, incoming_horizon = (
            project_daily_stock_balance(component, forecast_dates, naive_preds, purchase_orders)
        )
        total_demand = _safe_float(sum(naive_preds), 1)
        return {
            "component_id": component.id,
            "slug": component.slug,
            "sku": component.sku,
            "name": component.name,
            "category": component.category,
            "unit": component.unit,
            "current_stock": component.current_stock,
            "safety_stock": component.safety_stock,
            "reorder_point": component.reorder_point,
            "supplier_lead_time_days": component.supplier_lead_time_days,
            "operational_criticality": component.operational_criticality,
            "snapshot_date": base_date,
            "horizon": horizon,
            "selected_model": "Seasonal Naive",
            "selected_model_key": "seasonal_naive",
            "selection_reason": (
                "Fallback baseline selected because historical consumption data is insufficient "
                "for holdout model comparison."
            ),
            "data_sufficiency": data_sufficiency,
            "sufficiency_note": sufficiency_note,
            "history_days": history_days,
            "train_days": 0,
            "holdout_days": 0,
            "features_used": FEATURE_LABELS,
            "total_predicted_demand": total_demand,
            "average_daily_demand": _safe_float(total_demand / horizon, 2),
            "historical": historical_out,
            "holdout_comparison": [],
            "forecast": forecast_rows,
            "model_metrics": model_metrics,
            "stock_projection": projection_rows,
            "projected_stockout_day": stockout_day,
            "projected_stockout_date": stockout_date,
            "incoming_orders_in_horizon": incoming_horizon,
        }

    # Build strictly causal feature matrix
    raw_df = pd.DataFrame(
        [
            {"record_date": r.record_date, "units_consumed": float(r.units_consumed)}
            for r in sorted_records
        ]
    )
    feature_df = build_feature_frame(raw_df)
    valid_df = feature_df.dropna(subset=FEATURE_COLUMNS).reset_index(drop=True)

    # Case 2: Limited data (7..23 days, or fewer than 10 supervised rows after 14-day warmup)
    if len(valid_df) < MIN_SUPERVISED_FOR_RF:
        naive_preds = _forecast_seasonal_naive(values, horizon)
        # Evaluate Seasonal Naive on available lag-7 tail if possible
        eval_count = min(5, max(1, history_days - 7))
        if history_days > 7:
            y_true = np.array(values[-eval_count:], dtype=float)
            y_naive = np.array(values[-eval_count - 7 : -7], dtype=float)
            sn_mae, sn_rmse = _compute_metrics(y_true, y_naive)
            holdout_comparison = [
                {
                    "date": sorted_records[history_days - eval_count + i].record_date,
                    "actual_demand": _safe_float(y_true[i], 2),
                    "seasonal_naive_pred": _safe_float(y_naive[i], 2),
                    "random_forest_pred": None,
                }
                for i in range(eval_count)
            ]
        else:
            sn_mae, sn_rmse = None, None
            holdout_comparison = []

        data_sufficiency = "limited"
        sufficiency_note = (
            f"{history_days} days of history available. Seasonal Naive is active; "
            f"Random Forest requires at least {MIN_HISTORY_FOR_RF} days to populate 14-day "
            "rolling features plus a chronological holdout window."
        )
        model_metrics = [
            {
                "key": "seasonal_naive",
                "model_name": "Seasonal Naive",
                "mae": sn_mae,
                "rmse": sn_rmse,
                "is_selected": True,
                "status": "evaluated" if sn_mae is not None else "fallback",
                "note": "7-day lag seasonal baseline (uses prior week observation).",
            },
            {
                "key": "random_forest",
                "model_name": "Random Forest Regressor",
                "mae": None,
                "rmse": None,
                "is_selected": False,
                "status": "unavailable",
                "note": f"Needs at least {MIN_SUPERVISED_FOR_RF} valid feature rows after 14-day warmup.",
            },
        ]
        forecast_rows = [
            {
                "date": f_date,
                "day_offset": idx,
                "day_of_week": f_date.strftime("%a"),
                "predicted_demand": pred,
                "seasonal_naive_demand": pred,
                "random_forest_demand": None,
            }
            for idx, (f_date, pred) in enumerate(zip(forecast_dates, naive_preds), start=1)
        ]
        projection_rows, stockout_day, stockout_date, incoming_horizon = (
            project_daily_stock_balance(component, forecast_dates, naive_preds, purchase_orders)
        )
        total_demand = _safe_float(sum(naive_preds), 1)
        return {
            "component_id": component.id,
            "slug": component.slug,
            "sku": component.sku,
            "name": component.name,
            "category": component.category,
            "unit": component.unit,
            "current_stock": component.current_stock,
            "safety_stock": component.safety_stock,
            "reorder_point": component.reorder_point,
            "supplier_lead_time_days": component.supplier_lead_time_days,
            "operational_criticality": component.operational_criticality,
            "snapshot_date": base_date,
            "horizon": horizon,
            "selected_model": "Seasonal Naive",
            "selected_model_key": "seasonal_naive",
            "selection_reason": (
                "Seasonal Naive selected because history length is below the threshold "
                "needed to train and validate Random Forest without leakage."
            ),
            "data_sufficiency": data_sufficiency,
            "sufficiency_note": sufficiency_note,
            "history_days": history_days,
            "train_days": 0,
            "holdout_days": len(holdout_comparison),
            "features_used": FEATURE_LABELS,
            "total_predicted_demand": total_demand,
            "average_daily_demand": _safe_float(total_demand / horizon, 2),
            "historical": historical_out,
            "holdout_comparison": holdout_comparison,
            "forecast": forecast_rows,
            "model_metrics": model_metrics,
            "stock_projection": projection_rows,
            "projected_stockout_day": stockout_day,
            "projected_stockout_date": stockout_date,
            "incoming_orders_in_horizon": incoming_horizon,
        }

    # Case 3: Sufficient history — full chronological holdout comparison with zero leakage
    holdout_size = min(7, max(4, len(valid_df) // 3))
    train_df = valid_df.iloc[:-holdout_size].copy()
    holdout_df = valid_df.iloc[-holdout_size:].copy()

    y_holdout = holdout_df["units_consumed"].to_numpy(dtype=float)

    # Seasonal Naive predicts holdout day t strictly using lag_7 (value at t - 7)
    sn_holdout_pred = holdout_df["lag_7"].to_numpy(dtype=float)
    sn_mae, sn_rmse = _compute_metrics(y_holdout, sn_holdout_pred)

    # Random Forest trained ONLY on chronological train_df
    eval_rf = _make_rf_model()
    eval_rf.fit(train_df[FEATURE_COLUMNS], train_df["units_consumed"].astype(float))
    rf_holdout_pred = np.maximum(0.0, eval_rf.predict(holdout_df[FEATURE_COLUMNS]))
    rf_mae, rf_rmse = _compute_metrics(y_holdout, rf_holdout_pred)

    # Select winning model (lowest RMSE, tie-break MAE, prefer Seasonal Naive on exact tie)
    if (rf_rmse, rf_mae) < (sn_rmse, sn_mae):
        selected_key = "random_forest"
        selected_name = "Random Forest Regressor"
        selection_reason = (
            f"Random Forest Regressor achieved lower holdout RMSE ({rf_rmse:.2f} vs. {sn_rmse:.2f}) "
            f"and MAE ({rf_mae:.2f} vs. {sn_mae:.2f}) across the {len(holdout_df)}-day chronological holdout."
        )
    else:
        selected_key = "seasonal_naive"
        selected_name = "Seasonal Naive"
        selection_reason = (
            f"Seasonal Naive matched or outperformed Random Forest on holdout RMSE "
            f"({sn_rmse:.2f} vs. {rf_rmse:.2f}) across the {len(holdout_df)}-day chronological holdout."
        )

    # Refit Random Forest on ALL valid historical rows for forward forecasting
    full_rf = _make_rf_model()
    full_rf.fit(valid_df[FEATURE_COLUMNS], valid_df["units_consumed"].astype(float))

    naive_future = _forecast_seasonal_naive(values, horizon)
    rf_future = _forecast_random_forest(full_rf, values, base_date, horizon)
    chosen_future = rf_future if selected_key == "random_forest" else naive_future

    holdout_comparison = [
        {
            "date": holdout_df.iloc[i]["record_date"],
            "actual_demand": _safe_float(y_holdout[i], 2),
            "seasonal_naive_pred": _safe_float(sn_holdout_pred[i], 2),
            "random_forest_pred": _safe_float(rf_holdout_pred[i], 2),
        }
        for i in range(len(holdout_df))
    ]

    model_metrics = [
        {
            "key": "seasonal_naive",
            "model_name": "Seasonal Naive",
            "mae": sn_mae,
            "rmse": sn_rmse,
            "is_selected": selected_key == "seasonal_naive",
            "status": "evaluated",
            "note": "7-day lag seasonal baseline evaluated on chronological holdout.",
        },
        {
            "key": "random_forest",
            "model_name": "Random Forest Regressor",
            "mae": rf_mae,
            "rmse": rf_rmse,
            "is_selected": selected_key == "random_forest",
            "status": "evaluated",
            "note": "100-tree ensemble using lag, rolling average, weekday, and trend features.",
        },
    ]

    forecast_rows = [
        {
            "date": f_date,
            "day_offset": idx,
            "day_of_week": f_date.strftime("%a"),
            "predicted_demand": chosen_future[idx - 1],
            "seasonal_naive_demand": naive_future[idx - 1],
            "random_forest_demand": rf_future[idx - 1],
        }
        for idx, f_date in enumerate(forecast_dates, start=1)
    ]

    projection_rows, stockout_day, stockout_date, incoming_horizon = (
        project_daily_stock_balance(component, forecast_dates, chosen_future, purchase_orders)
    )

    total_demand = _safe_float(sum(chosen_future), 1)
    result = {
        "component_id": component.id,
        "slug": component.slug,
        "sku": component.sku,
        "name": component.name,
        "category": component.category,
        "unit": component.unit,
        "current_stock": component.current_stock,
        "safety_stock": component.safety_stock,
        "reorder_point": component.reorder_point,
        "supplier_lead_time_days": component.supplier_lead_time_days,
        "operational_criticality": component.operational_criticality,
        "snapshot_date": base_date,
        "horizon": horizon,
        "selected_model": selected_name,
        "selected_model_key": selected_key,
        "selection_reason": selection_reason,
        "data_sufficiency": "sufficient",
        "sufficiency_note": (
            f"Evaluated on {len(holdout_df)} chronological holdout days after training on "
            f"{len(train_df)} prior supervised days (14-day warmup excluded from training)."
        ),
        "history_days": history_days,
        "train_days": len(train_df),
        "holdout_days": len(holdout_df),
        "features_used": FEATURE_LABELS,
        "total_predicted_demand": total_demand,
        "average_daily_demand": _safe_float(total_demand / horizon, 2),
        "historical": historical_out,
        "holdout_comparison": holdout_comparison,
        "forecast": forecast_rows,
        "model_metrics": model_metrics,
        "stock_projection": projection_rows,
        "projected_stockout_day": stockout_day,
        "projected_stockout_date": stockout_date,
        "incoming_orders_in_horizon": incoming_horizon,
    }
    if can_cache and signature is not None:
        set_cached_forecast(component.id, horizon, signature, result)
    return result


def build_model_comparison_summary(
    components: list[InventoryComponent],
    horizon: int = 14,
) -> dict:
    """Evaluate and summarize model comparison metrics across all inventory components."""
    rows: list[dict] = []
    sn_maes: list[float] = []
    sn_rmses: list[float] = []
    rf_maes: list[float] = []
    rf_rmses: list[float] = []
    rf_selected = 0
    sn_selected = 0
    insufficient_count = 0

    for component in components:
        result = generate_component_forecast(
            component=component,
            consumption_records=list(component.consumption_records),
            purchase_orders=list(component.purchase_orders),
            horizon=horizon,
        )
        sn_metric = next((m for m in result["model_metrics"] if m["key"] == "seasonal_naive"), None)
        rf_metric = next((m for m in result["model_metrics"] if m["key"] == "random_forest"), None)

        if result["selected_model_key"] == "random_forest":
            rf_selected += 1
        else:
            sn_selected += 1

        if result["data_sufficiency"] != "sufficient":
            insufficient_count += 1

        if sn_metric and sn_metric["mae"] is not None and sn_metric["rmse"] is not None:
            sn_maes.append(sn_metric["mae"])
            sn_rmses.append(sn_metric["rmse"])
        if rf_metric and rf_metric["mae"] is not None and rf_metric["rmse"] is not None:
            rf_maes.append(rf_metric["mae"])
            rf_rmses.append(rf_metric["rmse"])

        rows.append(
            {
                "component_id": component.id,
                "slug": component.slug,
                "sku": component.sku,
                "name": component.name,
                "category": component.category,
                "history_days": result["history_days"],
                "data_sufficiency": result["data_sufficiency"],
                "selected_model": result["selected_model"],
                "selected_model_key": result["selected_model_key"],
                "seasonal_naive_mae": sn_metric["mae"] if sn_metric else None,
                "seasonal_naive_rmse": sn_metric["rmse"] if sn_metric else None,
                "random_forest_mae": rf_metric["mae"] if rf_metric else None,
                "random_forest_rmse": rf_metric["rmse"] if rf_metric else None,
                "total_predicted_demand": result["total_predicted_demand"],
                "average_daily_demand": result["average_daily_demand"],
                "projected_stockout_day": result["projected_stockout_day"],
            }
        )

    return {
        "horizon": horizon,
        "total_components": len(components),
        "random_forest_selected_count": rf_selected,
        "seasonal_naive_selected_count": sn_selected,
        "insufficient_data_count": insufficient_count,
        "avg_seasonal_naive_mae": _safe_float(float(np.mean(sn_maes)), 2) if sn_maes else None,
        "avg_seasonal_naive_rmse": _safe_float(float(np.mean(sn_rmses)), 2) if sn_rmses else None,
        "avg_random_forest_mae": _safe_float(float(np.mean(rf_maes)), 2) if rf_maes else None,
        "avg_random_forest_rmse": _safe_float(float(np.mean(rf_rmses)), 2) if rf_rmses else None,
        "components": rows,
    }
