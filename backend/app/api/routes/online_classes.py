from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db, require_staff
from app.models import User
from app.services import online_classes

router = APIRouter(prefix="/online-classes", tags=["online-classes"])


class ClassIn(BaseModel):
    title: str
    subject: str
    description: str = ""
    class_id: int | None = None
    starts_at: str
    duration_minutes: int = 45


def _run(action):
    try:
        return action()
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("")
def list_classes(
    class_id: int | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return online_classes.list_classes(db, user, class_id)


@router.get("/live-count")
def live_count(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return {"count": online_classes.live_count(db, user)}


@router.get("/{class_id}")
def detail(class_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return _run(lambda: online_classes.class_detail(db, user, class_id))


@router.post("", status_code=201)
def create(payload: ClassIn, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    return _run(lambda: online_classes.create_class(db, user, payload.model_dump()))


@router.put("/{class_id}")
def update(class_id: int, payload: ClassIn, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    return _run(lambda: online_classes.update_class(db, user, class_id, payload.model_dump()))


@router.post("/{class_id}/start")
def start(class_id: int, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    return _run(lambda: online_classes.start_class(db, user, class_id))


@router.post("/{class_id}/end")
def end(class_id: int, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    return _run(lambda: online_classes.end_class(db, user, class_id))


@router.post("/{class_id}/cancel", status_code=204)
def cancel(class_id: int, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    _run(lambda: online_classes.cancel_class(db, user, class_id))


@router.post("/{class_id}/join")
def join(class_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return _run(lambda: online_classes.join_class(db, user, class_id))
