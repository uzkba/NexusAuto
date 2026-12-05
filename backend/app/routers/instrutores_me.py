from fastapi import APIRouter, Depends, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.errors import validation_response
from app.dependencies import get_current_instructor_user
from app.models import User
from app.schemas.instructor_profile import InstructorProfileIn, InstructorProfileOut
from app.services import instructor_profile_service as service
from app.services import storage

router = APIRouter(prefix="/instrutores/me", tags=["instrutor-perfil"])


@router.get("", response_model=InstructorProfileOut)
def obter_meu_perfil(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_instructor_user),
):
    try:
        return service.get_profile(db, user)
    except service.ProfileNotFoundError:
        raise HTTPException(status_code=404, detail="Perfil ainda não cadastrado.") from None


@router.put("", response_model=InstructorProfileOut)
def salvar_meu_perfil(
    data: InstructorProfileIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_instructor_user),
):
    try:
        return service.save_profile(db, user, data)
    except service.InvalidReferenceError as exc:
        db.rollback()
        return validation_response([{"field": exc.field, "message": exc.message}])

@router.post("/credenciamento/arquivo", status_code=201)
def enviar_arquivo_credenciamento(
    file: UploadFile,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_instructor_user),
):
    try:
        data, mime = storage.validate_upload(file)
        sub = service.attach_accreditation_file(db, user.id, data, mime)
    except storage.InvalidFileError as exc:
        return validation_response([{"field": "file", "message": exc.message}])
    except service.ProfileNotFoundError:
        raise HTTPException(status_code=404, detail="Perfil ainda não cadastrado.") from None
    except storage.StorageUnavailableError:
        raise HTTPException(
            status_code=503, detail="Armazenamento de arquivos indisponível."
        ) from None
    # Nunca devolver file_key: o teste do perfil público proíbe esse campo na saída.
    return {"id": sub.id, "status": sub.status}