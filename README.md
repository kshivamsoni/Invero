# Inventoro

**AI-Powered Inventory Intelligence & Early Warning System**  
Built for the **NIT Jamshedpur Industry 4.0 Hackathon (Problem Statement 017)**.

Inventoro helps manufacturing teams monitor critical shop-floor components (bearings, bolts, seals, drive belts, filters), forecast depletion with strictly causal time-series evaluation, flag lead-time-aware shortages before lines stop, plan MOQ/pack-aware draft reorders, and stress-test supply disruptions in a read-only What-if Simulator.

> For the 3-minute judge presentation script and step-by-step walkthrough, see [DEMO.md](DEMO.md).

---

## Completed Stages (1–8)

| Stage | Scope |
| :--- | :--- |
| **1. UI Foundation** | React + Vite + TypeScript + Tailwind CSS black-and-yellow industrial theme, Home, Dashboard, Recharts charts |
| **2. Backend & DB** | Modular FastAPI + SQLite + SQLAlchemy + Pydantic backend seeded with 16 components, 5 suppliers, 30d history & 5 POs |
| **3. AI Forecasting** | Pandas + NumPy + Scikit-learn comparing `Seasonal Naive` vs. `Random Forest Regressor` on chronological holdout (7/14/30d) |
| **4. Early Warnings** | Lead-time-aware 30-day daily simulation, unpreventable-shortage & delayed-PO detection, `/api/alerts` & Alerts page |
| **5. Reorder Planner** | MOQ/pack rounding, duplicate-PO avoidance, SQLite purchase order drafts (`DRAFT - HUMAN REVIEW`), inline edit & CSV export |
| **6. What-if Simulator** | Read-only in-memory disruption lab (`-50%` to `+100%` demand, `0` to `+14d` delay, presets, explicit PO delay policy) |
| **7. Performance & Polish** | Signature-keyed forecast cache with auto-invalidation (**41×–398×** warm speedups), `AbortController` guards & UI polish |
| **8. Final Testing & Demo** | Preserved overdue deadline dates + separate `Order now` action, full E2E integration tests, `reset_demo_db.py`, & `DEMO.md` |

---

## Architecture Overview

```text
React + Vite + TypeScript (Port 5173)
  ├── Home, Dashboard, Forecast, Alerts, Reorders, Simulator (+ Inventory placeholder)
  └── Vite /api proxy ──────────────┐
                                    ▼
FastAPI Backend (Port 8000)
  ├── Routers: summary, components, forecasts, alerts, reorders, simulator, suppliers
  ├── Shared Engines:
  │     ├── forecasting.py   (Seasonal Naive + Random Forest, strictly causal features)
  │     ├── risk_engine.py   (30-day daily balance, safety breach, overdue deadline, Order now)
  │     ├── replenishment.py (Lead time + review demand, MOQ & pack rounding, PO dedup)
  │     ├── simulator.py     (Detached in-memory clones — zero SQLite writes)
  │     └── cache.py         (Thread-safe signature-keyed forecast cache + invalidation)
  └── SQLite (backend/inventoro.db via SQLAlchemy 2.x)
        ├── suppliers
        ├── components
        ├── consumption_history
        ├── purchase_orders
        └── purchase_order_drafts
```

### Overdue Deadline Display Rule (Stage 8)

- Calculated overdue `latest_safe_order_date` values remain **explicitly visible** (e.g., `Dec 22`, `Overdue by 6d`) across Dashboard, Alerts, Reorders, and Simulator — they are **never masked** with today's date.
- When `days_remaining_to_order <= 1` or a shortage cannot be prevented by standard lead time, a separate **`recommended_action = "Order now"`** label is displayed.

---

## Local Setup & Running Both Servers

### 1. Backend (FastAPI + SQLite)

```powershell
# First time only
python -m venv backend\.venv
backend\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt

# Start backend (auto-creates & seeds backend\inventoro.db)
uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --reload
```

Or without activating the venv:

```powershell
backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --reload
```

- Swagger UI: `http://127.0.0.1:8000/docs`
- Health & cache stats: `http://127.0.0.1:8000/api/health`

### 2. Frontend (React + Vite)

```powershell
npm install
npm run dev
```

Open `http://127.0.0.1:5173/`.

### 3. Reset Demo Database

To restore the clean reproducible hackathon snapshot (16 SKUs, 30d consumption history, 5 incoming POs, 0 drafts):

```powershell
backend\.venv\Scripts\python.exe backend\reset_demo_db.py
```

---

## Performance Benchmarks (Stage 7)

Measured locally on Windows 11 (Python 3.12, SQLite, 16 components) before and after adding `backend/app/cache.py` and removing duplicate model training:

| Endpoint | Before Run 1 | Before Run 2 | After Run 1 (Cold) | After Run 2 (Warm) | Warm Speedup |
| :--- | ---: | ---: | ---: | ---: | ---: |
| `GET /api/summary` | 7,238 ms | 7,163 ms | 3,730 ms | **18 ms** | **398×** |
| `GET /api/forecasts/brg-6205?horizon=14` | 160 ms | 163 ms | 163 ms | **4 ms** | **41×** |
| `GET /api/forecasts/comparison?horizon=14` | 2,514 ms | 2,501 ms | 2,407 ms | **15 ms** | **167×** |
| `GET /api/alerts?horizon=30` | 3,638 ms | 3,642 ms | **20 ms** | **24 ms** | **152×** |
| `GET /api/reorders?review_period_days=14` | 3,628 ms | 3,618 ms | **19 ms** | **17 ms** | **213×** |
| `POST /api/simulator/run` (Combined) | 3,647 ms | 3,615 ms | **30 ms** | **28 ms** | **129×** |

---

## Model & Prototype Limitations

- **Synthetic dataset**: The seeded 30-day consumption history is deterministic synthetic data for hackathon demonstration; real-world accuracy cannot be inferred from these holdout numbers.
- **Small training window**: After a 14-day warmup for `rolling_mean_14` and a 5-day chronological holdout, Random Forest trains on 11 supervised rows per SKU. Consequently, the system compares it directly against Seasonal Naive and selects whichever achieves lower RMSE on the holdout window (8 wins each on the demo dataset).
- **Recursive multi-step & tail assumptions**: 14/30-day forecasts feed predictions back recursively (compounding any drift), and simulator horizons exceeding 30 days extend tail demand using the cached forecast's average daily rate.
- **Single-plant / no ERP integration**: Purchase orders are saved strictly as **drafts for human review** (exported as CSV); no authentication, multi-tenant access control, supplier EDI, or live ERP sync is implemented.
- **Environment notes**:
  - `backend/requirements.txt` pins `scikit-learn==1.6.1` because a Windows Application Control policy on the development machine blocked `scikit-learn==1.10.0`'s `_online_lda_fast` binary.
  - `npm run lint` (`oxlint`) is blocked on this Windows host by the same Application Control policy on `oxlint.win32-x64-msvc.node`; TypeScript (`tsc -b`) and Vite production builds run cleanly.
  - `Inventory` catalog management page remains a labelled placeholder (component creation/stock updates are available via REST API and covered by automated tests).

---

## Testing & Verification Commands

```powershell
# Complete backend test suite (isolated temp SQLite databases)
backend\.venv\Scripts\python.exe -m pytest backend\tests -v

# Frontend TypeScript check + production build
npm run build

# Preview production bundle locally
npm run preview
```

Test files:
- `backend/tests/test_api.py` — CRUD, filtering, stock updates, consumption & POs
- `backend/tests/test_forecasting.py` — causal leakage invariance, horizons, model comparison & insufficient history
- `backend/tests/test_risk_engine.py` — critical/warning/healthy, timely vs. delayed POs, zero demand
- `backend/tests/test_replenishment.py` — MOQ/pack rounding, coverage window, draft CRUD & CSV export
- `backend/tests/test_simulator.py` — presets, delay policy, subset scope, zero DB mutation & baseline reset
- `backend/tests/test_stage7_cache_and_consistency.py` — cache hits, invalidation, zero retraining & cross-page parity
- `backend/tests/test_e2e_workflow.py` — complete end-to-end integration workflow on an isolated database
