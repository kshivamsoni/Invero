from collections.abc import Generator
import os
from pathlib import Path

from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

BACKEND_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = (Path("/tmp") / "invero.db") if os.getenv("VERCEL") else (BACKEND_DIR / "invero.db")
# Keep using an existing local database after the rename.
if not os.getenv("VERCEL") and not DEFAULT_DB_PATH.exists() and (BACKEND_DIR / "inventoro.db").exists():
    DEFAULT_DB_PATH = BACKEND_DIR / "inventoro.db"

DATABASE_URL = os.getenv("INVERO_DATABASE_URL") or os.getenv("INVENTORO_DATABASE_URL") or f"sqlite:///{DEFAULT_DB_PATH.as_posix()}"

if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+psycopg://", 1)
elif DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+psycopg://", 1)

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(DATABASE_URL, connect_args=connect_args, future=True)


if DATABASE_URL.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def _enable_sqlite_foreign_keys(dbapi_connection, _connection_record) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)


class Base(DeclarativeBase):
    """Declarative base for all SQLAlchemy ORM models."""


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def ensure_sqlite_columns(target_engine) -> None:
    """
    Non-destructively add Stage 5 columns (min_order_qty, pack_size) to an
    existing SQLite components table so prior database rows are preserved.
    """
    if not str(target_engine.url).startswith("sqlite"):
        return

    with target_engine.begin() as conn:
        result = conn.execute(text("PRAGMA table_info(components)"))
        existing_cols = {row[1] for row in result.fetchall()}
        if not existing_cols:
            return

        if "min_order_qty" not in existing_cols:
            conn.execute(
                text(
                    "ALTER TABLE components ADD COLUMN min_order_qty INTEGER NOT NULL DEFAULT 10"
                )
            )
        if "pack_size" not in existing_cols:
            conn.execute(
                text(
                    "ALTER TABLE components ADD COLUMN pack_size INTEGER NOT NULL DEFAULT 1"
                )
            )

