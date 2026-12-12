import uuid
from datetime import UTC, datetime

import pytest

from app.models import Instructor, User, Vehicle

URL = "/instrutores/me/veiculos"

VALID_CAR = {
    "type": "carro",
    "brand_model": "VW Polo 1.0",
    "year": 2023,
    "transmission": "manual",
    "dual_control": True,
}

VALID_MOTO = {
    "type": "moto",
    "brand_model": "Honda CG 160 Start",
    "year": 2024,
    "transmission": "manual",
    "dual_control": False,
}


def _make_user(db, role: str) -> User:
    uid = uuid.uuid4()
    user = User(
        id=uid,
        email=f"{uid}@test.dev",
        password_hash="!",
        display_name=f"Teste {role}",
        role=role,
    )
    db.add(user)
    db.commit()
    return user


@pytest.fixture
def outro_instrutor(db):
    return _make_user(db, "instrutor")


@pytest.fixture
def admin(db):
    return _make_user(db, "admin")


@pytest.fixture
def instrutor_aprovado(db, instrutor):
    db.add(
        Instructor(
            user_id=instrutor.id,
            verification_status="aprovado",
            phone="83999990001",
        )
    )
    db.commit()
    return instrutor


# ---------- listagem & criação sem linha prévia em instructors ----------


def test_get_veiculos_sem_linha_em_instructors_retorna_lista_vazia(
    client, db, login_as, instrutor
):
    login_as(instrutor)
    r = client.get(URL)
    assert r.status_code == 200
    assert r.json()["items"] == []
    assert r.json()["declared_categories"] == []
    assert r.json()["category_vehicle_alerts"] == []
    assert db.get(Instructor, instrutor.id) is None


def test_post_veiculo_cria_instructor_pendente_quando_nao_existe(
    client, db, login_as, instrutor
):
    login_as(instrutor)
    r = client.post(URL, json=VALID_CAR)
    assert r.status_code == 201
    body = r.json()
    assert isinstance(body["id"], int)
    assert body["type"] == "carro"
    assert body["brand_model"] == "VW Polo 1.0"
    assert body["year"] == 2023
    assert body["transmission"] == "manual"
    assert body["dual_control"] is True
    assert body["category"] == "B"

    inst = db.get(Instructor, instrutor.id)
    assert inst is not None
    assert inst.verification_status == "pendente"
    # Continua oculto no perfil público até aprovação.
    assert client.get(f"/instrutores/{instrutor.id}").status_code == 404


def test_post_veiculo_antes_do_perfil_nao_quebra_credenciamento_arquivo(
    client, login_as, instrutor
):
    login_as(instrutor)
    assert client.post(URL, json=VALID_CAR).status_code == 201
    r = client.post(
        "/instrutores/me/credenciamento/arquivo",
        files={"file": ("doc.pdf", b"%PDF-1.4\n%teste\n", "application/pdf")},
    )
    assert r.status_code == 404


# ---------- CRUD completo & normalização ----------


def test_crud_completo_e_ordenacao_por_id(client, login_as, instrutor):
    login_as(instrutor)

    r1 = client.post(
        URL,
        json={
            "type": "  CARRO  ",
            "brand_model": "  Chevrolet Onix 1.0  ",
            "year": 2022,
            "transmission": "  AUTOMATICO ",
            "dual_control": True,
        },
    )
    assert r1.status_code == 201
    v1 = r1.json()
    assert v1["type"] == "carro"
    assert v1["brand_model"] == "Chevrolet Onix 1.0"
    assert v1["transmission"] == "automatico"
    assert v1["dual_control"] is True
    assert v1["category"] == "B"

    r2 = client.post(URL, json={**VALID_MOTO, "category": None})
    assert r2.status_code == 201
    v2 = r2.json()
    assert v2["type"] == "moto"
    assert v2["dual_control"] is False
    assert v2["category"] == "A"
    assert v2["id"] > v1["id"]

    listed = client.get(URL)
    assert listed.status_code == 200
    assert listed.json()["items"] == [v1, v2]

    # PUT atualiza todos os campos e recalcula category automaticamente (carro -> moto => A)
    updated = client.put(
        f"{URL}/{v1['id']}",
        json={
            "type": "moto",
            "brand_model": "Yamaha Fazer 250",
            "year": 2025,
            "transmission": "manual",
            "dual_control": False,
        },
    )
    assert updated.status_code == 200
    v1_updated = updated.json()
    assert v1_updated == {
        "id": v1["id"],
        "type": "moto",
        "brand_model": "Yamaha Fazer 250",
        "year": 2025,
        "transmission": "manual",
        "dual_control": False,
        "category": "A",
    }

    deleted = client.delete(f"{URL}/{v1['id']}")
    assert deleted.status_code == 204
    assert deleted.content == b""

    after_delete = client.get(URL)
    assert after_delete.status_code == 200
    assert after_delete.json()["items"] == [v2]


@pytest.mark.parametrize(
    "payload,expected_category",
    [
        ({**VALID_CAR, "category": "B"}, "B"),
        ({**VALID_CAR, "category": " b "}, "B"),
        ({**VALID_MOTO, "category": "A"}, "A"),
        ({**VALID_MOTO, "category": " a "}, "A"),
    ],
)
def test_aceita_categoria_explicita_compativel(
    client, login_as, instrutor, payload, expected_category
):
    login_as(instrutor)
    r = client.post(URL, json=payload)
    assert r.status_code == 201
    assert r.json()["category"] == expected_category


def test_aceita_limites_validos_de_ano_e_brand_model(client, login_as, instrutor):
    login_as(instrutor)
    max_year = datetime.now(UTC).year + 1

    r_min = client.post(
        URL,
        json={**VALID_CAR, "year": 1980, "brand_model": "A" * 120},
    )
    assert r_min.status_code == 201
    assert r_min.json()["year"] == 1980
    assert len(r_min.json()["brand_model"]) == 120

    r_max = client.post(URL, json={**VALID_MOTO, "year": max_year})
    assert r_max.status_code == 201
    assert r_max.json()["year"] == max_year


# ---------- validações 422 ----------


@pytest.mark.parametrize(
    "missing_field",
    ["type", "brand_model", "year", "transmission", "dual_control"],
)
def test_campos_obrigatorios_ausentes_retornam_422(
    client, login_as, instrutor, missing_field
):
    login_as(instrutor)
    payload = {k: v for k, v in VALID_CAR.items() if k != missing_field}
    r = client.post(URL, json=payload)
    assert r.status_code == 422
    body = r.json()
    assert body["detail"] == "Dados inválidos."
    assert any(
        err["field"] == missing_field and err["message"] == "Campo obrigatório."
        for err in body["errors"]
    )


@pytest.mark.parametrize("bad_brand", ["", "   "])
def test_brand_model_vazio_retorna_422(client, login_as, instrutor, bad_brand):
    login_as(instrutor)
    r = client.post(URL, json={**VALID_CAR, "brand_model": bad_brand})
    assert r.status_code == 422
    assert r.json()["errors"][0] == {
        "field": "brand_model",
        "message": "Informe a marca e o modelo do veículo.",
    }


def test_brand_model_acima_de_120_caracteres_retorna_422(client, login_as, instrutor):
    login_as(instrutor)
    r = client.post(URL, json={**VALID_CAR, "brand_model": "X" * 121})
    assert r.status_code == 422
    assert r.json()["errors"][0] == {
        "field": "brand_model",
        "message": "A marca e o modelo devem ter no máximo 120 caracteres.",
    }


@pytest.mark.parametrize(
    "bad_year",
    [1979, datetime.now(UTC).year + 2, True, False, "abc", 2022.5, None],
)
def test_year_invalido_ou_bool_retorna_422(client, login_as, instrutor, bad_year):
    login_as(instrutor)
    max_year = datetime.now(UTC).year + 1
    r = client.post(URL, json={**VALID_CAR, "year": bad_year})
    assert r.status_code == 422
    assert r.json()["errors"][0] == {
        "field": "year",
        "message": f"Informe um ano válido entre 1980 e {max_year}.",
    }


@pytest.mark.parametrize("bad_type", ["caminhao", "onibus", "", "   ", 123, None])
def test_type_invalido_retorna_422(client, login_as, instrutor, bad_type):
    login_as(instrutor)
    r = client.post(URL, json={**VALID_CAR, "type": bad_type})
    assert r.status_code == 422
    assert r.json()["errors"][0] == {
        "field": "type",
        "message": "Informe o tipo de veículo (carro ou moto).",
    }


@pytest.mark.parametrize("bad_transmission", ["cvt", "semi", "", "   ", 123, None])
def test_transmission_invalido_retorna_422(
    client, login_as, instrutor, bad_transmission
):
    login_as(instrutor)
    r = client.post(URL, json={**VALID_CAR, "transmission": bad_transmission})
    assert r.status_code == 422
    assert r.json()["errors"][0] == {
        "field": "transmission",
        "message": "Informe o tipo de câmbio (manual ou automático).",
    }


@pytest.mark.parametrize(
    "payload",
    [
        {**VALID_CAR, "category": "A"},
        {**VALID_MOTO, "category": "B"},
    ],
)
def test_categoria_divergente_do_tipo_retorna_422(client, login_as, instrutor, payload):
    login_as(instrutor)
    r = client.post(URL, json=payload)
    assert r.status_code == 422
    assert any(
        err["message"]
        == "A categoria do veículo deve corresponder ao tipo informado (carro → B, moto → A)."
        for err in r.json()["errors"]
    )


def test_categoria_invalida_retorna_422(client, login_as, instrutor):
    login_as(instrutor)
    r = client.post(URL, json={**VALID_CAR, "category": "C"})
    assert r.status_code == 422
    assert r.json()["errors"][0]["field"] == "category"


def test_put_valida_payload_com_mesmas_regras(client, login_as, instrutor):
    login_as(instrutor)
    created = client.post(URL, json=VALID_CAR).json()

    r = client.put(f"{URL}/{created['id']}", json={**VALID_CAR, "category": "A"})
    assert r.status_code == 422
    assert any(
        err["message"]
        == "A categoria do veículo deve corresponder ao tipo informado (carro → B, moto → A)."
        for err in r.json()["errors"]
    )


# ---------- segurança: auth 401/403 e ownership 404 ----------


def test_sem_login_retorna_401_em_todas_as_rotas(client):
    assert client.get(URL).status_code == 401
    assert client.post(URL, json=VALID_CAR).status_code == 401
    assert client.put(f"{URL}/1", json=VALID_CAR).status_code == 401
    assert client.delete(f"{URL}/1").status_code == 401


def test_aluno_retorna_403_em_todas_as_rotas(client, login_as, aluno):
    login_as(aluno)
    assert client.get(URL).status_code == 403
    assert client.post(URL, json=VALID_CAR).status_code == 403
    assert client.put(f"{URL}/1", json=VALID_CAR).status_code == 403
    assert client.delete(f"{URL}/1").status_code == 403


def test_admin_retorna_403_em_todas_as_rotas(client, login_as, admin):
    login_as(admin)
    assert client.get(URL).status_code == 403
    assert client.post(URL, json=VALID_CAR).status_code == 403
    assert client.put(f"{URL}/1", json=VALID_CAR).status_code == 403
    assert client.delete(f"{URL}/1").status_code == 403


def test_put_e_delete_veiculo_inexistente_retornam_404(client, login_as, instrutor):
    login_as(instrutor)
    r_put = client.put(f"{URL}/999999", json=VALID_CAR)
    assert r_put.status_code == 404
    assert r_put.json() == {"detail": "Veículo não encontrado."}

    r_del = client.delete(f"{URL}/999999")
    assert r_del.status_code == 404
    assert r_del.json() == {"detail": "Veículo não encontrado."}


def test_ownership_impede_ver_editar_ou_excluir_veiculo_de_outro_instrutor(
    client, db, login_as, instrutor, outro_instrutor
):
    login_as(instrutor)
    created = client.post(URL, json=VALID_CAR).json()
    vid = created["id"]

    login_as(outro_instrutor)
    assert client.get(URL).json()["items"] == []

    r_put = client.put(f"{URL}/{vid}", json=VALID_MOTO)
    assert r_put.status_code == 404
    assert r_put.json() == {"detail": "Veículo não encontrado."}

    r_del = client.delete(f"{URL}/{vid}")
    assert r_del.status_code == 404
    assert r_del.json() == {"detail": "Veículo não encontrado."}

    # Veículo original permanece intacto.
    db_vehicle = db.get(Vehicle, vid)
    assert db_vehicle is not None
    assert db_vehicle.instructor_id == instrutor.id
    assert db_vehicle.brand_model == VALID_CAR["brand_model"]


# ---------- reflexão imediata no perfil público ----------


def test_crud_reflete_imediatamente_no_perfil_publico_de_instrutor_aprovado(
    client, login_as, instrutor_aprovado
):
    public_url = f"/instrutores/{instrutor_aprovado.id}"
    assert client.get(public_url).json()["vehicles"] == []

    login_as(instrutor_aprovado)
    created = client.post(URL, json=VALID_CAR).json()

    public_after_create = client.get(public_url)
    assert public_after_create.status_code == 200
    assert public_after_create.json()["vehicles"] == [created]

    updated = client.put(
        f"{URL}/{created['id']}",
        json={**VALID_CAR, "brand_model": "VW Virtus 1.0", "transmission": "automatico"},
    ).json()
    public_after_update = client.get(public_url)
    assert public_after_update.status_code == 200
    assert public_after_update.json()["vehicles"] == [updated]

    assert client.delete(f"{URL}/{created['id']}").status_code == 204
    public_after_delete = client.get(public_url)
    assert public_after_delete.status_code == 200
    assert public_after_delete.json()["vehicles"] == []
