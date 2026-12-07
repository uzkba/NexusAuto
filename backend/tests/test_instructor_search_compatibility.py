import pytest

from app.models import Student
from app.seed import PATOS, seed_all
from app.services.instructor_compatibility import (
    NO_PERFECT_MATCH_GUIDANCE,
    ZERO_RESULTS_GUIDANCE,
)


@pytest.fixture(autouse=True)
def _seed(db):
    seed_all(db)


def _create_student_profile(
    db,
    user,
    *,
    city_ibge: int = PATOS,
    vehicle_interest: str = "car",
    objectives: list[str] | None = None,
) -> Student:
    student = Student(
        user_id=user.id,
        city_ibge=city_ibge,
        vehicle_interest=vehicle_interest,
        objectives=objectives or ["first_license"],
    )
    db.add(student)
    db.commit()
    return student


# ---------- 1. Retrocompatibilidade: anônimo, instrutor e aluno sem perfil ----------


def test_busca_anonima_mantem_ordem_alfabetica_e_sem_personalizacao(client):
    r = client.get("/instrutores", params={"city_ibge": PATOS, "page_size": 50})
    assert r.status_code == 200
    body = r.json()

    assert body["personalized"] is False
    assert body["has_perfect_match"] is None
    assert body["guidance_message"] is None
    assert body["total"] == 13

    names = [item["display_name"] for item in body["items"]]
    assert names[:3] == ["Ana Souza", "Carlos Mendes", "Fernanda Lopes"]
    assert all(item["compatibility"] is None for item in body["items"])


def test_busca_como_instrutor_nao_personaliza(client, login_as, instrutor):
    login_as(instrutor)
    r = client.get("/instrutores", params={"city_ibge": PATOS, "page_size": 50})
    assert r.status_code == 200
    body = r.json()

    assert body["personalized"] is False
    assert body["has_perfect_match"] is None
    assert body["guidance_message"] is None
    assert [item["display_name"] for item in body["items"][:3]] == [
        "Ana Souza",
        "Carlos Mendes",
        "Fernanda Lopes",
    ]
    assert all(item["compatibility"] is None for item in body["items"])


def test_busca_como_aluno_sem_perfil_nao_personaliza(client, login_as, aluno):
    login_as(aluno)
    r = client.get("/instrutores", params={"city_ibge": PATOS, "page_size": 50})
    assert r.status_code == 200
    body = r.json()

    assert body["personalized"] is False
    assert body["has_perfect_match"] is None
    assert body["guidance_message"] is None
    assert [item["display_name"] for item in body["items"][:3]] == [
        "Ana Souza",
        "Carlos Mendes",
        "Fernanda Lopes",
    ]
    assert all(item["compatibility"] is None for item in body["items"])


# ---------- 2. Aluno em Patos: car + first_license + highway_practice ----------


def test_busca_personalizada_car_first_license_e_highway_practice(client, db, login_as, aluno):
    _create_student_profile(
        db,
        aluno,
        city_ibge=PATOS,
        vehicle_interest="car",
        objectives=["first_license", "highway_practice"],
    )
    login_as(aluno)

    r = client.get("/instrutores", params={"page_size": 50})
    assert r.status_code == 200
    body = r.json()

    assert body["personalized"] is True
    assert body["has_perfect_match"] is True
    assert body["guidance_message"] is None
    assert body["default_city"] == {"ibge_code": PATOS, "name": "Patos", "uf": "PB"}
    assert body["total"] == 13

    items = body["items"]
    assert [item["display_name"] for item in items[:3]] == [
        "Carlos Mendes",
        "Fernanda Lopes",
        "Ana Souza",
    ]

    carlos = items[0]
    assert carlos["rating_average"] == 4.9
    assert carlos["compatibility"] == {
        "score": 100,
        "is_perfect_match": True,
        "matched_criteria": 4,
        "total_criteria": 4,
        "tags": [
            {
                "kind": "objective",
                "code": "objective_first_license",
                "label": "Atende seu objetivo de Primeira Habilitação",
            },
            {
                "kind": "objective",
                "code": "objective_highway_practice",
                "label": "Atende seu objetivo de Prática em Rodovia",
            },
            {
                "kind": "vehicle",
                "code": "vehicle_match",
                "label": "Possui o veículo de seu interesse",
            },
            {
                "kind": "city",
                "code": "city_match",
                "label": "Atende na sua cidade",
            },
        ],
    }

    fernanda = items[1]
    assert fernanda["compatibility"]["score"] == 100
    assert fernanda["compatibility"]["is_perfect_match"] is True
    assert [t["label"] for t in fernanda["compatibility"]["tags"]] == [
        "Atende seu objetivo de Primeira Habilitação",
        "Atende seu objetivo de Prática em Rodovia",
        "Possui o veículo de seu interesse",
        "Atende na sua cidade",
    ]

    ana = items[2]
    assert ana["compatibility"] == {
        "score": 85,
        "is_perfect_match": False,
        "matched_criteria": 3,
        "total_criteria": 4,
        "tags": [
            {
                "kind": "objective",
                "code": "objective_first_license",
                "label": "Atende seu objetivo de Primeira Habilitação",
            },
            {
                "kind": "vehicle",
                "code": "vehicle_match",
                "label": "Possui o veículo de seu interesse",
            },
            {
                "kind": "city",
                "code": "city_match",
                "label": "Atende na sua cidade",
            },
        ],
    }


# ---------- 3. Objetivo resume_driving ----------


def test_busca_personalizada_resume_driving(client, db, login_as, aluno):
    _create_student_profile(
        db,
        aluno,
        city_ibge=PATOS,
        vehicle_interest="car",
        objectives=["resume_driving"],
    )
    login_as(aluno)

    r = client.get("/instrutores", params={"page_size": 50})
    assert r.status_code == 200
    body = r.json()

    assert body["personalized"] is True
    assert body["has_perfect_match"] is True
    assert body["guidance_message"] is None

    items = body["items"]
    assert [item["display_name"] for item in items[:3]] == [
        "Carlos Mendes",
        "Fernanda Lopes",
        "Ana Souza",
    ]

    for perfect in (items[0], items[1]):
        assert perfect["compatibility"]["score"] == 100
        assert perfect["compatibility"]["is_perfect_match"] is True
        assert perfect["compatibility"]["tags"][0] == {
            "kind": "objective",
            "code": "objective_resume_driving",
            "label": "Atende seu objetivo de Retomada da Direção",
        }

    ana = items[2]
    assert ana["compatibility"]["score"] == 70
    assert ana["compatibility"]["is_perfect_match"] is False
    assert all(t["code"] != "objective_resume_driving" for t in ana["compatibility"]["tags"])


# ---------- 4. Aluno motorcycle + highway_practice buscando uf=PB ----------


def test_busca_personalizada_motorcycle_highway_practice_no_estado(client, db, login_as, aluno):
    _create_student_profile(
        db,
        aluno,
        city_ibge=PATOS,
        vehicle_interest="motorcycle",
        objectives=["highway_practice"],
    )
    login_as(aluno)

    r = client.get("/instrutores", params={"uf": "PB", "page_size": 50})
    assert r.status_code == 200
    body = r.json()

    assert body["personalized"] is True
    assert body["has_perfect_match"] is True
    assert body["default_city"] is None
    assert body["total"] == 14

    items = body["items"]
    assert [item["display_name"] for item in items[:4]] == [
        "Carlos Mendes",
        "Fernanda Lopes",
        "Roberto Lima",
        "Ana Souza",
    ]

    assert items[0]["compatibility"]["score"] == 100
    assert items[1]["compatibility"]["score"] == 100

    roberto = items[2]
    assert roberto["compatibility"] == {
        "score": 65,
        "is_perfect_match": False,
        "matched_criteria": 2,
        "total_criteria": 3,
        "tags": [
            {
                "kind": "objective",
                "code": "objective_highway_practice",
                "label": "Atende seu objetivo de Prática em Rodovia",
            },
            {
                "kind": "vehicle",
                "code": "vehicle_match",
                "label": "Possui o veículo de seu interesse",
            },
        ],
    }

    ana = items[3]
    assert ana["compatibility"] == {
        "score": 35,
        "is_perfect_match": False,
        "matched_criteria": 1,
        "total_criteria": 3,
        "tags": [
            {
                "kind": "city",
                "code": "city_match",
                "label": "Atende na sua cidade",
            },
        ],
    }


# ---------- 5. Sem correspondência perfeita com resultados (total > 0) ----------


def test_busca_personalizada_sem_match_perfeito_com_resultados(client, db, login_as, aluno):
    _create_student_profile(
        db,
        aluno,
        city_ibge=PATOS,
        vehicle_interest="car",
        objectives=["highway_practice"],
    )
    login_as(aluno)

    r = client.get("/instrutores", params={"transmission": "automatico"})
    assert r.status_code == 200
    body = r.json()

    assert body["personalized"] is True
    assert body["has_perfect_match"] is False
    assert body["guidance_message"] == NO_PERFECT_MATCH_GUIDANCE
    assert body["total"] == 1
    assert len(body["items"]) == 1
    assert body["items"][0]["display_name"] == "Ana Souza"
    assert body["items"][0]["compatibility"]["score"] == 70
    assert body["items"][0]["compatibility"]["is_perfect_match"] is False


# ---------- 6. Paginação global preservando ordenação e has_perfect_match ----------


def test_paginacao_global_ordena_antes_de_fatiar_e_mantem_has_perfect_match(
    client, db, login_as, aluno
):
    _create_student_profile(
        db,
        aluno,
        city_ibge=PATOS,
        vehicle_interest="car",
        objectives=["first_license", "highway_practice"],
    )
    login_as(aluno)

    page1 = client.get("/instrutores", params={"page": 1, "page_size": 2}).json()
    page2 = client.get("/instrutores", params={"page": 2, "page_size": 2}).json()

    assert page1["total"] == 13
    assert page1["has_perfect_match"] is True
    assert page1["guidance_message"] is None
    assert [i["display_name"] for i in page1["items"]] == ["Carlos Mendes", "Fernanda Lopes"]
    assert [i["compatibility"]["score"] for i in page1["items"]] == [100, 100]

    assert page2["total"] == 13
    assert page2["has_perfect_match"] is True
    assert page2["guidance_message"] is None
    assert page2["items"][0]["display_name"] == "Ana Souza"
    assert all(i["compatibility"]["score"] == 85 for i in page2["items"])


# ---------- 7. Zero resultados para aluno logado ----------


def test_busca_personalizada_zero_resultados_retorna_guidance(client, db, login_as, aluno):
    _create_student_profile(
        db,
        aluno,
        city_ibge=PATOS,
        vehicle_interest="car",
        objectives=["highway_practice"],
    )
    login_as(aluno)

    r = client.get(
        "/instrutores",
        params={"vehicle_type": "moto", "transmission": "automatico"},
    )
    assert r.status_code == 200
    body = r.json()

    assert body["items"] == []
    assert body["total"] == 0
    assert body["personalized"] is True
    assert body["has_perfect_match"] is False
    assert body["guidance_message"] == ZERO_RESULTS_GUIDANCE


# ---------- Extra: 3 objetivos e moto + primeira habilitação ----------


def test_tres_objetivos_preserva_ordem_das_tags_e_pontuacao_exata(client, db, login_as, aluno):
    _create_student_profile(
        db,
        aluno,
        city_ibge=PATOS,
        vehicle_interest="motorcycle",
        objectives=["highway_practice", "resume_driving", "first_license"],
    )
    login_as(aluno)

    r = client.get("/instrutores", params={"uf": "PB", "page_size": 50})
    assert r.status_code == 200
    body = r.json()

    by_name = {item["display_name"]: item for item in body["items"]}
    carlos = by_name["Carlos Mendes"]
    assert carlos["compatibility"]["score"] == 100
    assert carlos["compatibility"]["is_perfect_match"] is True
    assert carlos["compatibility"]["matched_criteria"] == 5
    assert carlos["compatibility"]["total_criteria"] == 5
    assert [t["code"] for t in carlos["compatibility"]["tags"]] == [
        "objective_highway_practice",
        "objective_resume_driving",
        "objective_first_license",
        "vehicle_match",
        "city_match",
    ]

    # Roberto Lima tem moto + rodovia, mas sem estrutura/urbano/palavras-chave de iniciante/retomada
    roberto = by_name["Roberto Lima"]
    assert roberto["compatibility"]["score"] == 45  # 0 (city) + 35 (moto) + 10 (1/3 objectives)
    assert roberto["compatibility"]["is_perfect_match"] is False
    assert roberto["compatibility"]["matched_criteria"] == 2
    assert roberto["compatibility"]["total_criteria"] == 5
