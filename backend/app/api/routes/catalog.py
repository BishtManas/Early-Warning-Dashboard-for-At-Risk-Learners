from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db, require_admin
from app.models import AcademicTerm, AuditLog, User
from app.schemas.requests import SettingsUpdate
from app.services.academics import (
    current_data_week,
    get_current_term,
    get_settings_dict,
    save_settings_dict,
    term_public,
)
from app.services.analytics import classes_payload
from app.services.audit import write_audit
from app.services.model_service import train_demo_model
from app.services.notifications import rebuild_notifications
from app.services.risk_engine import DISCLAIMER, validate_settings
from app.services.academics import recompute_all

router = APIRouter(tags=["catalog"])


@router.get("/meta")
def meta(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    term = get_current_term(db)
    week = current_data_week(db, term)
    from app.models import Notification

    unread = db.query(Notification).filter_by(user_id=user.id, is_read=False).count()
    return {
        "user": {
            "id": user.id,
            "email": user.email,
            "full_name": user.full_name,
            "role": user.role,
        },
        "term": term_public(term, week),
        "classes": classes_payload(db),
        "unread_notifications": unread,
        "disclaimer": DISCLAIMER,
    }


@router.get("/classes")
def classes(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return classes_payload(db)


@router.get("/terms")
def terms(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    rows = db.query(AcademicTerm).order_by(AcademicTerm.id).all()
    return [term_public(row, current_data_week(db, row) if row.is_current else None) for row in rows]


@router.get("/settings")
def get_settings(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return {"settings": get_settings_dict(db), "disclaimer": DISCLAIMER}


@router.put("/settings")
def update_settings(
    payload: SettingsUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin),
):
    try:
        cleaned = validate_settings(payload.model_dump())
        save_settings_dict(db, cleaned)
        recompute_all(db)
        rebuild_notifications(db)
        train_demo_model(db)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    write_audit(db, user.id, "update_settings", "settings", "risk", "Risk thresholds were updated and scores recalculated.")
    db.commit()
    return {"settings": cleaned, "message": "Scores were recalculated for every student."}


@router.get("/audit")
def audit(db: Session = Depends(get_db), _: User = Depends(require_admin)):
    rows = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(40).all()
    return [
        {
            "id": row.id,
            "action": row.action,
            "entity_type": row.entity_type,
            "entity_id": row.entity_id,
            "details": row.details,
            "created_at": row.created_at.isoformat() if row.created_at else None,
            "user_id": row.user_id,
        }
        for row in rows
    ]
