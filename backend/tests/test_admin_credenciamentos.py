import uuid
from datetime import UTC, datetime

import pytest
from botocore.exceptions import BotoCoreError, ClientError
from sqlalchemy import func, select

from app.models import AccreditationSubmission, Instructor, Notification, User
from app.services import notification_service, storage

BASE_URL = "/admin/credenciamentos"


def _make_user(db, role: str, name: str) -> User:
    user = User(
        id=uuid.uuid4(),
        email=f"{uuid.uuid4()}@test.dev",
        password_hash="!",
        display_name=name,
        role=role,
    )
    db.add(user)
    db.commit()
    return user


@pytest.fixture
def admin(db):
    return _make_user(db, "admin", "Admin Teste")


@pytest.fixture
def pending_submission(db, instrutor):
    db.add(Instructor(user_id=instrutor.id, verification_status="pendente"))
    submission = AccreditationSubmission(
        instructor_id=instrutor.id,
        accreditation_number="DET-1234",
        file_key="accreditations/private/document.pdf",
        submitted_at=datetime(2026, 1, 2, 12, 30, tzinfo=UTC),
    )
    db.add(submission)
    db.commit()
    return submission


class FakeS3:
    def __init__(self):
        self.head_calls = []
        self.sign_calls = []

    def head_object(self, **kwargs):
        self.head_calls.append(kwargs)

    def generate_presigned_url(self, operation, **kwargs):
        self.sign_calls.append((operation, kwargs))
        return "https://signed.test/document?signature=secret"


@pytest.fixture
def s3(monkeypatch):
    fake = FakeS3()
    monkeypatch.setattr(storage, "_client", lambda: fake)
    monkeypatch.setattr(storage.settings, "s3_bucket", "private-test-bucket")
    return fake


def _notification_count(db) -> int:
    return db.scalar(select(func.count(Notification.id)))


@pytest.mark.parametrize(
    ("method", "path", "payload"),
    [
        ("get", BASE_URL, None),
        ("get", f"{BASE_URL}/1/documento", None),
        ("patch", f"{BASE_URL}/1", {"decision": "aprovado"}),
    ],
)
def test_rotas_exigem_autenticacao(client, method, path, payload):
    response = client.request(method, path, json=payload)
    assert response.status_code == 401


@pytest.mark.parametrize("role", ["aluno", "instrutor"])
def test_rotas_negam_usuarios_que_nao_sao_admin(client, db, login_as, role):
    login_as(_make_user(db, role, f"Usuário {role}"))
    assert client.get(BASE_URL).status_code == 403
    assert client.get(f"{BASE_URL}/1/documento").status_code == 403
    assert client.patch(f"{BASE_URL}/1", json={"decision": "aprovado"}).status_code == 403


def test_lista_somente_pendentes_com_dados_do_instrutor(
    client, db, login_as, admin, instrutor, pending_submission
):
    db.add(
        AccreditationSubmission(
            instructor_id=instrutor.id,
            accreditation_number="DET-ANTIGO",
            status="aprovado",
        )
    )
    db.commit()
    login_as(admin)

    response = client.get(BASE_URL, params={"status": "pendente"})

    assert response.status_code == 200
    body = response.json()
    assert len(body) == 1
    assert body[0] == {
        "id": pending_submission.id,
        "instructor_id": str(instrutor.id),
        "instructor_name": instrutor.display_name,
        "accreditation_number": "DET-1234",
        "submitted_at": body[0]["submitted_at"],
        "has_document": True,
    }
    submitted_at = datetime.fromisoformat(body[0]["submitted_at"])
    assert submitted_at.astimezone(UTC) == datetime(2026, 1, 2, 12, 30, tzinfo=UTC)
    assert "file_key" not in response.text
    assert "bucket" not in response.text


def test_lista_pendente_sem_documento_e_valida_filtro(
    client, db, login_as, admin, pending_submission
):
    pending_submission.file_key = None
    db.commit()
    login_as(admin)

    response = client.get(BASE_URL)

    assert response.status_code == 200
    assert response.json()[0]["has_document"] is False
    assert client.get(BASE_URL, params={"status": "aprovado"}).status_code == 422


def test_documento_retorna_url_assinada_curta_sem_expor_chave(
    client, login_as, admin, pending_submission, s3
):
    login_as(admin)

    response = client.get(f"{BASE_URL}/{pending_submission.id}/documento")

    assert response.status_code == 200
    assert response.json() == {
        "url": "https://signed.test/document?signature=secret",
        "expires_in": 300,
    }
    operation, call = s3.sign_calls[0]
    assert operation == "get_object"
    assert call["Params"] == {
        "Bucket": "private-test-bucket",
        "Key": "accreditations/private/document.pdf",
    }
    assert call["ExpiresIn"] == 300
    assert s3.head_calls == [
        {
            "Bucket": "private-test-bucket",
            "Key": "accreditations/private/document.pdf",
        }
    ]
    assert "file_key" not in response.text
    assert "private-test-bucket" not in response.text


def test_documento_inexistente_na_submissao_retorna_404(
    client, db, login_as, admin, pending_submission, s3
):
    pending_submission.file_key = None
    db.commit()
    login_as(admin)

    response = client.get(f"{BASE_URL}/{pending_submission.id}/documento")

    assert response.status_code == 404
    assert s3.sign_calls == []


def test_documento_ausente_no_storage_retorna_404(
    client, login_as, admin, pending_submission, monkeypatch
):
    class MissingS3(FakeS3):
        def head_object(self, **kwargs):
            raise ClientError(
                {
                    "Error": {"Code": "404"},
                    "ResponseMetadata": {"HTTPStatusCode": 404},
                },
                "HeadObject",
            )

    monkeypatch.setattr(storage, "_client", lambda: MissingS3())
    monkeypatch.setattr(storage.settings, "s3_bucket", "private-test-bucket")
    login_as(admin)

    response = client.get(f"{BASE_URL}/{pending_submission.id}/documento")

    assert response.status_code == 404


def test_documento_com_storage_indisponivel_retorna_503(
    client, login_as, admin, pending_submission, monkeypatch
):
    def fail_client():
        raise BotoCoreError

    monkeypatch.setattr(storage, "_client", fail_client)
    monkeypatch.setattr(storage.settings, "s3_bucket", "private-test-bucket")
    login_as(admin)

    response = client.get(f"{BASE_URL}/{pending_submission.id}/documento")

    assert response.status_code == 503


def test_documento_de_submission_inexistente_retorna_404(client, login_as, admin, s3):
    login_as(admin)
    assert client.get(f"{BASE_URL}/999999/documento").status_code == 404


def test_aprovacao_atualiza_submission_instrutor_auditoria_e_notifica(
    client, db, login_as, admin, instrutor, pending_submission
):
    login_as(admin)

    response = client.patch(
        f"{BASE_URL}/{pending_submission.id}",
        json={"decision": "aprovado", "rejection_reason": "motivo antigo"},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "aprovado"
    assert body["rejection_reason"] is None
    assert body["reviewed_by"] == str(admin.id)
    assert body["reviewed_at"] is not None

    db.refresh(pending_submission)
    instructor = db.get(Instructor, instrutor.id)
    assert pending_submission.status == "aprovado"
    assert pending_submission.rejection_reason is None
    assert pending_submission.reviewed_by == admin.id
    assert pending_submission.reviewed_at is not None
    assert instructor.verification_status == "aprovado"

    notification = db.scalar(select(Notification))
    assert notification is not None
    assert notification.user_id == instrutor.id
    assert notification.type == notification_service.ACCREDITATION_APPROVED
    assert notification.payload["submission_id"] == pending_submission.id
    assert notification.payload["decision"] == "aprovado"
    assert notification.payload["rejection_reason"] is None


def test_rejeicao_normaliza_motivo_atualiza_auditoria_e_notifica(
    client, db, login_as, admin, instrutor, pending_submission
):
    login_as(admin)

    response = client.patch(
        f"{BASE_URL}/{pending_submission.id}",
        json={
            "decision": "rejeitado",
            "rejection_reason": "  Comprovante ilegível.  ",
        },
    )

    assert response.status_code == 200
    assert response.json()["status"] == "rejeitado"
    assert response.json()["rejection_reason"] == "Comprovante ilegível."

    db.refresh(pending_submission)
    assert pending_submission.rejection_reason == "Comprovante ilegível."
    assert pending_submission.reviewed_by == admin.id
    assert pending_submission.reviewed_at is not None
    assert db.get(Instructor, instrutor.id).verification_status == "rejeitado"

    notification = db.scalar(select(Notification))
    assert notification is not None
    assert notification.type == notification_service.ACCREDITATION_REJECTED
    assert notification.payload["rejection_reason"] == "Comprovante ilegível."


@pytest.mark.parametrize("payload", [
    {"decision": "rejeitado"},
    {"decision": "rejeitado", "rejection_reason": None},
    {"decision": "rejeitado", "rejection_reason": ""},
    {"decision": "rejeitado", "rejection_reason": "   \n\t  "},
])
def test_rejeicao_exige_motivo_normalizado_nao_vazio(
    client, db, login_as, admin, pending_submission, payload
):
    login_as(admin)

    response = client.patch(f"{BASE_URL}/{pending_submission.id}", json=payload)

    assert response.status_code == 422
    db.refresh(pending_submission)
    assert pending_submission.status == "pendente"
    assert pending_submission.reviewed_by is None
    assert _notification_count(db) == 0


def test_decisao_invalida_retorna_422(client, login_as, admin, pending_submission):
    login_as(admin)
    response = client.patch(
        f"{BASE_URL}/{pending_submission.id}", json={"decision": "cancelado"}
    )
    assert response.status_code == 422


def test_submission_ja_analisada_retorna_409_sem_sobrescrever_auditoria(
    client, db, login_as, admin, pending_submission
):
    previous_admin = _make_user(db, "admin", "Admin Anterior")
    reviewed_at = datetime(2026, 1, 3, 10, 0, tzinfo=UTC)
    pending_submission.status = "rejeitado"
    pending_submission.rejection_reason = "Motivo anterior"
    pending_submission.reviewed_by = previous_admin.id
    pending_submission.reviewed_at = reviewed_at
    db.commit()
    login_as(admin)

    response = client.patch(
        f"{BASE_URL}/{pending_submission.id}", json={"decision": "aprovado"}
    )

    assert response.status_code == 409
    db.refresh(pending_submission)
    assert pending_submission.status == "rejeitado"
    assert pending_submission.rejection_reason == "Motivo anterior"
    assert pending_submission.reviewed_by == previous_admin.id
    assert pending_submission.reviewed_at == reviewed_at
    assert _notification_count(db) == 0


def test_decisao_de_submission_inexistente_retorna_404(client, login_as, admin):
    login_as(admin)
    response = client.patch(f"{BASE_URL}/999999", json={"decision": "aprovado"})
    assert response.status_code == 404


def test_falha_na_notificacao_nao_desfaz_decisao(
    client, db, login_as, admin, instrutor, pending_submission, monkeypatch
):
    def fail_send(*_args, **_kwargs):
        raise RuntimeError("falha simulada")

    monkeypatch.setattr(notification_service, "send_in_app", fail_send)
    login_as(admin)

    response = client.patch(
        f"{BASE_URL}/{pending_submission.id}", json={"decision": "aprovado"}
    )

    assert response.status_code == 200
    db.refresh(pending_submission)
    assert pending_submission.status == "aprovado"
    assert db.get(Instructor, instrutor.id).verification_status == "aprovado"
    assert _notification_count(db) == 0


def test_falha_ao_agendar_notificacao_tambem_preserva_decisao(
    client, db, login_as, admin, pending_submission, monkeypatch
):
    def fail_schedule(*_args, **_kwargs):
        raise RuntimeError("falha simulada")

    monkeypatch.setattr(
        notification_service, "schedule_accreditation_decision", fail_schedule
    )
    login_as(admin)

    response = client.patch(
        f"{BASE_URL}/{pending_submission.id}", json={"decision": "aprovado"}
    )

    assert response.status_code == 200
    db.refresh(pending_submission)
    assert pending_submission.status == "aprovado"
