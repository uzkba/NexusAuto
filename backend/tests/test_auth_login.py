import uuid
from datetime import UTC, datetime

import pytest
from fastapi import HTTPException

from app.core.config import settings
from app.dependencies import get_current_admin_user
from app.models import User
from app.services.auth_service import (
    InvalidAuthToken,
    create_access_token,
    create_refresh_token,
    decode_token,
)
from app.services.password import hash_password

PASSWORD = "senha1234"


@pytest.fixture(autouse=True)
def jwt_secret(monkeypatch):
    monkeypatch.setattr(settings, "jwt_secret", "0123456789abcdef0123456789abcdef")


def make_user(db, role="aluno", deleted=False):
    uid = uuid.uuid4()
    user = User(
        id=uid,
        email=f"{uid}@test.dev",
        password_hash=hash_password(PASSWORD),
        display_name=f"Teste {role}",
        role=role,
        deleted_at=datetime.now(UTC) if deleted else None,
    )
    db.add(user)
    db.commit()
    return user


def login(client, user):
    return client.post("/auth/login", json={"email": user.email, "password": PASSWORD})


@pytest.mark.parametrize("role", ["aluno", "instrutor", "admin"])
def test_login_returns_valid_access_token_for_every_role(client, db, role):
    user = make_user(db, role)

    response = login(client, user)

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["user"] == {
        "id": str(user.id),
        "name": user.display_name,
        "email": user.email,
        "role": role,
    }
    assert "password" not in body and "password_hash" not in body
    assert decode_token(body["access_token"], "access") == user.id
    cookie = response.headers["set-cookie"]
    assert "refresh_token=" in cookie
    assert "HttpOnly" in cookie
    assert "SameSite=lax" in cookie


@pytest.mark.parametrize("password", ["senha-errada", "outra1234"])
def test_login_rejects_invalid_password(client, db, password):
    user = make_user(db)

    response = client.post("/auth/login", json={"email": user.email, "password": password})

    assert response.status_code == 401
    assert "password_hash" not in response.text


def test_login_rejects_unknown_and_deleted_users(client, db):
    unknown = client.post("/auth/login", json={"email": "ninguem@test.dev", "password": PASSWORD})
    deleted_user = make_user(db, deleted=True)
    deleted = login(client, deleted_user)

    assert unknown.status_code == 401
    assert deleted.status_code == 401


def test_protected_route_requires_bearer_token(client, db):
    user = make_user(db)
    token = create_access_token(user)

    missing = client.get("/students/me/profile")
    malformed = client.get("/students/me/profile", headers={"Authorization": "Bearer invalido"})
    valid = client.get("/students/me/profile", headers={"Authorization": f"Bearer {token}"})

    assert missing.status_code == 401
    assert malformed.status_code == 401
    assert valid.status_code == 200


def test_protected_route_rejects_deleted_user(client, db):
    user = make_user(db)
    token = create_access_token(user)
    user.deleted_at = datetime.now(UTC)
    db.commit()

    response = client.get("/students/me/profile", headers={"Authorization": f"Bearer {token}"})

    assert response.status_code == 401


@pytest.mark.parametrize(
    ("role", "path"),
    [
        ("instrutor", "/students/me/profile"),
        ("aluno", "/instrutores/me"),
        ("admin", "/students/me/profile"),
    ],
)
def test_role_guards_return_403_for_wrong_role(client, db, role, path):
    token = create_access_token(make_user(db, role))

    response = client.get(path, headers={"Authorization": f"Bearer {token}"})

    assert response.status_code == 403


def test_admin_guard_accepts_only_admin(db):
    admin = make_user(db, "admin")
    student = make_user(db, "aluno")

    assert get_current_admin_user(admin) is admin
    with pytest.raises(HTTPException) as exc_info:
        get_current_admin_user(student)
    assert exc_info.value.status_code == 403


def test_refresh_and_logout_manage_http_only_cookie(client, db):
    user = make_user(db)
    assert login(client, user).status_code == 200

    refreshed = client.post("/auth/refresh")

    assert refreshed.status_code == 200
    assert decode_token(refreshed.json()["access_token"], "access") == user.id
    assert "HttpOnly" in refreshed.headers["set-cookie"]

    logged_out = client.post("/auth/logout")

    assert logged_out.status_code == 204
    assert 'refresh_token=""' in logged_out.headers["set-cookie"]
    assert client.post("/auth/refresh").status_code == 401


def test_access_and_refresh_tokens_are_not_interchangeable(client, db):
    user = make_user(db)
    access = create_access_token(user)
    refresh = create_refresh_token(user)

    assert decode_token(refresh, "refresh") == user.id
    with pytest.raises(InvalidAuthToken):
        decode_token(access, "refresh")
    with pytest.raises(InvalidAuthToken):
        decode_token(refresh, "access")

    response = client.get("/students/me/profile", headers={"Authorization": f"Bearer {refresh}"})
    assert response.status_code == 401
