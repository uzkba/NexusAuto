import uuid
from datetime import UTC, datetime, timedelta

import pytest

from app.models import ContactLog, Student, User
from app.seed import CARLOS_ID, MARCOS_ID, PATOS, PAULO_ID, seed_all


@pytest.fixture(autouse=True)
def _seed(db):
    seed_all(db)


@pytest.fixture
def student(db) -> User:
    uid = uuid.uuid4()
    user = User(
        id=uid,
        email=f"{uid}@test.dev",
        password_hash="!",
        display_name="Aluno Teste",
        role="aluno",
    )
    db.add(user)
    db.flush()
    db.add(
        Student(
            user_id=uid,
            city_ibge=PATOS,
            vehicle_interest="car",
            objectives=["first_license"],
        )
    )
    db.commit()
    return user


def _url(instructor_id: uuid.UUID) -> str:
    return f"/instrutores/{instructor_id}/contato"


def test_contact_click_returns_201_and_persists_database_timestamp(client, db, login_as, student):
    login_as(student)
    before = datetime.now(UTC) - timedelta(seconds=5)

    response = client.post(_url(CARLOS_ID))

    after = datetime.now(UTC) + timedelta(seconds=5)
    assert response.status_code == 201
    body = response.json()
    assert set(body) == {"id", "created_at"}

    contact_log = (
        db.query(ContactLog)
        .filter_by(
            student_id=student.id,
            instructor_id=CARLOS_ID,
        )
        .one()
    )
    assert body["id"] == contact_log.id
    assert contact_log.created_at.tzinfo is not None
    assert before <= contact_log.created_at <= after
    assert datetime.fromisoformat(body["created_at"]) == contact_log.created_at


def test_each_contact_click_creates_a_new_log(client, db, login_as, student):
    login_as(student)

    first = client.post(_url(CARLOS_ID))
    second = client.post(_url(CARLOS_ID))

    assert first.status_code == 201
    assert second.status_code == 201
    assert first.json()["id"] != second.json()["id"]
    assert (
        db.query(ContactLog)
        .filter_by(
            student_id=student.id,
            instructor_id=CARLOS_ID,
        )
        .count()
        == 2
    )


def test_contact_requires_authentication(client):
    response = client.post(_url(CARLOS_ID))

    assert response.status_code == 401
    assert response.json() == {"detail": "Autenticação necessária."}


def test_contact_rejects_non_student_role(client, login_as, instrutor):
    login_as(instrutor)

    response = client.post(_url(CARLOS_ID))

    assert response.status_code == 403
    assert response.json() == {"detail": "Apenas alunos podem acessar este recurso."}


@pytest.mark.parametrize("instructor_id", [MARCOS_ID, PAULO_ID, uuid.uuid4()])
def test_contact_does_not_reveal_missing_or_unapproved_instructor(
    client, login_as, student, instructor_id
):
    login_as(student)

    response = client.post(_url(instructor_id))

    assert response.status_code == 404
    assert response.json() == {"detail": "Instrutor não encontrado."}


def test_contact_rejects_soft_deleted_instructor(client, db, login_as, student):
    instructor_user = db.get(User, CARLOS_ID)
    instructor_user.deleted_at = datetime.now(UTC)
    db.commit()
    login_as(student)

    response = client.post(_url(CARLOS_ID))

    assert response.status_code == 404
    assert response.json() == {"detail": "Instrutor não encontrado."}


def test_contact_requires_existing_student_profile(client, db, login_as, aluno):
    login_as(aluno)

    response = client.post(_url(CARLOS_ID))

    assert response.status_code == 403
    assert response.json() == {"detail": "Complete seu perfil de aluno para registrar um contato."}
    assert db.query(ContactLog).filter_by(student_id=aluno.id).count() == 0
