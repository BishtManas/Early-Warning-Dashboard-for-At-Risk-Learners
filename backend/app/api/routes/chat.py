from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.models import User
from app.services import chat

router = APIRouter(prefix="/chat", tags=["chat"])


class MessageIn(BaseModel):
    body: str


def _other(db: Session, user_id: int) -> User:
    other = db.get(User, user_id)
    if other is None:
        raise HTTPException(status_code=404, detail="That person was not found.")
    return other


@router.get("/contacts")
def contacts(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return chat.contacts(db, user)


@router.get("/unread")
def unread(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return {"count": chat.unread_count(db, user)}


@router.get("/messages/{user_id}")
def messages(
    user_id: int,
    after: int | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    try:
        return chat.thread(db, user, _other(db, user_id), after)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc


@router.post("/messages/{user_id}", status_code=201)
def send(
    user_id: int,
    payload: MessageIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    try:
        return chat.send(db, user, _other(db, user_id), payload.body)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
