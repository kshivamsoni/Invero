from contextlib import asynccontextmanager
import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .cache import get_cache_stats
from .database import Base, SessionLocal, engine, ensure_sqlite_columns
from .routers import alerts, components, forecasts, purchase_orders, reorders, simulator, summary, suppliers
from .seed import seed_database


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    ensure_sqlite_columns(engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="Invero API",
    description=(
        "Stage 2 backend for Invero — Industry 4.0 Inventory Intelligence "
        "and Early Warning System (NIT Jamshedpur Hackathon, Problem Statement 017)."
    ),
    version="0.2.0",
    lifespan=lifespan,
)

default_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
]
extra_origins = [
    origin.strip()
    for origin in (os.getenv("INVERO_CORS_ORIGINS") or os.getenv("INVENTORO_CORS_ORIGINS", "")).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=default_origins + extra_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(summary.router)
app.include_router(alerts.router)
app.include_router(reorders.router)
app.include_router(simulator.router)
app.include_router(components.router)
app.include_router(forecasts.router)
app.include_router(purchase_orders.router)
app.include_router(suppliers.router)


@app.get("/api/health", tags=["Health"])
def health_check() -> dict[str, object]:
    return {
        "status": "ok",
        "stage": "8",
        "service": "invero-api",
        "forecast_cache": get_cache_stats(),
    }

# Serve the production frontend when running the combined deployment.
frontend_dir = Path(__file__).resolve().parents[2] / "frontend-dist"
if frontend_dir.is_dir():
    app.mount("/", StaticFiles(directory=frontend_dir, html=True), name="frontend")
