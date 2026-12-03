from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db, require_admin
from app.models import User
from app.services.academics import get_current_term, get_settings_dict, replace_student_risk
from app.services.audit import write_audit
from app.services.importer import import_csv
from app.services.model_service import train_demo_model
from app.services.notifications import rebuild_notifications
from app.services.reports import template_csv
from app.services.seed_service import reset_and_seed
from app.models import Student

router = APIRouter(prefix="/data", tags=["data"])


@router.get("/template")
def template(_: User = Depends(get_current_user)):
    return Response(
        content=template_csv(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="student_import_template.csv"'},
    )


@router.post("/import")
async def upload_csv(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    raw = await file.read()
    try:
        result = import_csv(db, raw)
        term = get_current_term(db)
        settings = get_settings_dict(db)
        for student_id in result["student_ids"]:
            student = db.get(Student, student_id)
            if student is not None:
                replace_student_risk(db, student, term, settings)
        rebuild_notifications(db)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    write_audit(
        db,
        user.id,
        "import_csv",
        "import",
        file.filename or "upload.csv",
        f"Imported {result['imported_rows']} rows. {len(result['errors'])} rows were rejected.",
    )
    db.commit()
    result.pop("student_ids", None)
    return result


@router.post("/generate")
def generate(db: Session = Depends(get_db), user: User = Depends(require_admin)):
    actor = user.full_name
    summary = reset_and_seed(db)
    admin = db.query(User).filter(User.email == "admin@ewd.edu").one_or_none()
    if admin is not None:
        write_audit(db, admin.id, "reset_demo", "database", None, f"{actor} regenerated the synthetic cohort.")
        db.commit()
    return {"message": "Synthetic cohort generated.", **summary}
