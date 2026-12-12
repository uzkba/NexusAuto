import logging
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies import get_current_admin_user
from app.models import User
from app.schemas.admin_credenciamento import (
    AdminAccreditationDecisionIn,
    AdminAccreditationDecisionOut,
    AdminAccreditationDocumentOut,
    AdminAccreditationListItem,
)
from app.services import admin_credenciamento_service as service
from app.services import notification_service, storage

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/admin/credenciamentos", tags=["admin-credenciamentos"])


@router.get("", response_model=list[AdminAccreditationListItem])
def listar_credenciamentos(
    status: Literal["pendente"] = Query(default="pendente"),
    db: Session = Depends(get_db),
    _admin: User = Depends(get_current_admin_user),
):
    return service.list_pending_submissions(db)


@router.get("/{submission_id}/documento", response_model=AdminAccreditationDocumentOut)
def obter_documento_credenciamento(
    submission_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(get_current_admin_user),
):
    try:
        file_key = service.get_submission_document_key(db, submission_id)
        url = storage.generate_accreditation_download_url(file_key)
    except service.AccreditationNotFoundError:
        raise HTTPException(status_code=404, detail="Credenciamento não encontrado.") from None
    except (
        service.AccreditationDocumentNotFoundError,
        storage.StorageFileNotFoundError,
    ):
        raise HTTPException(status_code=404, detail="Documento não encontrado.") from None
    except storage.StorageUnavailableError:
        raise HTTPException(
            status_code=503, detail="Armazenamento de arquivos indisponível."
        ) from None
    return AdminAccreditationDocumentOut(
        url=url,
        expires_in=storage.ACCREDITATION_DOWNLOAD_EXPIRES_IN,
    )


@router.patch("/{submission_id}", response_model=AdminAccreditationDecisionOut)
def decidir_credenciamento(
    submission_id: int,
    payload: AdminAccreditationDecisionIn,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin_user),
    notification_session_factory=Depends(
        notification_service.get_notification_session_factory
    ),
):
    try:
        result = service.decide_submission(db, submission_id, admin.id, payload)
    except service.AccreditationNotFoundError:
        raise HTTPException(status_code=404, detail="Credenciamento não encontrado.") from None
    except service.AccreditationDecisionConflictError:
        raise HTTPException(
            status_code=409, detail="Este credenciamento já foi analisado."
        ) from None

    try:
        notification_service.schedule_accreditation_decision(
            background_tasks,
            instructor_id=result.instructor_id,
            submission_id=result.id,
            decision=result.status,
            rejection_reason=result.rejection_reason,
            session_factory=notification_session_factory,
        )
    except Exception:
        # A decisão já foi commitada; uma falha de notificação não pode revertê-la.
        logger.exception("Falha ao agendar notificação do credenciamento %s", result.id)
    return result
