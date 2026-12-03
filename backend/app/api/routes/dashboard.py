from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.models import User
from app.services.analytics import attention_list, dashboard_summary, dashboard_trends

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/summary")
def summary(class_id: int | None = None, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return dashboard_summary(db, class_id)


@router.get("/trends")
def trends(class_id: int | None = None, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return dashboard_trends(db, class_id)


@router.get("/attention")
def attention(
    class_id: int | None = None,
    limit: int = 8,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return attention_list(db, class_id, min(max(limit, 1), 30))
