"""Live classes a teacher starts for one section, or for every section.

The video room itself is Jitsi. This app decides who may enter, keeps the
room name secret, and records who joined so the teacher has an attendance list.
"""

from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.models import OnlineClass, OnlineClassJoin, SchoolClass, Student, User
from app.models.entities import utcnow
from app.services.audit import write_audit

STAFF_ROLES = ("admin", "teacher")
MAX_TITLE = 160
MAX_SUBJECT = 80
MAX_DESCRIPTION = 2000
MIN_DURATION = 15
MAX_DURATION = 180


def _visible_query(db: Session, user: User):
    query = db.query(OnlineClass).options(joinedload(OnlineClass.host), joinedload(OnlineClass.school_class))
    if user.role == "student":
        student = db.get(Student, user.student_id)
        class_id = student.class_id if student else -1
        query = query.filter(
            OnlineClass.status != "cancelled",
            or_(OnlineClass.class_id.is_(None), OnlineClass.class_id == class_id),
        )
    return query


def _iso(value: datetime | None) -> str | None:
    return value.isoformat() + "Z" if value else None


def session_dict(row: OnlineClass, user: User, joined_ids: set[int], counts: dict[int, int]) -> dict:
    return {
        "id": row.id,
        "title": row.title,
        "subject": row.subject,
        "description": row.description,
        "class_id": row.class_id,
        "class_name": row.school_class.name if row.school_class else "All classes",
        "host_id": row.host_id,
        "host_name": row.host.full_name if row.host else "Former staff member",
        "starts_at": _iso(row.starts_at),
        "duration_minutes": row.duration_minutes,
        "status": row.status,
        "started_at": _iso(row.started_at),
        "ended_at": _iso(row.ended_at),
        "can_manage": user.role == "admin" or row.host_id == user.id,
        "you_joined": row.id in joined_ids,
        "joined_count": counts.get(row.id, 0),
    }


def _joined_ids(db: Session, user: User) -> set[int]:
    return {class_id for (class_id,) in db.query(OnlineClassJoin.online_class_id).filter(OnlineClassJoin.user_id == user.id)}


def _counts(db: Session, class_ids: list[int]) -> dict[int, int]:
    if not class_ids:
        return {}
    rows = (
        db.query(OnlineClassJoin.online_class_id, func.count(OnlineClassJoin.id))
        .filter(OnlineClassJoin.online_class_id.in_(class_ids))
        .group_by(OnlineClassJoin.online_class_id)
        .all()
    )
    return {class_id: count for class_id, count in rows}


def list_classes(db: Session, user: User, class_id: int | None = None) -> dict:
    query = _visible_query(db, user).filter(OnlineClass.status != "cancelled")
    if class_id is not None and user.role in STAFF_ROLES:
        query = query.filter(or_(OnlineClass.class_id == class_id, OnlineClass.class_id.is_(None)))
    rows = query.all()
    joined_ids = _joined_ids(db, user)
    counts = _counts(db, [row.id for row in rows])
    items = [session_dict(row, user, joined_ids, counts) for row in rows]

    def sort_key(item: dict) -> tuple:
        if item["status"] == "live":
            return (0, item["started_at"] or item["starts_at"])
        if item["status"] == "scheduled":
            return (1, item["starts_at"])
        return (2, "")

    items.sort(key=sort_key)
    ended = [item for item in items if item["status"] == "ended"]
    ended.sort(key=lambda item: item["ended_at"] or item["starts_at"], reverse=True)
    items = [item for item in items if item["status"] != "ended"] + ended
    return {"items": items, "live": sum(1 for item in items if item["status"] == "live")}


def live_count(db: Session, user: User) -> int:
    query = db.query(func.count(OnlineClass.id)).filter(OnlineClass.status == "live")
    if user.role == "student":
        student = db.get(Student, user.student_id)
        class_id = student.class_id if student else -1
        query = query.filter(or_(OnlineClass.class_id.is_(None), OnlineClass.class_id == class_id))
    return int(query.scalar() or 0)


def _get(db: Session, user: User, class_id: int) -> OnlineClass:
    row = _visible_query(db, user).filter(OnlineClass.id == class_id).first()
    if row is None:
        raise LookupError("Class not found.")
    return row


def _manage(db: Session, user: User, class_id: int) -> OnlineClass:
    row = _get(db, user, class_id)
    if not (user.role == "admin" or row.host_id == user.id):
        raise PermissionError("Only the teacher who set up this class, or an administrator, can change it.")
    return row


def class_detail(db: Session, user: User, class_id: int) -> dict:
    row = _get(db, user, class_id)
    payload = session_dict(row, user, _joined_ids(db, user), _counts(db, [row.id]))
    attendees: list[dict] = []
    if user.role in STAFF_ROLES:
        joins = (
            db.query(OnlineClassJoin)
            .options(joinedload(OnlineClassJoin.user))
            .filter(OnlineClassJoin.online_class_id == row.id)
            .order_by(OnlineClassJoin.joined_at)
            .all()
        )
        attendees = [
            {"user_id": join.user_id, "full_name": join.user.full_name, "role": join.user.role, "joined_at": _iso(join.joined_at)}
            for join in joins
        ]
    payload["attendees"] = attendees
    return payload


def _parse_start(value: str) -> datetime:
    text = str(value or "").strip()
    if not text:
        raise ValueError("Choose a date and time.")
    try:
        parsed = datetime.fromisoformat(text.replace("Z", "+00:00"))
    except ValueError as exc:
        raise ValueError("That date and time is not valid.") from exc
    if parsed.tzinfo is not None:
        parsed = parsed.astimezone(timezone.utc).replace(tzinfo=None)
    if parsed < utcnow() - timedelta(days=1) or parsed > utcnow() + timedelta(days=365):
        raise ValueError("Pick a time within the next year.")
    return parsed


def _clean(payload: dict) -> dict:
    title = str(payload.get("title") or "").strip()
    subject = str(payload.get("subject") or "").strip()
    description = str(payload.get("description") or "").strip()
    if not title:
        raise ValueError("Give the class a title.")
    if not subject:
        raise ValueError("Add a subject.")
    if len(title) > MAX_TITLE or len(subject) > MAX_SUBJECT or len(description) > MAX_DESCRIPTION:
        raise ValueError("That class description is too long.")
    try:
        duration = int(payload.get("duration_minutes") or 0)
    except (TypeError, ValueError) as exc:
        raise ValueError("Choose how long the class lasts.") from exc
    if duration < MIN_DURATION or duration > MAX_DURATION:
        raise ValueError("A class can last between 15 and 180 minutes.")
    return {
        "title": title,
        "subject": subject,
        "description": description,
        "starts_at": _parse_start(payload.get("starts_at")),
        "duration_minutes": duration,
    }


def _check_class(db: Session, class_id: int | None) -> None:
    if class_id is not None and db.get(SchoolClass, class_id) is None:
        raise LookupError("Class not found.")


def create_class(db: Session, user: User, payload: dict) -> dict:
    fields = _clean(payload)
    class_id = payload.get("class_id")
    _check_class(db, class_id)
    row = OnlineClass(host_id=user.id, class_id=class_id, room_name=secrets.token_hex(16), status="scheduled", **fields)
    db.add(row)
    db.flush()
    write_audit(db, user.id, "schedule_online_class", "online_class", str(row.id), f"Scheduled '{row.title}'.")
    db.commit()
    db.refresh(row)
    return session_dict(row, user, set(), {})


def update_class(db: Session, user: User, class_id: int, payload: dict) -> dict:
    row = _manage(db, user, class_id)
    if row.status != "scheduled":
        raise ValueError("Only a class that has not started can be edited.")
    fields = _clean(payload)
    target = payload.get("class_id")
    _check_class(db, target)
    for key, value in fields.items():
        setattr(row, key, value)
    row.class_id = target
    write_audit(db, user.id, "update_online_class", "online_class", str(row.id), f"Updated '{row.title}'.")
    db.commit()
    db.refresh(row)
    return session_dict(row, user, _joined_ids(db, user), _counts(db, [row.id]))


def start_class(db: Session, user: User, class_id: int) -> dict:
    row = _manage(db, user, class_id)
    if row.status == "ended":
        raise ValueError("This class has already ended.")
    if row.status == "cancelled":
        raise ValueError("This class was cancelled.")
    if row.status == "scheduled":
        row.status = "live"
        row.started_at = utcnow()
        write_audit(db, user.id, "start_online_class", "online_class", str(row.id), f"Started '{row.title}'.")
        db.commit()
        db.refresh(row)
    return session_dict(row, user, _joined_ids(db, user), _counts(db, [row.id]))


def end_class(db: Session, user: User, class_id: int) -> dict:
    row = _manage(db, user, class_id)
    if row.status != "live":
        raise ValueError("This class is not live.")
    row.status = "ended"
    row.ended_at = utcnow()
    write_audit(db, user.id, "end_online_class", "online_class", str(row.id), f"Ended '{row.title}'.")
    db.commit()
    db.refresh(row)
    return session_dict(row, user, _joined_ids(db, user), _counts(db, [row.id]))


def cancel_class(db: Session, user: User, class_id: int) -> None:
    row = _manage(db, user, class_id)
    if row.status == "live":
        raise ValueError("End the live class instead of cancelling it.")
    if row.status == "ended":
        raise ValueError("This class has already ended.")
    row.status = "cancelled"
    write_audit(db, user.id, "cancel_online_class", "online_class", str(row.id), f"Cancelled '{row.title}'.")
    db.commit()


def join_class(db: Session, user: User, class_id: int) -> dict:
    row = _get(db, user, class_id)
    if row.status != "live":
        raise ValueError("This class is not live yet. Wait for the teacher to start it.")
    if db.query(OnlineClassJoin).filter_by(online_class_id=row.id, user_id=user.id).first() is None:
        db.add(OnlineClassJoin(online_class_id=row.id, user_id=user.id))
        write_audit(db, user.id, "join_online_class", "online_class", str(row.id), f"Joined '{row.title}'.")
        db.commit()
    payload = session_dict(row, user, {row.id}, _counts(db, [row.id]))
    return {
        "domain": get_settings().jitsi_domain,
        "room": row.room_name,
        "display_name": user.full_name,
        "session": payload,
    }
