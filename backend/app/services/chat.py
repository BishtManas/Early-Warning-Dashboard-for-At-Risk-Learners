"""Direct messages between staff and students.

A conversation is a pair of users: one student and one member of staff.
Students cannot message each other, and staff-to-staff chat is out of scope.
"""

from __future__ import annotations

from sqlalchemy import and_, func, or_
from sqlalchemy.orm import Session, joinedload

from app.models import Message, Student, User
from app.models.entities import utcnow

STAFF_ROLES = ("admin", "teacher")
MAX_LENGTH = 2000


def can_chat(a: User, b: User) -> bool:
    if a.id == b.id:
        return False
    roles = {a.role, b.role}
    return "student" in roles and bool(roles & set(STAFF_ROLES))


def _pair(a_id: int, b_id: int):
    return or_(
        and_(Message.sender_id == a_id, Message.recipient_id == b_id),
        and_(Message.sender_id == b_id, Message.recipient_id == a_id),
    )


def message_dict(message: Message, me: int) -> dict:
    return {
        "id": message.id,
        "body": message.body,
        "sender_id": message.sender_id,
        "from_me": message.sender_id == me,
        "created_at": message.created_at.isoformat() + "Z",
        "read": message.read_at is not None,
    }


def contacts(db: Session, user: User) -> list[dict]:
    if user.role == "student":
        others = db.query(User).filter(User.role.in_(STAFF_ROLES)).order_by(User.full_name).all()
    else:
        others = (
            db.query(User)
            .options(joinedload(User.student).joinedload(Student.class_group))
            .filter(User.role == "student")
            .order_by(User.full_name)
            .all()
        )
    unread = dict(
        db.query(Message.sender_id, func.count(Message.id))
        .filter(Message.recipient_id == user.id, Message.read_at.is_(None))
        .group_by(Message.sender_id)
        .all()
    )
    rows = []
    for other in others:
        last = (
            db.query(Message)
            .filter(_pair(user.id, other.id))
            .order_by(Message.created_at.desc(), Message.id.desc())
            .first()
        )
        student = other.student if other.role == "student" else None
        rows.append(
            {
                "id": other.id,
                "full_name": other.full_name,
                "role": other.role,
                "subtitle": (
                    f"{student.student_code} · {student.class_group.name}"
                    if student is not None
                    else ("Teacher" if other.role == "teacher" else "Administrator")
                ),
                "student_id": other.student_id,
                "unread": int(unread.get(other.id, 0)),
                "last_message": message_dict(last, user.id) if last else None,
            }
        )
    rows.sort(key=lambda row: (row["last_message"] is None, -(row["last_message"]["id"] if row["last_message"] else 0), row["full_name"]))
    return rows


def thread(db: Session, user: User, other: User, after_id: int | None) -> list[dict]:
    if not can_chat(user, other):
        raise PermissionError("You can only message between a student and staff.")
    db.query(Message).filter(
        Message.sender_id == other.id, Message.recipient_id == user.id, Message.read_at.is_(None)
    ).update({"read_at": utcnow()}, synchronize_session=False)
    db.commit()
    query = db.query(Message).filter(_pair(user.id, other.id))
    if after_id:
        query = query.filter(Message.id > after_id)
        rows = query.order_by(Message.id).all()
    else:
        rows = list(reversed(query.order_by(Message.id.desc()).limit(200).all()))
    return [message_dict(row, user.id) for row in rows]


def send(db: Session, user: User, other: User, body: str) -> dict:
    if not can_chat(user, other):
        raise PermissionError("You can only message between a student and staff.")
    text = body.strip()
    if not text:
        raise ValueError("Write a message first.")
    if len(text) > MAX_LENGTH:
        raise ValueError(f"Messages can be up to {MAX_LENGTH} characters.")
    message = Message(sender_id=user.id, recipient_id=other.id, body=text)
    db.add(message)
    db.commit()
    db.refresh(message)
    return message_dict(message, user.id)


def unread_count(db: Session, user: User) -> int:
    return db.query(Message).filter(Message.recipient_id == user.id, Message.read_at.is_(None)).count()
