from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.models import User
from app.services.analytics import ensure_known_category, risk_analysis, semester_replay
from app.services.risk_engine import DISCLAIMER

router = APIRouter(tags=["risk"])


@router.get("/risk/analysis")
def analysis(
    sort: str = "highest_risk",
    category: str | None = None,
    class_id: int | None = None,
    search: str | None = None,
    view: str | None = None,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    if sort not in {"highest_risk", "fastest_decline", "improving"}:
        raise HTTPException(status_code=400, detail="Sort must be highest_risk, fastest_decline, or improving.")
    if view not in {None, "", "improving", "newly_high"}:
        raise HTTPException(status_code=400, detail="View must be improving or newly_high.")
    try:
        category = ensure_known_category(category)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    payload = risk_analysis(db, sort, category, class_id, search, view or None)
    payload["disclaimer"] = DISCLAIMER
    return payload


@router.get("/replay")
def replay(
    week: int = 1,
    class_id: int | None = None,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return semester_replay(db, week, class_id)
