import unicodedata

from app.enums.enum import StudentObjective, VehicleInterest
from app.models.instructor import Instructor
from app.models.user import Student
from app.schemas.instructor_search import CompatibilityTagOut, InstructorCompatibilityOut

CITY_WEIGHT = 35
VEHICLE_WEIGHT = 35
OBJECTIVES_WEIGHT = 30

_VEHICLE_INTEREST_MAP: dict[str, tuple[str, str]] = {
    VehicleInterest.CAR.value: ("carro", "B"),
    VehicleInterest.MOTORCYCLE.value: ("moto", "A"),
}

_FIRST_LICENSE_KEYWORDS = (
    "primeira habilit",
    "iniciante",
    "baliza",
    "patio",
    "pista",
)

_RESUME_DRIVING_KEYWORDS = (
    "retom",
    "medo",
    "habilitad",
    "reciclag",
    "aperfeicoa",
    "seguranca",
    "confianca",
)

NO_PERFECT_MATCH_GUIDANCE = (
    "Não encontramos um instrutor que atenda a todas as suas preferências ao mesmo tempo. "
    "Os resultados abaixo estão ordenados pelos perfis mais compatíveis — você pode ajustar "
    "os filtros, buscar em todo o estado ou atualizar suas preferências."
)

ZERO_RESULTS_GUIDANCE = (
    "Não encontramos instrutores compatíveis com as suas preferências e os filtros atuais. "
    "Tente ampliar os filtros, buscar em todo o estado ou atualizar seu perfil de aluno."
)


def _normalize(text: str | None) -> str:
    decomposed = unicodedata.normalize("NFKD", text or "")
    return "".join(c for c in decomposed if not unicodedata.combining(c)).lower()


def _matches_first_license(
    student: Student,
    instructor: Instructor,
    expected_category: str | None,
    categories: set[str],
    terrain_codes: set[str],
    normalized_text: str,
) -> bool:
    if expected_category is None or expected_category not in categories:
        return False

    if student.vehicle_interest == VehicleInterest.CAR.value and any(
        v.type == "carro" and v.dual_control for v in instructor.vehicles
    ):
        return True

    if student.vehicle_interest == VehicleInterest.MOTORCYCLE.value and (
        "urbano" in terrain_codes or bool((instructor.training_structure or "").strip())
    ):
        return True

    return any(term in normalized_text for term in _FIRST_LICENSE_KEYWORDS)


def _matches_resume_driving(terrain_codes: set[str], normalized_text: str) -> bool:
    if any(term in normalized_text for term in _RESUME_DRIVING_KEYWORDS):
        return True
    return "urbano" in terrain_codes and "rodovia" in terrain_codes


def evaluate_compatibility(
    student: Student,
    instructor: Instructor,
) -> InstructorCompatibilityOut:
    expected_vehicle_type, expected_category = _VEHICLE_INTEREST_MAP.get(
        student.vehicle_interest, (None, None)
    )

    city_codes = {c.ibge_code for c in instructor.cities}
    categories = {c.category for c in instructor.categories}
    terrain_codes = {t.code for t in instructor.terrains}
    normalized_text = _normalize(
        f"{instructor.experience or ''} {instructor.training_structure or ''}"
    )

    city_matched = student.city_ibge in city_codes
    vehicle_matched = expected_vehicle_type is not None and any(
        v.type == expected_vehicle_type for v in instructor.vehicles
    )

    objectives = list(dict.fromkeys(student.objectives))
    objective_tags: list[CompatibilityTagOut] = []
    matched_objectives = 0

    for objective in objectives:
        if objective == StudentObjective.HIGHWAY_PRACTICE.value:
            if "rodovia" in terrain_codes:
                matched_objectives += 1
                objective_tags.append(
                    CompatibilityTagOut(
                        kind="objective",
                        code="objective_highway_practice",
                        label="Atende seu objetivo de Prática em Rodovia",
                    )
                )
        elif objective == StudentObjective.FIRST_LICENSE.value:
            if _matches_first_license(
                student,
                instructor,
                expected_category,
                categories,
                terrain_codes,
                normalized_text,
            ):
                matched_objectives += 1
                objective_tags.append(
                    CompatibilityTagOut(
                        kind="objective",
                        code="objective_first_license",
                        label="Atende seu objetivo de Primeira Habilitação",
                    )
                )
        elif (
            objective == StudentObjective.RESUME_DRIVING.value
            and _matches_resume_driving(terrain_codes, normalized_text)
        ):
            matched_objectives += 1
            objective_tags.append(
                CompatibilityTagOut(
                    kind="objective",
                    code="objective_resume_driving",
                    label="Atende seu objetivo de Retomada da Direção",
                )
            )

    tags: list[CompatibilityTagOut] = list(objective_tags)
    if vehicle_matched:
        tags.append(
            CompatibilityTagOut(
                kind="vehicle",
                code="vehicle_match",
                label="Possui o veículo de seu interesse",
            )
        )
    if city_matched:
        tags.append(
            CompatibilityTagOut(
                kind="city",
                code="city_match",
                label="Atende na sua cidade",
            )
        )

    city_pts = CITY_WEIGHT if city_matched else 0
    vehicle_pts = VEHICLE_WEIGHT if vehicle_matched else 0
    objectives_pts = (OBJECTIVES_WEIGHT * matched_objectives) // len(objectives) if objectives else 0
    score = city_pts + vehicle_pts + objectives_pts

    total_criteria = 2 + len(objectives)
    matched_criteria = int(city_matched) + int(vehicle_matched) + matched_objectives
    is_perfect_match = matched_criteria == total_criteria

    return InstructorCompatibilityOut(
        score=score,
        is_perfect_match=is_perfect_match,
        matched_criteria=matched_criteria,
        total_criteria=total_criteria,
        tags=tags,
    )


def compatibility_sort_key(
    instructor: Instructor,
    compatibility: InstructorCompatibilityOut,
    rating_avg: float | None,
    rating_count: int,
) -> tuple[int, float, int, str, str]:
    return (
        -compatibility.score,
        -(rating_avg if rating_avg is not None else -1.0),
        -rating_count,
        instructor.user.display_name.lower(),
        str(instructor.user_id),
    )


def compatibility_guidance(total: int, has_perfect_match: bool) -> str | None:
    if has_perfect_match:
        return None
    if total > 0:
        return NO_PERFECT_MATCH_GUIDANCE
    return ZERO_RESULTS_GUIDANCE
