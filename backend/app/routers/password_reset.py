from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.password_reset import (
    ForgotPasswordRequest,
    PasswordResetMessageResponse,
    ResetPasswordRequest,
)
from app.services.password_reset_email import send_password_reset_email_safely
from app.services.password_reset_service import (
    InvalidPasswordResetToken,
    request_password_reset,
    reset_password,
)

router = APIRouter(prefix="/auth", tags=["auth"])

FORGOT_PASSWORD_MESSAGE = (
    "Se houver uma conta associada a este e-mail, enviaremos um link para redefinir a senha."
)
INVALID_RESET_TOKEN_MESSAGE = (
    "O link de redefinição é inválido ou expirou. Solicite um novo link."
)


@router.post(
    "/forgot-password",
    response_model=PasswordResetMessageResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
def forgot_password(
    payload: ForgotPasswordRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    raw_token = request_password_reset(db, payload)
    if raw_token is not None:
        background_tasks.add_task(
            send_password_reset_email_safely, payload.email, raw_token
        )
    return PasswordResetMessageResponse(message=FORGOT_PASSWORD_MESSAGE)


@router.post("/reset-password", response_model=PasswordResetMessageResponse)
def reset_user_password(
    payload: ResetPasswordRequest, db: Session = Depends(get_db)
):
    try:
        reset_password(db, payload)
    except InvalidPasswordResetToken:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "invalid_reset_token",
                "message": INVALID_RESET_TOKEN_MESSAGE,
            },
        ) from None
    return PasswordResetMessageResponse(message="Senha redefinida com sucesso.")
