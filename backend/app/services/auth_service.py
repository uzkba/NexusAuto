import uuid
from datetime import UTC, datetime, timedelta
from typing import Literal

import jwt
from jwt.exceptions import InvalidTokenError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.user import User
from app.schemas.auth import TERMS_VERSION, RegisterRequest
from app.services.password import hash_password, verify_password

_ALGORITHM = "HS256"
TokenType = Literal["access", "refresh"]


class EmailAlreadyRegistered(Exception):
    pass


class InvalidAuthToken(Exception):
    pass


def register_user(db: Session, data: RegisterRequest) -> User:
    if db.scalar(select(User.id).where(User.email == data.email)):
        raise EmailAlreadyRegistered

    user = User(
        email=data.email,
        display_name=data.name,
        role=data.role,
        password_hash=hash_password(data.password),
        terms_accepted_at=datetime.now(UTC),
        terms_version=TERMS_VERSION,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise EmailAlreadyRegistered
    db.refresh(user)
    return user


def authenticate_user(db: Session, email: str, password: str) -> User | None:
    user = db.scalar(select(User).where(User.email == email))
    if user is None or user.deleted_at is not None:
        return None
    if not verify_password(password, user.password_hash):
        return None
    return user


def _create_token(user: User, token_type: TokenType, lifetime: timedelta) -> str:
    if not settings.jwt_secret:
        raise RuntimeError("JWT_SECRET não configurado.")

    now = datetime.now(UTC)
    payload = {
        "sub": str(user.id),
        "role": user.role,
        "type": token_type,
        "iat": now,
        "exp": now + lifetime,
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=_ALGORITHM)


def create_access_token(user: User) -> str:
    return _create_token(user, "access", timedelta(minutes=settings.access_token_minutes))


def create_refresh_token(user: User) -> str:
    return _create_token(user, "refresh", timedelta(days=settings.refresh_token_days))


def decode_token(token: str, expected_type: TokenType) -> uuid.UUID:
    if not settings.jwt_secret:
        raise InvalidAuthToken

    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret,
            algorithms=[_ALGORITHM],
            options={"require": ["exp", "sub", "type"]},
        )
        if payload["type"] != expected_type or not isinstance(payload["sub"], str):
            raise InvalidAuthToken
        return uuid.UUID(payload["sub"])
    except (InvalidTokenError, ValueError, TypeError, KeyError):
        raise InvalidAuthToken from None
