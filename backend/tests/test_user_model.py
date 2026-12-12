import uuid
from datetime import datetime

import pytest
from sqlalchemy import text
from sqlalchemy.dialects.postgresql import CITEXT
from sqlalchemy.exc import IntegrityError

from app.models import User


def make_user(**over):
    data = {
        "id": uuid.uuid4(),
        "email": "maria@example.com",
        "password_hash": "hash",
        "display_name": "Maria Silva",
        "role": "aluno",
    }
    data.update(over)
    return User(**data)


def test_user_table_has_required_schema():
    columns = User.__table__.c

    for name in ("email", "password_hash", "display_name", "role", "created_at"):
        assert name in columns
        assert not columns[name].nullable

    assert isinstance(columns.email.type, CITEXT)
    assert columns.email.unique
    assert columns.created_at.server_default is not None


def test_user_normalizes_email_in_model():
    user = make_user(email="  Maria.Silva@Example.COM  ")

    assert user.email == "maria.silva@example.com"


@pytest.mark.parametrize(
    "email",
    ["", "sem-arroba", "maria@", "@example.com", "maria @example.com"],
)
def test_user_rejects_invalid_email_in_model(email):
    with pytest.raises(ValueError):
        make_user(email=email)


@pytest.mark.parametrize("role", ["aluno", "instrutor", "admin"])
def test_user_persists_required_fields_and_supported_roles(db, role):
    user = make_user(email=f"{role}@example.com", role=role)
    db.add(user)
    db.flush()
    db.refresh(user)

    assert isinstance(user.id, uuid.UUID)
    assert user.email == f"{role}@example.com"
    assert user.password_hash == "hash"
    assert user.display_name == "Maria Silva"
    assert user.role == role
    assert isinstance(user.created_at, datetime)


def test_user_rejects_unsupported_role(db):
    db.add(make_user(role="gestor"))

    with pytest.raises(IntegrityError) as exc:
        db.flush()
    assert "ck_users_role" in str(exc.value)
    db.rollback()


def test_user_email_uniqueness_is_case_insensitive(db):
    db.add(make_user(email="maria@example.com"))
    db.flush()

    with pytest.raises(IntegrityError) as exc:
        db.execute(
            text(
                """
                INSERT INTO users (id, email, password_hash, display_name, role)
                VALUES (:id, 'MARIA@EXAMPLE.COM', 'hash', 'Outra Pessoa', 'aluno')
                """
            ),
            {"id": uuid.uuid4()},
        )
    assert "users_email_key" in str(exc.value)
    db.rollback()
