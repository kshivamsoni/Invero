"""
Reset backend/inventoro.db to the clean, reproducible Stage 8 hackathon demo dataset.

Usage:
    backend\.venv\Scripts\python.exe backend\reset_demo_db.py
"""

from pathlib import Path
import sys

BACKEND_ROOT = Path(__file__).resolve().parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.cache import clear_forecast_cache  # noqa: E402
from app.database import Base, DEFAULT_DB_PATH, SessionLocal, engine, ensure_sqlite_columns  # noqa: E402
from app.seed import seed_database  # noqa: E402


def main() -> None:
    engine.dispose()
    if DEFAULT_DB_PATH.exists():
        DEFAULT_DB_PATH.unlink()
        print(f"Removed existing database: {DEFAULT_DB_PATH}")

    Base.metadata.create_all(bind=engine)
    ensure_sqlite_columns(engine)
    clear_forecast_cache()

    db = SessionLocal()
    try:
        counts = seed_database(db)
    finally:
        db.close()

    print("Demo database seeded cleanly:")
    for key, value in counts.items():
        print(f"  - {key}: {value}")
    print("Restart the FastAPI server if it was already running so cached forecasts reset.")


if __name__ == "__main__":
    main()
