import pytest

from app.models import TerrainType, Vehicle
from app.services.instructor_vehicle_validation import (
    CATEGORY_REQUIRED_VEHICLE_TYPE,
    compute_category_vehicle_alerts,
)
from tests.conftest import PATOS

PROFILE_URL = "/instrutores/me"
VEHICLES_URL = "/instrutores/me/veiculos"

CAR_PAYLOAD = {
    "type": "carro",
    "brand_model": "VW Polo 1.0",
    "year": 2023,
    "transmission": "manual",
    "dual_control": True,
}

MOTO_PAYLOAD = {
    "type": "moto",
    "brand_model": "Honda CG 160 Start",
    "year": 2024,
    "transmission": "manual",
    "dual_control": False,
}

EXPECTED_ALERT_A = {
    "code": "missing_vehicle_for_category",
    "category": "A",
    "missing_vehicle_type": "moto",
    "message": (
        "Você declarou a categoria A, mas ainda não cadastrou nenhum veículo do tipo moto."
    ),
}

EXPECTED_ALERT_B = {
    "code": "missing_vehicle_for_category",
    "category": "B",
    "missing_vehicle_type": "carro",
    "message": (
        "Você declarou a categoria B, mas ainda não cadastrou nenhum veículo do tipo carro."
    ),
}


@pytest.fixture
def terreno(db):
    terrain = TerrainType(id=1, code="urbano")
    db.add(terrain)
    db.commit()
    return terrain


def _profile_payload(categories: list[str], terrain_id: int) -> dict:
    return {
        "display_name": "Instrutor Teste",
        "accreditation_number": "DET-2026",
        "categories": categories,
        "city_ibge_codes": [PATOS],
        "terrain_ids": [terrain_id],
        "phone": "(83) 99999-0001",
    }


def _vehicle_obj(vehicle_type: str) -> Vehicle:
    return Vehicle(
        type=vehicle_type,
        brand_model="Modelo Teste",
        year=2024,
        transmission="manual",
        dual_control=True,
        category="B" if vehicle_type == "carro" else "A",
    )


# ---------- testes unitários de compute_category_vehicle_alerts ----------


def test_mapping_categorias_para_tipos_esperados():
    assert CATEGORY_REQUIRED_VEHICLE_TYPE == {"A": "moto", "B": "carro"}


@pytest.mark.parametrize("vehicles", [[], ["moto"], [_vehicle_obj("moto")]])
def test_categoria_b_sem_carro_emite_alerta(vehicles):
    alerts = compute_category_vehicle_alerts(["B"], vehicles)
    assert [a.model_dump() for a in alerts] == [EXPECTED_ALERT_B]


@pytest.mark.parametrize("vehicles", [[], ["carro"], [_vehicle_obj("carro")]])
def test_categoria_a_sem_moto_emite_alerta(vehicles):
    alerts = compute_category_vehicle_alerts(["A"], vehicles)
    assert [a.model_dump() for a in alerts] == [EXPECTED_ALERT_A]


def test_categorias_a_e_b_sem_veiculos_emitem_dois_alertas_ordenados():
    alerts = compute_category_vehicle_alerts(["B", "A", "B"], [])
    assert [a.model_dump() for a in alerts] == [EXPECTED_ALERT_A, EXPECTED_ALERT_B]


def test_categorias_a_e_b_apenas_com_carro_alerta_somente_a():
    alerts = compute_category_vehicle_alerts(["A", "B"], [_vehicle_obj("carro")])
    assert [a.model_dump() for a in alerts] == [EXPECTED_ALERT_A]


def test_categorias_a_e_b_apenas_com_moto_alerta_somente_b():
    alerts = compute_category_vehicle_alerts(["A", "B"], [_vehicle_obj("moto")])
    assert [a.model_dump() for a in alerts] == [EXPECTED_ALERT_B]


@pytest.mark.parametrize(
    "categories,vehicles",
    [
        (["A"], ["moto"]),
        (["B"], ["carro"]),
        (["A", "B"], [_vehicle_obj("carro"), _vehicle_obj("moto")]),
        (["A", "B"], ["  CARRO ", " Moto "]),
        ([], []),
        ([], ["carro"]),
    ],
)
def test_combinacoes_compativeis_ou_sem_categorias_nao_emitem_alertas(
    categories, vehicles
):
    assert compute_category_vehicle_alerts(categories, vehicles) == []


# ---------- testes de ciclo de vida da API ----------


def test_fluxo_completo_alerta_categoria_b_e_atualizacao_em_tempo_real(
    client, login_as, instrutor, patos, terreno
):
    login_as(instrutor)

    # 1. Declarar categoria B sem veículos (não bloqueante: 200 OK com alerta ativo)
    put_profile = client.put(PROFILE_URL, json=_profile_payload(["B"], terreno.id))
    assert put_profile.status_code == 200
    assert put_profile.json()["categories"] == ["B"]
    assert put_profile.json()["category_vehicle_alerts"] == [EXPECTED_ALERT_B]

    get_profile = client.get(PROFILE_URL)
    assert get_profile.status_code == 200
    assert get_profile.json()["category_vehicle_alerts"] == [EXPECTED_ALERT_B]

    get_vehicles = client.get(VEHICLES_URL)
    assert get_vehicles.status_code == 200
    assert get_vehicles.json() == {
        "items": [],
        "declared_categories": ["B"],
        "category_vehicle_alerts": [EXPECTED_ALERT_B],
    }

    # 2. Cadastrar uma moto mantém o alerta da categoria B ativo
    moto = client.post(VEHICLES_URL, json=MOTO_PAYLOAD)
    assert moto.status_code == 201
    assert client.get(PROFILE_URL).json()["category_vehicle_alerts"] == [EXPECTED_ALERT_B]
    assert client.get(VEHICLES_URL).json()["category_vehicle_alerts"] == [EXPECTED_ALERT_B]

    # 3. Cadastrar um carro limpa o alerta imediatamente
    car_res = client.post(VEHICLES_URL, json=CAR_PAYLOAD)
    assert car_res.status_code == 201
    car_id = car_res.json()["id"]
    assert client.get(PROFILE_URL).json()["category_vehicle_alerts"] == []
    vehicles_body = client.get(VEHICLES_URL).json()
    assert vehicles_body["declared_categories"] == ["B"]
    assert vehicles_body["category_vehicle_alerts"] == []

    # 4. Editar o único carro para moto faz o alerta B reaparecer imediatamente
    edited = client.put(f"{VEHICLES_URL}/{car_id}", json=MOTO_PAYLOAD)
    assert edited.status_code == 200
    assert client.get(PROFILE_URL).json()["category_vehicle_alerts"] == [EXPECTED_ALERT_B]
    assert client.get(VEHICLES_URL).json()["category_vehicle_alerts"] == [EXPECTED_ALERT_B]

    # 5. Voltar para carro limpa o alerta; remover o único carro (não bloqueante: 204) reativa o alerta
    assert client.put(f"{VEHICLES_URL}/{car_id}", json=CAR_PAYLOAD).status_code == 200
    assert client.get(VEHICLES_URL).json()["category_vehicle_alerts"] == []

    assert client.delete(f"{VEHICLES_URL}/{car_id}").status_code == 204
    assert client.get(PROFILE_URL).json()["category_vehicle_alerts"] == [EXPECTED_ALERT_B]
    assert client.get(VEHICLES_URL).json()["category_vehicle_alerts"] == [EXPECTED_ALERT_B]


def test_atualizar_categorias_no_perfil_recalcula_alertas(
    client, login_as, instrutor, patos, terreno
):
    login_as(instrutor)

    # Cadastra apenas uma moto antes do perfil
    assert client.post(VEHICLES_URL, json=MOTO_PAYLOAD).status_code == 201

    # Declara A e B: moto atende A, falta carro para B
    r_ab = client.put(PROFILE_URL, json=_profile_payload(["A", "B"], terreno.id))
    assert r_ab.status_code == 200
    assert r_ab.json()["category_vehicle_alerts"] == [EXPECTED_ALERT_B]

    vehicles_ab = client.get(VEHICLES_URL).json()
    assert vehicles_ab["declared_categories"] == ["A", "B"]
    assert vehicles_ab["category_vehicle_alerts"] == [EXPECTED_ALERT_B]

    # Muda perfil para apenas categoria A: alerta desaparece
    r_a = client.put(PROFILE_URL, json=_profile_payload(["A"], terreno.id))
    assert r_a.status_code == 200
    assert r_a.json()["category_vehicle_alerts"] == []

    vehicles_a = client.get(VEHICLES_URL).json()
    assert vehicles_a["declared_categories"] == ["A"]
    assert vehicles_a["category_vehicle_alerts"] == []
