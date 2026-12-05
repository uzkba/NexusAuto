import pytest
from sqlalchemy import func, select

from app.models import AccreditationSubmission, Instructor
from app.services import instructor_profile_service as service
from app.services import storage

URL = "/instrutores/me/credenciamento/arquivo"

PDF = b"%PDF-1.4\n%conteudo de teste\n"
JPG = b"\xff\xd8\xff\xe0" + b"\x00" * 32
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32


class FakeS3:
    def __init__(self):
        self.objects = {}
        self.deleted = []

    def put_object(self, Bucket, Key, Body, ContentType):
        self.objects[Key] = (Body, ContentType)

    def delete_object(self, Bucket, Key):
        self.deleted.append(Key)
        self.objects.pop(Key, None)


@pytest.fixture
def s3(monkeypatch):
    fake = FakeS3()
    monkeypatch.setattr(storage, "_client", lambda: fake)
    monkeypatch.setattr(storage.settings, "s3_bucket", "test-bucket")
    return fake


@pytest.fixture
def instrutor_com_perfil(db, instrutor):
    db.add(Instructor(user_id=instrutor.id))
    db.add(
        AccreditationSubmission(
            instructor_id=instrutor.id, accreditation_number="DET-1234"
        )
    )
    db.commit()
    return instrutor


def _post(client, content, name="doc.pdf", mime="application/pdf"):
    return client.post(URL, files={"file": (name, content, mime)})


def _latest(db, user_id):
    return db.scalars(
        select(AccreditationSubmission)
        .where(AccreditationSubmission.instructor_id == user_id)
        .order_by(AccreditationSubmission.id.desc())
    ).first()


def _count(db, user_id):
    return db.scalar(
        select(func.count())
        .select_from(AccreditationSubmission)
        .where(AccreditationSubmission.instructor_id == user_id)
    )


# ---------- regressão do model (existe independente do upload) ----------

def test_salvar_perfil_cria_submission_sem_arquivo(db, instrutor):
    """Falha enquanto o MODEL declarar file_key NOT NULL (drift com a migration
    5870a98e68ab): o PUT /instrutores/me cria a submission antes de existir arquivo."""
    inst = Instructor(user_id=instrutor.id)
    db.add(inst)
    db.flush()
    service._sync_accreditation(db, inst, "DET-1")
    db.flush()


# ---------- upload ----------

@pytest.mark.parametrize(
    "content,name,mime,ext",
    [
        (PDF, "a.pdf", "application/pdf", ".pdf"),
        (JPG, "a.jpg", "image/jpeg", ".jpg"),
        (PNG, "a.png", "image/png", ".png"),
    ],
)
def test_aceita_pdf_jpg_png(client, db, login_as, s3, instrutor_com_perfil, content, name, mime, ext):
    login_as(instrutor_com_perfil)
    r = _post(client, content, name, mime)
    assert r.status_code == 201
    assert r.json()["status"] == "pendente"
    assert "file_key" not in r.json()
    sub = _latest(db, instrutor_com_perfil.id)
    assert sub.file_key.endswith(ext)
    assert sub.file_key in s3.objects


def test_rejeita_conteudo_que_nao_e_pdf_jpg_png(client, login_as, s3, instrutor_com_perfil):
    login_as(instrutor_com_perfil)
    r = _post(client, b"MZ\x90\x00" + b"\x00" * 64, "virus.pdf", "application/pdf")
    assert r.status_code == 422
    assert r.json()["errors"][0]["field"] == "file"
    assert s3.objects == {}


def test_rejeita_arquivo_vazio(client, login_as, s3, instrutor_com_perfil):
    login_as(instrutor_com_perfil)
    r = _post(client, b"")
    assert r.status_code == 422
    assert s3.objects == {}


def test_limite_de_5mb(client, login_as, s3, instrutor_com_perfil):
    login_as(instrutor_com_perfil)
    limite = storage.MAX_SIZE
    base = b"%PDF-" + b"0" * limite

    assert _post(client, base[:limite]).status_code == 201  # exatamente 5MB

    r = _post(client, base[: limite + 1])  # 5MB + 1 byte
    assert r.status_code == 422
    assert len(s3.objects) == 1  # nada novo foi gravado


def test_reenvio_pendente_substitui_e_apaga_arquivo_antigo(
    client, db, login_as, s3, instrutor_com_perfil
):
    login_as(instrutor_com_perfil)
    assert _post(client, PDF).status_code == 201
    primeiro = _latest(db, instrutor_com_perfil.id).file_key

    assert _post(client, PNG, "b.png", "image/png").status_code == 201

    assert _count(db, instrutor_com_perfil.id) == 1
    assert primeiro in s3.deleted
    assert primeiro not in s3.objects


def test_reenvio_apos_aprovacao_volta_para_pendente(
    client, db, login_as, s3, instrutor_com_perfil
):
    uid = instrutor_com_perfil.id
    sub = _latest(db, uid)
    sub.status = "aprovado"
    db.get(Instructor, uid).verification_status = "aprovado"
    db.commit()

    login_as(instrutor_com_perfil)
    assert _post(client, PDF).status_code == 201

    assert db.get(Instructor, uid).verification_status == "pendente"
    assert _latest(db, uid).status == "pendente"
    assert _count(db, uid) == 2  # a aprovada fica como histórico


# ---------- acesso e infraestrutura ----------

def test_sem_login_retorna_401(client, s3):
    assert _post(client, PDF).status_code == 401


def test_aluno_nao_pode_enviar(client, login_as, s3, aluno):
    login_as(aluno)
    assert _post(client, PDF).status_code == 403


def test_instrutor_sem_perfil_retorna_404(client, login_as, s3, instrutor):
    login_as(instrutor)
    assert _post(client, PDF).status_code == 404
    assert s3.objects == {}


def test_storage_nao_configurado_retorna_503(
    client, db, login_as, monkeypatch, instrutor_com_perfil
):
    monkeypatch.setattr(storage.settings, "s3_bucket", "")
    login_as(instrutor_com_perfil)
    r = _post(client, PDF)
    assert r.status_code == 503
    assert _latest(db, instrutor_com_perfil.id).file_key is None