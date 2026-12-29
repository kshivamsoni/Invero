# Inventoro — 3-Minute Hackathon Demo Script

**Event**: NIT Jamshedpur Industry 4.0 Hackathon · Problem Statement 017  
**Snapshot Date**: December 28, 2026 (reproducible seeded dataset)

---

## Pre-Demo Reset & Startup (30 seconds before presenting)

1. Reset the SQLite database to the clean reproducible dataset (optional if drafts were created during rehearsal):
   ```powershell
   backend\.venv\Scripts\python.exe backend\reset_demo_db.py
   ```
2. Start **Backend** (Terminal 1):
   ```powershell
   backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --reload
   ```
3. Start **Frontend** (Terminal 2):
   ```powershell
   npm run dev
   ```
4. Open `http://127.0.0.1:5173/` and press `F11` (optional fullscreen). Warm the dashboard once so cached endpoints respond in ~15–30 ms during the live demo.

---

## Demo Dataset Highlights (Built-in)

| Case | Component | What It Demonstrates |
| :--- | :--- | :--- |
| **Healthy inventory** | `BRG-6306-ZZ` (Shielded Ball Bearing 6306-ZZ) | Covered well beyond 30-day horizon; no alert triggered |
| **Approaching shortage (Warning)** | `BEL-HTD-8M960` / Warning tier | Approaching latest safe order date within criticality buffer |
| **Urgent / overdue shortage** | `FLT-HYD-10M` (Hydraulic Return Filter Element 10μm) | Safety breach Dec 29, overdue calculated order deadline **Dec 22 (Overdue by 6d)**, recommended action **`Order now`** |
| **Incoming PO offsetting risk** | `BRG-6205-2RS` (`PO-2026-0412`: +200 pcs on Dec 30) | Incoming PO shifts stockout out beyond 14 days on the chart (`+200 PO` marker) |
| **Supplier delay scenario** | Preset: **Supplier delay +5 days** / **Combined disruption** | Shifts `BRG-6205-2RS` stockout dramatically earlier (`Jan 17 → Jan 2`) without touching SQLite |

---

## 3-Minute Judge Walkthrough

### 0:00 – 0:25 | Home & Problem Framing (`#/`)
- Open `http://127.0.0.1:5173/`.
- Point out the headline: **"Predict shortages. Prevent disruptions."**
- Briefly mention the stack: React + Vite + TypeScript + Recharts frontend, FastAPI + SQLite backend, Pandas/NumPy/Scikit-learn forecasting.
- Click **Open Dashboard →**.

### 0:25 – 0:55 | Live Dashboard (`#/dashboard`)
- Highlight the 4 live KPI cards (**16 Total · 8 Critical · 1 Warning · 7 Healthy**) backed by SQLite + unified risk engine.
- Show the **Stock Depletion Chart** for **`BRG-6205-2RS`** (`+200 PO` green marker for `PO-2026-0412` on Dec 30).
- Click **`FLT-HYD-10M`** in Priority Alerts to show how overdue deadlines (**Dec 22, Overdue by 6d**), separate **`Order now`** action, safety breach (**Dec 29**), and projected stockout (**Jan 19**) are clearly distinguished.
- Scroll briefly to show **Recommended Reorder Table** and **Incoming Purchase Orders** (`5 Open Orders`).

### 0:55 – 1:30 | AI Demand Forecasting (`#/forecast`)
- Click **Full Forecast →** (or **Forecast** in nav).
- Show **Historical Consumption (30d)** vs **Predicted Demand (14d)** side by side.
- Emphasize honest evaluation: both **Seasonal Naive** and **Random Forest Regressor** run on strictly causal features (`lag_1`, `lag_7`, 7d/14d rolling avg, weekday, trend) evaluated on a **chronological 5-day holdout** with zero future leakage.
- Point to the **Fleet Model Comparison** table (**8 Random Forest wins · 8 Seasonal Naive wins**; Avg RMSE `1.62` vs `2.02`).
- Click **30 Days** to show instant horizon switching.

### 1:30 – 2:00 | Lead-Time Early Warning Alerts (`#/alerts`)
- Click **Alerts** in nav (notice live critical count badge **`8`**).
- Highlight how **overdue calculated order dates stay visible** (`Dec 22`) while **`Action: Order now`** appears separately.
- Type `NO_MATCH_XYZ` briefly? Better: search **`BRG-6205`**, show the filtered card + incoming PO pill, clear search, and scroll briefly to show **Documented Risk Classification Thresholds**.

### 2:00 – 2:30 | Intelligent Reorder Planner & Drafts (`#/reorders`)
- Click **Reorders** in nav.
- Show **`FLT-HYD-10M`**: `Demand (7d lead + 14d review) + safety − on hand − PO-2026-0418 → rounded to pack of 4 = 16 pcs`.
- Change **Draft Quantity** from `16` to `20` → show live **Est. Cost** and **Post-Cover Bal.** preview update.
- Click **Create Draft** → scroll down to **Saved Purchase Drafts** (`DRF-2026-0001`), edit to `24` and click **Save**, and point out **Export CSV** (all drafts remain human-review only — no real POs transmitted).

### 2:30 – 3:00 | What-if Scenario Simulator (`#/simulator`)
- Click **Simulator** in nav.
- Point out **`READ-ONLY · NO DB WRITES`** badge and explicit PO delay policy toggle.
- Click **Combined disruption** (`+40%` demand, `+5 days` delay) → watch KPIs jump instantaneously from cache (`Critical: 8 → 9`, `Cost: ₹3,91,920 → ₹12,19,045`, `BRG-6205-2RS` stockout shifts **`Jan 17 → Jan 2`**!).
- Click **Reset Scenario** → all deltas snap back to `0`, confirming actual inventory is untouched.
- Finish with: *"Sub-30 ms cached responses, 38 automated backend tests passing, and human-in-the-loop drafts ready for plant teams."*
