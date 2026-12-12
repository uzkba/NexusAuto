from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies import get_current_student_user
from app.models import User
from app.schemas.contact_log import ContactLogOut
from app.services import contact_log_service as service

router = APIRouter(prefix="/instrutores", tags=["contatos"])


@router.post(
    "/{instructor_id}/contato",
    response_model=ContactLogOut,
    status_code=status.HTTP_201_CREATED,
)
def registrar_contato(
    instructor_id: UUID,
    user: User = Depends(get_current_student_user),
    db: Session = Depends(get_db),
):
    try:
        return service.create_contact_log(db, user.id, instructor_id)
    except service.InstructorNotFoundError:
        raise HTTPException(status_code=404, detail="Instrutor não encontrado.") from None
    except service.StudentProfileRequiredError:
        raise HTTPException(
            status_code=403,
            detail="Complete seu perfil de aluno para registrar um contato.",
        ) from None
