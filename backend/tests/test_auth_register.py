import pytest

from app.models.user import User
from app.services.password import verify_password

VALID = {
    "name": "Maria Silva",
    "email": "Maria@Example.com",
    "password": "senha1234",
    "role": "aluno",
    "accepted_terms": True,
}


def test_register_success_hashes_password(client, db):
    r = client.post("/auth/register", json=VALID)
    assert r.status_code == 201
    body = r.json()
    assert body["email"] == "maria@example.com"
    assert body["role"] == "aluno"
    assert "password" not in body and "password_hash" not in body

    user = db.query(User).filter_by(email="maria@example.com").one()
    assert user.password_hash != VALID["password"]
    assert user.password_hash.startswith("$argon2id$")
    assert verify_password(VALID["password"], user.password_hash)
    assert user.terms_accepted_at is not None
    assert user.terms_version


def test_register_instrutor(client):
    r = client.post("/auth/register", json={**VALID, "role": "instrutor"})
    assert r.status_code == 201
    assert r.json()["role"] == "instrutor"


def test_register_duplicate_email_is_friendly(client):
    assert client.post("/auth/register", json=VALID).status_code == 201
    other = {**VALID, "email": "MARIA@example.com", "name": "Outra Pessoa"}
    r = client.post("/auth/register", json=other)
    assert r.status_code == 409
    assert r.json()["detail"]["code"] == "email_already_registered"
    assert "já está cadastrado" in r.json()["detail"]["message"]


@pytest.mark.parametrize(
    "patch",
    [
        {"accepted_terms": False},
        {"role": "admin"},
        {"email": "nao-e-email"},
        {"password": "curta1"},
        {"password": "somenteletras"},
        {"name": " "},
    ],
)
def test_register_validation_errors(client, patch):
    r = client.post("/auth/register", json={**VALID, **patch})
    assert r.status_code == 422