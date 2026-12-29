from __future__ import annotations

from copy import deepcopy
from threading import RLock
from typing import Any

from .models import ConsumptionRecord, InventoryComponent, PurchaseOrder

_LOCK = RLock()
_FORECAST_CACHE: dict[tuple[int, int], tuple[tuple[Any, ...], dict[str, Any]]] = {}
_STATS = {"hits": 0, "misses": 0, "invalidations": 0}


def build_component_signature(
    component: InventoryComponent,
    consumption_records: list[ConsumptionRecord],
    purchase_orders: list[PurchaseOrder],
) -> tuple[Any, ...]:
    """
    Deterministic fingerprint of every input that affects a component's forecast
    or PO-adjusted daily balance. If stock, consumption history, lead time,
    safety stock, reorder point, or any incoming PO changes, the signature
    changes and the cached entry is bypassed automatically.
    """
    sorted_records = sorted(consumption_records, key=lambda r: r.record_date)
    rec_sig = (
        len(sorted_records),
        sorted_records[0].record_date.isoformat() if sorted_records else None,
        sorted_records[-1].record_date.isoformat() if sorted_records else None,
        sum(int(r.units_consumed) for r in sorted_records),
        int(sorted_records[-1].stock_end_of_day) if sorted_records else None,
    )
    po_sig = tuple(
        sorted(
            (
                po.id,
                po.po_number,
                int(po.quantity_ordered),
                po.expected_arrival_date.isoformat(),
                po.status,
            )
            for po in purchase_orders
        )
    )
    return (
        int(component.id),
        int(component.current_stock),
        int(component.safety_stock),
        int(component.reorder_point),
        float(component.daily_usage),
        int(component.supplier_lead_time_days),
        str(component.operational_criticality),
        rec_sig,
        po_sig,
    )


def get_cached_forecast(
    component_id: int,
    horizon: int,
    signature: tuple[Any, ...],
) -> dict[str, Any] | None:
    key = (int(component_id), int(horizon))
    with _LOCK:
        entry = _FORECAST_CACHE.get(key)
        if entry is None:
            _STATS["misses"] += 1
            return None
        cached_sig, cached_value = entry
        if cached_sig != signature:
            del _FORECAST_CACHE[key]
            _STATS["invalidations"] += 1
            _STATS["misses"] += 1
            return None
        _STATS["hits"] += 1
        return deepcopy(cached_value)


def set_cached_forecast(
    component_id: int,
    horizon: int,
    signature: tuple[Any, ...],
    value: dict[str, Any],
) -> None:
    key = (int(component_id), int(horizon))
    with _LOCK:
        _FORECAST_CACHE[key] = (signature, deepcopy(value))


def invalidate_component_cache(component_id: int) -> int:
    """Remove all cached forecast horizons for a specific component."""
    removed = 0
    with _LOCK:
        keys = [k for k in _FORECAST_CACHE if k[0] == int(component_id)]
        for k in keys:
            del _FORECAST_CACHE[k]
            removed += 1
        _STATS["invalidations"] += removed
    return removed


def clear_forecast_cache() -> int:
    """Clear all cached forecasts (used on bulk mutations or test isolation)."""
    with _LOCK:
        removed = len(_FORECAST_CACHE)
        _FORECAST_CACHE.clear()
        _STATS["invalidations"] += removed
    return removed


def get_cache_stats() -> dict[str, int]:
    with _LOCK:
        return {
            "entries": len(_FORECAST_CACHE),
            "hits": _STATS["hits"],
            "misses": _STATS["misses"],
            "invalidations": _STATS["invalidations"],
        }


def reset_cache_stats() -> None:
    with _LOCK:
        _STATS["hits"] = 0
        _STATS["misses"] = 0
        _STATS["invalidations"] = 0
