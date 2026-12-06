from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db, require_staff
from app.models import User
from app.services import notes

router = APIRouter(prefix="/notes", tags=["notes"])


def _run(action):
    try:
        return action()
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


def _flag(value: str) -> bool:
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _class_id(value: str | None) -> int | None:
    if value is None or value.strip().lower() in {"", "null", "none"}:
        return None
    try:
        return int(value)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="Choose a valid class.") from exc


async def _upload(file: UploadFile | None) -> tuple[bytes, str] | None:
    if file is None or not file.filename:
        return None
    data = await file.read(notes.MAX_PDF_BYTES + 1)
    return data, file.filename


def _fields(title: str, subject: str, body: str, class_id: str | None, pinned: str) -> dict:
    return {
        "title": title,
        "subject": subject,
        "body": body,
        "class_id": _class_id(class_id),
        "pinned": _flag(pinned),
    }


@router.get("")
def list_notes(
    class_id: int | None = None,
    search: str | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return notes.list_notes(db, user, class_id, search)


@router.get("/unread")
def unread(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return {"count": notes.unread_count(db, user)}


@router.post("", status_code=201)
async def create(
    title: str = Form(...),
    subject: str = Form(...),
    body: str = Form(""),
    class_id: str | None = Form(None),
    pinned: str = Form("false"),
    file: UploadFile | None = File(None),
    db: Session = Depends(get_db),
    user: User = Depends(require_staff),
):
    upload = await _upload(file)
    return _run(lambda: notes.create_note(db, user, _fields(title, subject, body, class_id, pinned), upload))


@router.put("/{note_id}")
async def update(
    note_id: int,
    title: str = Form(...),
    subject: str = Form(...),
    body: str = Form(""),
    class_id: str | None = Form(None),
    pinned: str = Form("false"),
    remove_file: str = Form("false"),
    file: UploadFile | None = File(None),
    db: Session = Depends(get_db),
    user: User = Depends(require_staff),
):
    upload = await _upload(file)
    return _run(
        lambda: notes.update_note(
            db, user, note_id, _fields(title, subject, body, class_id, pinned), upload, _flag(remove_file)
        )
    )


@router.delete("/{note_id}", status_code=204)
def delete(note_id: int, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    _run(lambda: notes.delete_note(db, user, note_id))


@router.get("/{note_id}/file")
def download(note_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    path, filename = _run(lambda: notes.note_file(db, user, note_id))
    return FileResponse(path, media_type="application/pdf", filename=filename, content_disposition_type="inline")


@router.post("/{note_id}/read")
def read(note_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    _run(lambda: notes.mark_read(db, user, note_id))
    return {"ok": True}
