"""Study notes teachers share with a class, or with every class.

A note can be plain text, a PDF, or both. The PDF is saved under
backend/uploads/notes with a random name. The database only stores that name,
the original file name, and the size.
"""

from __future__ import annotations

import re
import uuid
from pathlib import Path

from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.models import Note, NoteRead, SchoolClass, Student, User
from app.services.audit import write_audit

STAFF_ROLES = ("admin", "teacher")
MAX_TITLE = 160
MAX_SUBJECT = 80
MAX_BODY = 20000
MAX_PDF_BYTES = 10 * 1024 * 1024
UPLOAD_DIR = Path(__file__).resolve().parents[2] / "uploads" / "notes"
_STORED_NAME = re.compile(r"^[0-9a-f]{32}\.pdf$")


def _visible_query(db: Session, user: User):
    query = db.query(Note).options(joinedload(Note.author), joinedload(Note.school_class))
    if user.role == "student":
        student = db.get(Student, user.student_id)
        class_id = student.class_id if student else -1
        query = query.filter(or_(Note.class_id.is_(None), Note.class_id == class_id))
    return query


def note_dict(note: Note, user: User, read_ids: set[int]) -> dict:
    return {
        "id": note.id,
        "title": note.title,
        "subject": note.subject,
        "body": note.body,
        "pinned": note.pinned,
        "class_id": note.class_id,
        "class_name": note.school_class.name if note.school_class else "All classes",
        "author_id": note.author_id,
        "author_name": note.author.full_name if note.author else "Former staff member",
        "created_at": note.created_at.isoformat() + "Z",
        "updated_at": note.updated_at.isoformat() + "Z",
        "is_new": user.role == "student" and note.id not in read_ids,
        "can_edit": user.role == "admin" or (user.role == "teacher" and note.author_id == user.id),
        "has_file": bool(note.stored_name),
        "file_name": note.file_name,
        "file_size": note.file_size,
    }


def list_notes(db: Session, user: User, class_id: int | None = None, search: str | None = None) -> dict:
    query = _visible_query(db, user)
    if class_id is not None and user.role in STAFF_ROLES:
        query = query.filter(or_(Note.class_id == class_id, Note.class_id.is_(None)))
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(Note.title.ilike(term), Note.subject.ilike(term), Note.body.ilike(term), Note.file_name.ilike(term))
        )
    notes = query.order_by(Note.pinned.desc(), Note.created_at.desc(), Note.id.desc()).all()
    read_ids = {note_id for (note_id,) in db.query(NoteRead.note_id).filter(NoteRead.user_id == user.id)}
    items = [note_dict(note, user, read_ids) for note in notes]
    return {
        "items": items,
        "subjects": sorted({note.subject for note in notes}),
        "unread": sum(1 for item in items if item["is_new"]),
    }


def unread_count(db: Session, user: User) -> int:
    if user.role != "student":
        return 0
    read_ids = {note_id for (note_id,) in db.query(NoteRead.note_id).filter(NoteRead.user_id == user.id)}
    return sum(1 for (note_id,) in _visible_query(db, user).with_entities(Note.id) if note_id not in read_ids)


def _clean(payload: dict, has_file: bool) -> dict:
    title = str(payload.get("title") or "").strip()
    subject = str(payload.get("subject") or "").strip()
    body = str(payload.get("body") or "").strip()
    if not title:
        raise ValueError("Give the note a title.")
    if not subject:
        raise ValueError("Add a subject so students can find the note.")
    if not body and not has_file:
        raise ValueError("Write the note, or attach a PDF.")
    if len(title) > MAX_TITLE or len(subject) > MAX_SUBJECT or len(body) > MAX_BODY:
        raise ValueError("That note is too long.")
    return {"title": title, "subject": subject, "body": body, "pinned": bool(payload.get("pinned"))}


def _safe_filename(name: str) -> str:
    base = Path(name or "note.pdf").name
    base = re.sub(r"[^\w.\- ()]+", "", base).strip(" .") or "note.pdf"
    if not base.lower().endswith(".pdf"):
        base += ".pdf"
    return base[:180]


def _unlink(stored_name: str | None) -> None:
    if not stored_name or not _STORED_NAME.match(stored_name):
        return
    path = UPLOAD_DIR / stored_name
    if path.is_file():
        path.unlink()


def save_pdf_bytes(data: bytes, original_name: str) -> tuple[str, str, int]:
    """Check that `data` is a PDF and save it. Returns the display name, stored name, and size."""
    if len(data) > MAX_PDF_BYTES:
        raise ValueError("That PDF is larger than 10 MB. Please upload a smaller file.")
    if len(data) < 5 or not data.startswith(b"%PDF"):
        raise ValueError("Only PDF files can be attached.")
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid.uuid4().hex}.pdf"
    (UPLOAD_DIR / stored_name).write_bytes(data)
    return _safe_filename(original_name), stored_name, len(data)


def _check_class(db: Session, class_id: int | None) -> None:
    if class_id is not None and db.get(SchoolClass, class_id) is None:
        raise LookupError("Class not found.")


def _editable(db: Session, user: User, note_id: int) -> Note:
    note = db.get(Note, note_id)
    if note is None:
        raise LookupError("Note not found.")
    if not (user.role == "admin" or note.author_id == user.id):
        raise PermissionError("Only the teacher who wrote this note, or an administrator, can change it.")
    return note


def _attach(note: Note, saved: tuple[str, str, int] | None, remove: bool) -> str | None:
    """Point the note at a newly saved PDF, or clear the old one. Returns the old file to delete."""
    previous = note.stored_name
    if saved is not None:
        note.file_name, note.stored_name, note.file_size = saved
        return previous
    if remove and previous:
        note.file_name = None
        note.stored_name = None
        note.file_size = None
        return previous
    return None


def create_note(db: Session, user: User, payload: dict, upload: tuple[bytes, str] | None = None) -> dict:
    class_id = payload.get("class_id")
    _check_class(db, class_id)
    saved = save_pdf_bytes(*upload) if upload else None
    try:
        fields = _clean(payload, saved is not None)
    except ValueError:
        if saved:
            _unlink(saved[1])
        raise
    note = Note(author_id=user.id, class_id=class_id, **fields)
    if saved:
        note.file_name, note.stored_name, note.file_size = saved
    db.add(note)
    db.flush()
    detail = f"Shared note '{note.title}'."
    if saved:
        detail = f"Shared note '{note.title}' with PDF {note.file_name}."
    write_audit(db, user.id, "create_note", "note", str(note.id), detail)
    db.commit()
    db.refresh(note)
    return note_dict(note, user, set())


def update_note(
    db: Session,
    user: User,
    note_id: int,
    payload: dict,
    upload: tuple[bytes, str] | None = None,
    remove_file: bool = False,
) -> dict:
    note = _editable(db, user, note_id)
    class_id = payload.get("class_id")
    _check_class(db, class_id)
    saved = save_pdf_bytes(*upload) if upload else None
    will_have_file = saved is not None or (bool(note.stored_name) and not remove_file)
    try:
        fields = _clean(payload, will_have_file)
    except ValueError:
        if saved:
            _unlink(saved[1])
        raise
    for key, value in fields.items():
        setattr(note, key, value)
    note.class_id = class_id
    old_file = _attach(note, saved, remove_file)
    write_audit(db, user.id, "update_note", "note", str(note.id), f"Edited note '{note.title}'.")
    db.commit()
    _unlink(old_file)
    db.refresh(note)
    return note_dict(note, user, set())


def delete_note(db: Session, user: User, note_id: int) -> None:
    note = _editable(db, user, note_id)
    stored_name = note.stored_name
    write_audit(db, user.id, "delete_note", "note", str(note.id), f"Deleted note '{note.title}'.")
    db.delete(note)
    db.commit()
    _unlink(stored_name)


def note_file(db: Session, user: User, note_id: int) -> tuple[Path, str]:
    note = _visible_query(db, user).filter(Note.id == note_id).first()
    if note is None or not note.stored_name or not _STORED_NAME.match(note.stored_name):
        raise LookupError("This note has no PDF.")
    path = (UPLOAD_DIR / note.stored_name).resolve()
    if path.parent != UPLOAD_DIR.resolve() or not path.is_file():
        raise LookupError("This note has no PDF.")
    return path, note.file_name or "note.pdf"


def mark_read(db: Session, user: User, note_id: int) -> None:
    if user.role != "student":
        return
    if _visible_query(db, user).filter(Note.id == note_id).first() is None:
        raise LookupError("Note not found.")
    if db.query(NoteRead).filter_by(note_id=note_id, user_id=user.id).first() is None:
        db.add(NoteRead(note_id=note_id, user_id=user.id))
        db.commit()
