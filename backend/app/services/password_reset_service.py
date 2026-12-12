import hashlib
import secrets
from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models.password_reset import PasswordResetToken
from app.models.user import User
from app.schemas.password_reset import ForgotPasswordRequest, ResetPasswordRequest
from app.services.password import hash_password

PASSWORD_RESET_TTL = timedelta(minutes=30)


class InvalidPasswordResetToken(Exception):
    pass


def hash_reset_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def request_password_reset(db: Session, data: ForgotPasswordRequest) -> str | None:
    user = db.scalar(
        select(User).where(User.email == data.email, User.deleted_at.is_(None))
    )
    if user is None:
        return None

    raw_token = secrets.token_urlsafe(32)
    reset_token = PasswordResetToken(
        user_id=user.id,
        token_hash=hash_reset_token(raw_token),
        expires_at=datetime.now(UTC) + PASSWORD_RESET_TTL,
    )
    db.add(reset_token)
    db.commit()
    return raw_token


def reset_password(db: Session, data: ResetPasswordRequest) -> None:
    now = datetime.now(UTC)
    user_id = db.scalar(
        update(PasswordResetToken)
        .where(
            PasswordResetToken.token_hash == hash_reset_token(data.token),
            PasswordResetToken.used_at.is_(None),
            PasswordResetToken.expires_at > now,
        )
        .values(used_at=now)
        .returning(PasswordResetToken.user_id)
    )
    if user_id is None:
        db.rollback()
        raise InvalidPasswordResetToken

    user = db.get(User, user_id)
    if user is None or user.deleted_at is not None:
        db.rollback()
        raise InvalidPasswordResetToken

    user.password_hash = hash_password(data.password)
    db.execute(
        update(PasswordResetToken)
        .where(
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.used_at.is_(None),
        )
        .values(used_at=now)
    )
    db.commit()
