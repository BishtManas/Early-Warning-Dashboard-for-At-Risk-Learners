from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.models import User
from app.services.attendance import register_payload, save_register

router = APIRouter(prefix="/attendance", tags=["attendance"])


class MarkIn(BaseModel):
    student_id: int
    status: str


class RegisterIn(BaseModel):
    class_id: int
    week: int = Field(ge=1)
    session_number: int = Field(ge=1)
    marks: list[MarkIn]


@router.get("/register")
def get_register(class_id: int, week: int, session_number: int = 1, db: Session = Depends(get_db)):
    try:
        return register_payload(db, class_id, week, session_number)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.put("/register")
def put_register(payload: RegisterIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    try:
        return save_register(
            db,
            user,
            payload.class_id,
            payload.week,
            payload.session_number,
            [mark.model_dump() for mark in payload.marks],
        )
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=422, detail=str(exc)) from exc
