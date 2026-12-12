from datetime import UTC, datetime, timedelta

import pytest

from app.core.config import settings
from app.models.password_reset import PasswordResetToken
from app.models.user import User
from app.routers.password_reset import FORGOT_PASSWORD_MESSAGE
from app.services.password import verify_password
from app.services.password_reset_email import (
    build_reset_url,
    send_password_reset_email,
)
from app.services.password_reset_service import hash_reset_token

REGISTER_PAYLOAD = {
    "name": "Maria Silva",
    "email": "maria@example.com",
    "password": "senha1234",
    "role": "aluno",
    "accepted_terms": True,
}


@pytest.fixture
def captured_emails(monkeypatch):
    messages = []

    def capture(email, token):
        messages.append({"email": email, "token": token})

    monkeypatch.setattr(
        "app.services.password_reset_email.send_password_reset_email", capture
    )
    return messages


def register(client, db, **patch):
    payload = {**REGISTER_PAYLOAD, **patch}
    response = client.post("/auth/register", json=payload)
    assert response.status_code == 201
    return db.query(User).filter_by(email=payload["email"].lower()).one()


def request_token(client, captured_emails, email=REGISTER_PAYLOAD["email"]):
    response = client.post("/auth/forgot-password", json={"email": email})
    assert response.status_code == 202
    assert len(captured_emails) == 1
    return captured_emails[0]["token"]


def test_forgot_password_is_generic_and_stores_only_token_hash(
    client, db, captured_emails
):
    register(client, db)

    known = client.post(
        "/auth/forgot-password", json={"email": "MARIA@example.com"}
    )
    unknown = client.post(
        "/auth/forgot-password", json={"email": "ninguem@example.com"}
    )

    assert known.status_code == unknown.status_code == 202
    assert known.json() == unknown.json() == {"message": FORGOT_PASSWORD_MESSAGE}
    assert len(captured_emails) == 1
    assert captured_emails[0]["email"] == "maria@example.com"

    raw_token = captured_emails[0]["token"]
    assert raw_token not in known.text
    stored = db.query(PasswordResetToken).one()
    assert stored.token_hash == hash_reset_token(raw_token)
    assert stored.token_hash != raw_token
    assert len(stored.token_hash) == 64
    assert stored.used_at is None
    remaining = stored.expires_at - datetime.now(UTC)
    assert timedelta(minutes=29) < remaining <= timedelta(minutes=30)


def test_forgot_password_email_failure_does_not_break_request(client, db, monkeypatch):
    register(client, db)

    def fail_email(email, token):
        raise RuntimeError("provedor indisponível")

    monkeypatch.setattr(
        "app.services.password_reset_email.send_password_reset_email", fail_email
    )
    response = client.post(
        "/auth/forgot-password", json={"email": REGISTER_PAYLOAD["email"]}
    )

    assert response.status_code == 202
    assert response.json() == {"message": FORGOT_PASSWORD_MESSAGE}
    assert db.query(PasswordResetToken).count() == 1


def test_reset_password_hashes_with_argon2_and_token_is_single_use(
    client, db, captured_emails
):
    user = register(client, db)
    raw_token = request_token(client, captured_emails)

    response = client.post(
        "/auth/reset-password",
        json={"token": raw_token, "password": "novaSenha123"},
    )

    assert response.status_code == 200
    assert response.json() == {"message": "Senha redefinida com sucesso."}
    db.refresh(user)
    assert user.password_hash.startswith("$argon2id$")
    assert verify_password("novaSenha123", user.password_hash)
    assert not verify_password(REGISTER_PAYLOAD["password"], user.password_hash)
    stored = db.query(PasswordResetToken).one()
    db.refresh(stored)
    assert stored.used_at is not None

    reused = client.post(
        "/auth/reset-password",
        json={"token": raw_token, "password": "outraSenha123"},
    )
    assert reused.status_code == 400
    assert reused.json()["detail"]["code"] == "invalid_reset_token"
    db.refresh(user)
    assert verify_password("novaSenha123", user.password_hash)


def test_reset_password_rejects_expired_token(client, db, captured_emails):
    user = register(client, db)
    old_hash = user.password_hash
    raw_token = request_token(client, captured_emails)
    stored = db.query(PasswordResetToken).one()
    stored.expires_at = datetime.now(UTC) - timedelta(seconds=1)
    db.commit()

    response = client.post(
        "/auth/reset-password",
        json={"token": raw_token, "password": "novaSenha123"},
    )

    assert response.status_code == 400
    assert response.json()["detail"]["code"] == "invalid_reset_token"
    db.refresh(stored)
    db.refresh(user)
    assert stored.used_at is None
    assert user.password_hash == old_hash


def test_reset_password_rejects_unknown_token(client, db):
    user = register(client, db)
    old_hash = user.password_hash

    response = client.post(
        "/auth/reset-password",
        json={"token": "token-inexistente", "password": "novaSenha123"},
    )

    assert response.status_code == 400
    db.refresh(user)
    assert user.password_hash == old_hash


@pytest.mark.parametrize("password", ["curta1", "somenteletras", "12345678"])
def test_reset_password_enforces_registration_password_rules_without_consuming_token(
    client, db, captured_emails, password
):
    register(client, db)
    raw_token = request_token(client, captured_emails)

    response = client.post(
        "/auth/reset-password", json={"token": raw_token, "password": password}
    )

    assert response.status_code == 422
    stored = db.query(PasswordResetToken).one()
    db.refresh(stored)
    assert stored.used_at is None


def test_email_log_fallback_never_exposes_token_outside_development(
    monkeypatch, caplog
):
    monkeypatch.setattr(settings, "resend_api_key", "")
    monkeypatch.setattr(settings, "email_from", "")
    monkeypatch.setattr(settings, "environment", "production")
    raw_token = "token-que-nao-deve-vazar"

    with caplog.at_level("ERROR"):
        send_password_reset_email("maria@example.com", raw_token)

    assert "não foi enviado" in caplog.text
    assert raw_token not in caplog.text


def test_email_log_fallback_is_explicit_in_development(monkeypatch, caplog):
    monkeypatch.setattr(settings, "resend_api_key", "")
    monkeypatch.setattr(settings, "email_from", "")
    monkeypatch.setattr(settings, "environment", "development")
    raw_token = "token-local-de-teste"

    with caplog.at_level("WARNING"):
        send_password_reset_email("maria@example.com", raw_token)

    assert "exclusivo para desenvolvimento" in caplog.text
    assert build_reset_url(raw_token) in caplog.text
