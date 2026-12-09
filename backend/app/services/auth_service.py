from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.user import User
from app.schemas.auth import TERMS_VERSION, RegisterRequest
from app.services.password import hash_password


class EmailAlreadyRegistered(Exception):
    pass


def register_user(db: Session, data: RegisterRequest) -> User:
    if db.scalar(select(User.id).where(User.email == data.email)):
        raise EmailAlreadyRegistered

    user = User(
        email=data.email,
        display_name=data.name,
        role=data.role,
        password_hash=hash_password(data.password),
        terms_accepted_at=datetime.now(timezone.utc),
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