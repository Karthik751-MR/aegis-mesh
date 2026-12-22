"""Owner-scoped persistence within the caller's transaction."""

from uuid import UUID

from aegis.core.skills import digest, validate
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .connection import Conflict
from .models import Revision, Skill


def owned(session: Session, owner: UUID) -> list[Skill]:
    return list(
        session.scalars(
            select(Skill)
            .where(Skill.owner_id == owner)
            .order_by(Skill.updated_at.desc(), Skill.id)
        )
    )


def history(session: Session, owner: UUID, skill: UUID) -> list[Revision]:
    query = (
        select(Revision).join(Skill).where(Skill.owner_id == owner, Skill.id == skill)
    )
    return list(session.scalars(query.order_by(Revision.revision)))


def latest(session: Session, owner: UUID, skill: UUID) -> Revision | None:
    query = (
        select(Revision).join(Skill).where(Skill.owner_id == owner, Skill.id == skill)
    )
    return session.scalar(query.order_by(Revision.revision.desc()).limit(1))


def save(session: Session, owner: UUID, raw: bytes) -> Revision:
    doc = validate(raw)
    key = UUID(doc["skillId"])
    number = doc["revision"]
    if number == 1:
        session.add(Skill(id=key, owner_id=owner))
        session.flush()
    else:
        skill = session.scalar(
            select(Skill)
            .where(Skill.id == key, Skill.owner_id == owner)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        if skill is None or skill.status != "draft":
            raise Conflict("Skill unavailable")
        previous = latest(session, owner, key)
        if (
            not previous
            or previous.revision != number - 1
            or previous.body["history"] != doc["history"][:-1]
        ):
            raise Conflict("Revision conflict")
        skill.updated_at = func.clock_timestamp()
    revision = Revision(
        skill_id=key,
        revision=number,
        name=doc["name"],
        description=doc["description"],
        environment=doc["environment"],
        schema_version=doc["schemaVersion"],
        digest=digest(doc),
        body=doc,
    )
    session.add(revision)
    session.flush()
    return revision
