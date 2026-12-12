from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies import get_current_admin_user
from app.schemas.admin_avaliacoes import (
    AdminModerationIn,
    AdminModerationOut,
    AdminReviewReportOut,
)
from app.services import admin_avaliacoes as service

router = APIRouter(
    prefix="/admin/denuncias",
    tags=["admin-avaliacoes"],
    dependencies=[Depends(get_current_admin_user)],
)


@router.get("", response_model=list[AdminReviewReportOut])
def listar_denuncias(db: Session = Depends(get_db)):
    return service.list_active_review_reports(db)


@router.patch("/{report_id}", response_model=AdminModerationOut)
def moderar_denuncia(
    report_id: int,
    payload: AdminModerationIn,
    db: Session = Depends(get_db),
):
    try:
        return service.moderate_review_report(db, report_id, payload.action)
    except service.AdminReviewReportNotFoundError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Denúncia não encontrada ou já resolvida.",
        ) from None
    except service.AdminReviewAlreadyHiddenError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A avaliação já está oculta.",
        ) from None
