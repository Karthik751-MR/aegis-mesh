from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Literal

from aegis.config import Database
from alembic.config import Config
from alembic.script import ScriptDirectory
from psycopg import Connection
from pydantic import BaseModel, SecretStr
from sqlalchemy import URL, Engine, create_engine, event, select, text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from .models import Base

ROOT = Path(__file__).resolve().parents[5]


def migrations() -> Config:
    return Config(str(ROOT / "alembic.ini"))


HEAD = ScriptDirectory.from_config(migrations()).get_current_head()


def connect(db: Database, migration_password: SecretStr | None = None) -> Engine:
    url = URL.create(
        "postgresql+psycopg",
        username="aegis_owner" if migration_password else "aegis_app",
        password=(migration_password or db.password).get_secret_value(),
        host=db.host,
        port=db.port,
        database=db.name,
    )
    engine = create_engine(
        url,
        hide_parameters=True,
        pool_pre_ping=True,
        pool_size=db.pool_size,
        max_overflow=0,
        pool_timeout=db.timeout,
        connect_args={
            "connect_timeout": db.timeout,
            "sslmode": db.tls,
            "options": "-c search_path=public -c timezone=UTC -c lock_timeout=3000 -c statement_timeout=10000",
        },
    )

    if migration_password is None:
        event.listen(engine, "connect", check_runtime)
    return engine


def check_runtime(conn: Connection[Any], record: object) -> None:
    """Reject privileged external runtime accounts on each new physical connection."""
    with conn.cursor() as cursor:
        cursor.execute("""SELECT rolsuper OR rolcreatedb OR rolcreaterole OR rolbypassrls
                          OR has_schema_privilege('public', 'CREATE')
                          FROM pg_catalog.pg_roles WHERE rolname=current_user""")
        row = cursor.fetchone()
    conn.rollback()
    if not row or row[0]:
        conn.close()
        raise SQLAlchemyError("Unsafe runtime role")


class Readiness(BaseModel):
    ready: bool = False
    database: Literal["unconfigured", "unavailable", "connected"] = "unconfigured"
    schema_status: Literal["unknown", "mismatch", "current"] = "unknown"


def probe(engine: Engine | None) -> Readiness:
    if engine is None:
        return Readiness()
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
            try:
                revision = conn.scalars(
                    text("SELECT version_num FROM alembic_version")
                ).all()
                if not HEAD or revision != [HEAD]:
                    return Readiness(database="connected", schema_status="mismatch")
                for table in Base.metadata.sorted_tables:
                    conn.execute(select(table).limit(0))
            except SQLAlchemyError as error:
                if getattr(error, "connection_invalidated", False):
                    raise
                return Readiness(database="connected", schema_status="mismatch")
            return Readiness(ready=True, database="connected", schema_status="current")
    except SQLAlchemyError:
        return Readiness(database="unavailable")


class StoreError(Exception):
    """Safe to report without raw driver diagnostics."""


class Conflict(StoreError):
    pass


@contextmanager
def transaction(engine: Engine) -> Iterator[Session]:
    try:
        with Session(engine, expire_on_commit=False) as session, session.begin():
            yield session
    except IntegrityError:
        raise Conflict("Record violates a persistence constraint") from None
    except SQLAlchemyError:
        raise StoreError("Database operation failed") from None
