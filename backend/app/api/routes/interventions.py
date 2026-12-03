from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, get_db
from app.models import Intervention, InterventionFollowup, Student, User
from app.schemas.requests import InterventionCreate, InterventionUpdate
from app.services.academics import apply_before_snapshot, get_current_term, intervention_to_dict
from app.services.audit import write_audit
from app.services.notifications import rebuild_notifications
from app.utils.constants import INTERVENTION_STATUSES, INTERVENTION_TYPE_LABELS

router = APIRouter(prefix="/interventions", tags=["interventions"])


@router.get("/types")
def types(_: User = Depends(get_current_user)):
    return [{"value": key, "label": label} for key, label in INTERVENTION_TYPE_LABELS.items()]


@router.get("")
def list_interventions(
    status: str | None = None,
    class_id: int | None = None,
    search: str | None = None,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    term = get_current_term(db)
    query = (
        db.query(Intervention)
        .join(Student)
        .options(joinedload(Intervention.followups), joinedload(Intervention.student).joinedload(Student.class_group))
        .order_by(Intervention.intervention_date.desc())
    )
    if status:
        if status not in INTERVENTION_STATUSES:
            raise HTTPException(status_code=400, detail="Unknown status.")
        query = query.filter(Intervention.status == status)
    if class_id:
        query = query.filter(Student.class_id == class_id)
    if search:
        like = f"%{search.strip()}%"
        query = query.filter((Student.full_name.ilike(like)) | (Student.student_code.ilike(like)))
    rows = query.all()
    seen = set()
    items = []
    for row in rows:
        if row.id in seen:
            continue
        seen.add(row.id)
        items.append(intervention_to_dict(db, row, term))
    return {"items": items, "total": len(items)}


@router.post("")
def create_intervention(
    payload: InterventionCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _check(payload.intervention_type, payload.status)
    student = db.query(Student).options(joinedload(Student.class_group)).filter(Student.id == payload.student_id).one_or_none()
    if student is None:
        raise HTTPException(status_code=404, detail="Student not found.")
    term = get_current_term(db)
    intervention = Intervention(
        student_id=student.id,
        teacher_id=user.id,
        intervention_type=payload.intervention_type,
        intervention_date=payload.intervention_date,
        description=payload.description.strip(),
        mentor_name=payload.mentor_name.strip(),
        expected_improvement=payload.expected_improvement.strip(),
        follow_up_date=payload.follow_up_date,
        status=payload.status,
    )
    db.add(intervention)
    db.flush()
    apply_before_snapshot(db, intervention, term)
    write_audit(
        db,
        user.id,
        "create_intervention",
        "intervention",
        str(intervention.id),
        f"Recorded {payload.intervention_type} for {student.full_name}.",
    )
    rebuild_notifications(db)
    db.commit()
    db.refresh(intervention)
    intervention.student = student
    return intervention_to_dict(db, intervention, term)


@router.get("/{intervention_id}")
def get_intervention(
    intervention_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    intervention = _load(db, intervention_id)
    return intervention_to_dict(db, intervention, get_current_term(db))


@router.put("/{intervention_id}")
def update_intervention(
    intervention_id: int,
    payload: InterventionUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    intervention = _load(db, intervention_id)
    if payload.intervention_type:
        _check(payload.intervention_type, payload.status or intervention.status)
        intervention.intervention_type = payload.intervention_type
    if payload.status:
        _check(intervention.intervention_type, payload.status)
        intervention.status = payload.status
    if payload.description:
        intervention.description = payload.description.strip()
    if payload.mentor_name:
        intervention.mentor_name = payload.mentor_name.strip()
    if payload.expected_improvement:
        intervention.expected_improvement = payload.expected_improvement.strip()
    if payload.follow_up_date is not None:
        intervention.follow_up_date = payload.follow_up_date
    if payload.intervention_date:
        intervention.intervention_date = payload.intervention_date
        apply_before_snapshot(db, intervention, get_current_term(db))
    if payload.outcome_notes and payload.outcome_notes.strip():
        db.add(
            InterventionFollowup(
                intervention_id=intervention.id,
                followup_date=payload.follow_up_date or date.today(),
                notes=payload.outcome_notes.strip(),
                outcome="Noted by staff",
            )
        )
    write_audit(
        db,
        user.id,
        "update_intervention",
        "intervention",
        str(intervention.id),
        f"Updated intervention for {intervention.student.full_name}.",
    )
    rebuild_notifications(db)
    db.commit()
    return intervention_to_dict(db, _load(db, intervention.id), get_current_term(db))


@router.delete("/{intervention_id}")
def delete_intervention(
    intervention_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    intervention = _load(db, intervention_id)
    name = intervention.student.full_name
    db.delete(intervention)
    write_audit(db, user.id, "delete_intervention", "intervention", str(intervention_id), f"Removed an intervention for {name}.")
    rebuild_notifications(db)
    db.commit()
    return {"ok": True}


def _check(intervention_type: str, status: str) -> None:
    if intervention_type not in INTERVENTION_TYPE_LABELS:
        raise HTTPException(status_code=400, detail="Unknown intervention type.")
    if status not in INTERVENTION_STATUSES:
        raise HTTPException(status_code=400, detail="Status must be planned, in progress, or completed.")


def _load(db: Session, intervention_id: int) -> Intervention:
    intervention = (
        db.query(Intervention)
        .options(joinedload(Intervention.followups), joinedload(Intervention.student).joinedload(Student.class_group))
        .filter(Intervention.id == intervention_id)
        .first()
    )
    if intervention is None:
        raise HTTPException(status_code=404, detail="Intervention not found.")
    return intervention
