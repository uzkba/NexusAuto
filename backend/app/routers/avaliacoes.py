from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies import get_current_student_user
from app.models import User
from app.schemas.review import MyReviewStatusOut, ReviewIn, ReviewOut, ReviewReportIn
from app.services import notification_service
from app.services import review_service as service

router = APIRouter(
    prefix="/instrutores/{instructor_id}/avaliacoes",
    tags=["avaliacoes"],
)

_MSG_INSTRUCTOR_NOT_FOUND = "Instrutor não encontrado."
_MSG_CONTACT_REQUIRED = (
    "Você precisa entrar em contato com o instrutor via WhatsApp antes de avaliá-lo."
)
_MSG_ALREADY_REVIEWED = (
    "Você já avaliou este instrutor. Use a opção de editar avaliação."
)
_MSG_REVIEW_NOT_FOUND = "Avaliação não encontrada."
_MSG_STUDENT_PROFILE_REQUIRED = "Complete seu perfil de aluno para denunciar uma avaliação."


@router.get("/minha", response_model=MyReviewStatusOut)
def obter_minha_avaliacao(
    instructor_id: UUID,
    user: User = Depends(get_current_student_user),
    db: Session = Depends(get_db),
):
    try:
        return service.get_my_review_status(db, user.id, instructor_id)
    except service.InstructorNotFoundError:
        raise HTTPException(status_code=404, detail=_MSG_INSTRUCTOR_NOT_FOUND) from None


@router.post("", response_model=ReviewOut, status_code=status.HTTP_201_CREATED)
def criar_avaliacao(
    instructor_id: UUID,
    payload: ReviewIn,
    background_tasks: BackgroundTasks,
    user: User = Depends(get_current_student_user),
    db: Session = Depends(get_db),
    notification_session_factory=Depends(
        notification_service.get_notification_session_factory
    ),
):
    try:
        review = service.create_review(db, user.id, instructor_id, payload)
    except service.InstructorNotFoundError:
        raise HTTPException(status_code=404, detail=_MSG_INSTRUCTOR_NOT_FOUND) from None
    except service.ContactRequiredError:
        raise HTTPException(status_code=403, detail=_MSG_CONTACT_REQUIRED) from None
    except service.ReviewAlreadyExistsError:
        raise HTTPException(status_code=409, detail=_MSG_ALREADY_REVIEWED) from None
    notification_service.schedule_new_review(
        background_tasks,
        review.id,
        session_factory=notification_session_factory,
    )
    return review


@router.put("/minha", response_model=ReviewOut)
def atualizar_minha_avaliacao(
    instructor_id: UUID,
    payload: ReviewIn,
    user: User = Depends(get_current_student_user),
    db: Session = Depends(get_db),
):
    try:
        return service.update_review(db, user.id, instructor_id, payload)
    except service.InstructorNotFoundError:
        raise HTTPException(status_code=404, detail=_MSG_INSTRUCTOR_NOT_FOUND) from None
    except service.ContactRequiredError:
        raise HTTPException(status_code=403, detail=_MSG_CONTACT_REQUIRED) from None
    except service.ReviewNotFoundError:
        raise HTTPException(status_code=404, detail=_MSG_REVIEW_NOT_FOUND) from None


@router.post("/{review_id}/denuncias", status_code=status.HTTP_202_ACCEPTED)
def denunciar_avaliacao(
    instructor_id: UUID,
    review_id: int,
    payload: ReviewReportIn,
    user: User = Depends(get_current_student_user),
    db: Session = Depends(get_db),
):
    try:
        service.report_review(db, user.id, instructor_id, review_id, payload.reason)
    except service.InstructorNotFoundError:
        raise HTTPException(status_code=404, detail=_MSG_INSTRUCTOR_NOT_FOUND) from None
    except service.StudentProfileRequiredError:
        raise HTTPException(status_code=403, detail=_MSG_STUDENT_PROFILE_REQUIRED) from None
    except service.ReviewReportNotFoundError:
        raise HTTPException(status_code=404, detail=_MSG_REVIEW_NOT_FOUND) from None
    except service.ReviewAlreadyReportedError:
        raise HTTPException(
            status_code=409, detail="Você já denunciou esta avaliação."
        ) from None
    return {"message": "Denúncia enviada para moderação."}
