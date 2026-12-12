from fastapi import APIRouter, Cookie, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.models import User
from app.schemas.auth import (
    AuthUser,
    LoginRequest,
    RegisterRequest,
    RegisterResponse,
    TokenResponse,
)
from app.services.auth_service import (
    EmailAlreadyRegistered,
    InvalidAuthToken,
    authenticate_user,
    create_access_token,
    create_refresh_token,
    decode_token,
    register_user,
)

router = APIRouter(prefix="/auth", tags=["auth"])

_REFRESH_COOKIE = "refresh_token"
_COOKIE_PATH = "/auth"


def _secure_cookie() -> bool:
    return settings.frontend_origin.startswith("https://")


def _set_refresh_cookie(response: Response, user: User) -> None:
    response.set_cookie(
        key=_REFRESH_COOKIE,
        value=create_refresh_token(user),
        max_age=settings.refresh_token_days * 24 * 60 * 60,
        path=_COOKIE_PATH,
        secure=_secure_cookie(),
        httponly=True,
        samesite="lax",
    )


def _token_response(user: User) -> TokenResponse:
    return TokenResponse(
        access_token=create_access_token(user),
        user=AuthUser(
            id=user.id,
            name=user.display_name,
            email=user.email,
            role=user.role,
        ),
    )


def _invalid_credentials() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="E-mail ou senha inválidos.",
        headers={"WWW-Authenticate": "Bearer"},
    )


def _invalid_refresh_token() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Sessão expirada. Faça login novamente.",
        headers={"WWW-Authenticate": "Bearer"},
    )


@router.post("/register", response_model=RegisterResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    try:
        user = register_user(db, payload)
    except EmailAlreadyRegistered:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "email_already_registered",
                "message": "Este e-mail já está cadastrado. Tente entrar ou recuperar sua senha.",
            },
        )
    return RegisterResponse(id=user.id, name=user.display_name, email=user.email, role=user.role)


@router.post("/login", response_model=TokenResponse)
def login(
    payload: LoginRequest,
    response: Response,
    db: Session = Depends(get_db),
):
    user = authenticate_user(db, payload.email, payload.password)
    if user is None:
        raise _invalid_credentials()

    _set_refresh_cookie(response, user)
    return _token_response(user)


@router.post("/refresh", response_model=TokenResponse)
def refresh(
    response: Response,
    refresh_token: str | None = Cookie(default=None),
    db: Session = Depends(get_db),
):
    if not refresh_token:
        raise _invalid_refresh_token()

    try:
        user_id = decode_token(refresh_token, "refresh")
    except InvalidAuthToken:
        raise _invalid_refresh_token() from None

    user = db.get(User, user_id)
    if user is None or user.deleted_at is not None:
        raise _invalid_refresh_token()

    _set_refresh_cookie(response, user)
    return _token_response(user)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(response: Response):
    response.delete_cookie(
        key=_REFRESH_COOKIE,
        path=_COOKIE_PATH,
        secure=_secure_cookie(),
        httponly=True,
        samesite="lax",
    )
