"""Owner-only interactive bootstrap and retention jobs."""

import getpass
import sys
import warnings
from datetime import UTC, datetime, timedelta

from aegis.core.auth import Registration, register
from aegis.core.db.connection import transaction
from aegis.core.db.models import AuthEvent, LoginSession
from sqlalchemy import Engine, delete, or_


def cleanup(engine: Engine) -> None:
    now = datetime.now(UTC)
    with transaction(engine) as db:
        db.execute(
            delete(LoginSession).where(
                or_(
                    LoginSession.idle_until <= now,
                    LoginSession.expires_at <= now,
                    LoginSession.revoked_at.is_not(None),
                )
            )
        )
        db.execute(
            delete(AuthEvent).where(AuthEvent.created_at < now - timedelta(days=90))
        )


def bootstrap(engine: Engine) -> None:
    if not sys.stdin.isatty():
        raise RuntimeError("Interactive terminal required")
    warnings.simplefilter("error", getpass.GetPassWarning)
    email = input("Administrator email: ")
    display = input("Display name: ")
    password = getpass.getpass("New passphrase: ")
    if password != getpass.getpass("Repeat passphrase: "):
        raise ValueError("Mismatch")
    data = Registration.model_validate(
        dict(email=email, display_name=display, password=password)
    )
    with transaction(engine) as db:
        register(db, data, admin=True)
