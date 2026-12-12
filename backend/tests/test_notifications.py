import asyncio
import logging
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from fastapi import BackgroundTasks
from sqlalchemy import func, select

from app.models import ContactLog, Instructor, Notification, Review, Student, User
from app.seed import PATOS
from app.services import notification_service


def _make_student(db, name="Aluno Teste"):
    user = User(
        id=uuid.uuid4(),
        email=f"{uuid.uuid4()}@test.dev",
        password_hash="!",
        display_name=name,
        role="aluno",
    )
    db.add(user)
    db.flush()
    db.add(
        Student(
            user_id=user.id,
            city_ibge=PATOS,
            vehicle_interest="car",
            objectives=["first_license"],
        )
    )
    db.commit()
    return user


def _make_instructor(db, name="Instrutor Teste"):
    user = User(
        id=uuid.uuid4(),
        email=f"{uuid.uuid4()}@test.dev",
        password_hash="!",
        display_name=name,
        role="instrutor",
    )
    db.add(user)
    db.flush()
    db.add(Instructor(user_id=user.id, verification_status="aprovado"))
    db.commit()
    return user


def _add_contact(db, student, instructor, created_at=None):
    contact = ContactLog(
        student_id=student.id,
        instructor_id=instructor.id,
        created_at=created_at,
    )
    db.add(contact)
    db.commit()
    db.refresh(contact)
    return contact


@pytest.fixture
def student(db, patos):
    return _make_student(db)


@pytest.fixture
def instructor(db):
    return _make_instructor(db)


def test_new_review_notifies_instructor_without_changing_review_flow(
    client, db, login_as, student, instructor
):
    _add_contact(db, student, instructor)
    login_as(student)

    response = client.post(
        f"/instrutores/{instructor.id}/avaliacoes",
        json={"rating": 5, "comment": "Ótima aula"},
    )

    assert response.status_code == 201
    review_id = response.json()["id"]
    notification = db.scalar(
        select(Notification).where(Notification.type == notification_service.NEW_REVIEW)
    )
    assert notification is not None
    assert notification.user_id == instructor.id
    assert notification.read_at is None
    assert notification.payload == {
        "review_id": review_id,
        "instructor_id": str(instructor.id),
        "student_id": str(student.id),
        "student_name": student.display_name,
        "rating": 5,
        "message": f"{student.display_name} avaliou você com 5 estrelas.",
    }


def test_new_review_notification_failure_does_not_rollback_review(
    client, db, login_as, student, instructor, monkeypatch, caplog
):
    _add_contact(db, student, instructor)
    login_as(student)

    def fail_send(*_args, **_kwargs):
        raise RuntimeError("falha simulada")

    monkeypatch.setattr(notification_service, "send_in_app", fail_send)
    caplog.set_level(logging.ERROR)
    response = client.post(
        f"/instrutores/{instructor.id}/avaliacoes",
        json={"rating": 4},
    )

    assert response.status_code == 201
    assert db.scalar(select(func.count(Review.id))) == 1
    assert db.scalar(select(func.count(Notification.id))) == 0
    assert "Falha ao notificar instrutor sobre avaliação" in caplog.text


@pytest.mark.parametrize(
    ("decision", "notification_type"),
    [
        ("aprovado", notification_service.ACCREDITATION_APPROVED),
        ("rejeitado", notification_service.ACCREDITATION_REJECTED),
    ],
)
def test_accreditation_decision_hook_notifies_instructor(
    db, notification_session_factory, instructor, decision, notification_type
):
    tasks = BackgroundTasks()
    notification_service.schedule_accreditation_decision(
        tasks,
        instructor_id=instructor.id,
        submission_id=42,
        decision=decision,
        rejection_reason="Comprovante ilegível" if decision == "rejeitado" else None,
        session_factory=notification_session_factory,
    )

    asyncio.run(tasks())

    notification = db.scalar(select(Notification))
    assert notification is not None
    assert notification.user_id == instructor.id
    assert notification.type == notification_type
    assert notification.payload["submission_id"] == 42
    assert notification.payload["decision"] == decision
    assert notification.payload["rejection_reason"] == (
        "Comprovante ilegível" if decision == "rejeitado" else None
    )


def test_accreditation_notification_failure_is_captured(
    db, notification_session_factory, instructor, monkeypatch, caplog
):
    def fail_send(*_args, **_kwargs):
        raise RuntimeError("falha simulada")

    monkeypatch.setattr(notification_service, "send_in_app", fail_send)
    caplog.set_level(logging.ERROR)

    notification_service.dispatch_accreditation_decision(
        instructor_id=instructor.id,
        submission_id=42,
        decision="aprovado",
        session_factory=notification_session_factory,
    )

    assert db.scalar(select(func.count(Notification.id))) == 0
    assert "Falha ao notificar instrutor" in caplog.text


def test_review_reminder_is_idempotent(db, student, instructor):
    now = datetime(2026, 1, 2, tzinfo=UTC)
    contact = _add_contact(db, student, instructor, now - timedelta(days=1))

    assert notification_service.process_review_reminders(db, now=now) == 1
    assert notification_service.process_review_reminders(db, now=now) == 0

    notification = db.scalar(select(Notification))
    assert notification is not None
    assert notification.user_id == student.id
    assert notification.type == notification_service.REVIEW_REMINDER
    assert notification.payload["contact_log_id"] == contact.id
    assert notification.payload["instructor_id"] == str(instructor.id)
    assert notification.payload["instructor_name"] == instructor.display_name
    assert db.scalar(select(func.count(Notification.id))) == 1


def test_review_reminder_skips_recent_contact_and_existing_review(
    db, patos, instructor
):
    now = datetime(2026, 1, 2, tzinfo=UTC)
    recent_student = _make_student(db, "Contato Recente")
    reviewed_student = _make_student(db, "Já Avaliou")
    _add_contact(db, recent_student, instructor, now - timedelta(hours=2))
    _add_contact(db, reviewed_student, instructor, now - timedelta(days=2))
    db.add(
        Review(
            student_id=reviewed_student.id,
            instructor_id=instructor.id,
            rating=5,
        )
    )
    db.commit()

    assert notification_service.process_review_reminders(db, now=now) == 0
    assert db.scalar(select(func.count(Notification.id))) == 0


def test_review_reminder_send_failure_is_captured(
    db, student, instructor, monkeypatch, caplog
):
    now = datetime(2026, 1, 2, tzinfo=UTC)
    _add_contact(db, student, instructor, now - timedelta(days=2))

    def fail_send(*_args, **_kwargs):
        raise RuntimeError("falha simulada")

    monkeypatch.setattr(notification_service, "send_in_app", fail_send)
    caplog.set_level(logging.ERROR)

    assert notification_service.process_review_reminders(db, now=now) == 0
    assert "Falha ao enviar lembrete do contato" in caplog.text


def test_notification_endpoints_require_authentication(client):
    assert client.get("/notificacoes").status_code == 401
    assert client.patch("/notificacoes/1/lida").status_code == 401


def test_user_lists_only_own_notifications_and_marks_one_as_read(
    client, db, login_as, student, instructor
):
    first = notification_service.send_in_app(
        db,
        user_id=student.id,
        notification_type="test",
        payload={"message": "primeira"},
    )
    second = notification_service.send_in_app(
        db,
        user_id=student.id,
        notification_type="test",
        payload={"message": "segunda"},
    )
    other = notification_service.send_in_app(
        db,
        user_id=instructor.id,
        notification_type="test",
        payload={"message": "de outro usuário"},
    )
    login_as(student)

    response = client.get("/notificacoes")
    assert response.status_code == 200
    assert [item["id"] for item in response.json()] == [second.id, first.id]

    read_response = client.patch(f"/notificacoes/{first.id}/lida")
    assert read_response.status_code == 200
    assert read_response.json()["id"] == first.id
    assert read_response.json()["read_at"] is not None

    repeated_response = client.patch(f"/notificacoes/{first.id}/lida")
    assert repeated_response.status_code == 200
    assert repeated_response.json()["read_at"] == read_response.json()["read_at"]
    assert client.patch(f"/notificacoes/{other.id}/lida").status_code == 404
