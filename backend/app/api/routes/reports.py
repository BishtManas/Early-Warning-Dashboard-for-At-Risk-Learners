from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.models import User
from app.services.reports import REPORTS, build_report, report_csv, report_pdf

router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("")
def catalog(_: User = Depends(get_current_user)):
    return [{"type": key, "title": title} for key, title in REPORTS.items()]


@router.get("/{report_type}")
def preview(
    report_type: str,
    class_id: int | None = None,
    from_date: date | None = None,
    to_date: date | None = None,
    export: str | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    del user
    try:
        report = build_report(db, report_type, class_id, from_date, to_date)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    if export == "csv":
        body = report_csv(report)
        filename = f"{report_type}.csv"
        return Response(
            content=body,
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    if export == "pdf":
        body = report_pdf(report)
        filename = f"{report_type}.pdf"
        return Response(
            content=body,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    return report
