from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models import User
from app.services.auth_service import InvalidAuthToken, decode_token

_bearer = HTTPBearer(auto_error=False)


def _authentication_required() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Autenticação necessária.",
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_current_user_optional(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User | None:
    if credentials is None:
        return None

    try:
        user_id = decode_token(credentials.credentials, "access")
    except InvalidAuthToken:
        raise _authentication_required() from None

    user = db.get(User, user_id)
    if user is None or user.deleted_at is not None:
        raise _authentication_required()
    return user


def get_current_user(user: User | None = Depends(get_current_user_optional)) -> User:
    if user is None:
        raise _authentication_required()
    return user


def get_current_instructor_user(user: User = Depends(get_current_user)) -> User:
    if user.role != "instrutor":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Apenas instrutores podem acessar este recurso.",
        )
    return user


def get_current_student_user(user: User = Depends(get_current_user)) -> User:
    if user.role != "aluno":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Apenas alunos podem acessar este recurso.",
        )
    return user


def get_current_admin_user(user: User = Depends(get_current_user)) -> User:
    if user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Apenas administradores podem acessar este recurso.",
        )
    return user
