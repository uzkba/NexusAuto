import re
from datetime import UTC, datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.schemas.instructor_public import CityOut

VehicleType = Literal["carro", "moto"]

VEHICLE_TYPE_TO_CATEGORY: dict[str, Literal["A", "B"]] = {
    "carro": "B",
    "moto": "A",
}


class TerrainOut(BaseModel):
    id: int
    code: str


class InstructorProfileIn(BaseModel):
    display_name: str
    accreditation_number: str
    categories: list[Literal["A", "B"]]
    city_ibge_codes: list[int]
    terrain_ids: list[int]
    phone: str
    bio: str | None = None
    training_structure: str | None = None

    @field_validator("display_name")
    @classmethod
    def _display_name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Informe o nome de exibição.")
        if len(v) > 120:
            raise ValueError("O nome de exibição deve ter no máximo 120 caracteres.")
        return v

    @field_validator("accreditation_number")
    @classmethod
    def _accreditation_number(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Informe o número de credenciamento.")
        return v

    @field_validator("categories")
    @classmethod
    def _categories(cls, v: list[str]) -> list[str]:
        if not v:
            raise ValueError("Selecione ao menos uma categoria (A ou B).")
        return sorted(set(v))

    @field_validator("city_ibge_codes")
    @classmethod
    def _cities(cls, v: list[int]) -> list[int]:
        if not v:
            raise ValueError("Selecione ao menos uma cidade de atuação.")
        return sorted(set(v))

    @field_validator("terrain_ids")
    @classmethod
    def _terrains(cls, v: list[int]) -> list[int]:
        if not v:
            raise ValueError("Selecione ao menos um tipo de terreno.")
        return sorted(set(v))

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str) -> str:
        digits = re.sub(r"\D", "", v)
        if digits.startswith("55") and len(digits) > 11:
            digits = digits[2:]
        if len(digits) not in (10, 11):
            raise ValueError(
                "Telefone inválido. Informe DDD e número, ex.: (83) 99999-0001."
            )
        return digits

    @field_validator("bio", "training_structure")
    @classmethod
    def _optional_text(cls, v: str | None) -> str | None:
        return (v or "").strip() or None


class CategoryVehicleAlertOut(BaseModel):
    code: Literal["missing_vehicle_for_category"]
    category: Literal["A", "B"]
    missing_vehicle_type: VehicleType
    message: str


class InstructorProfileOut(BaseModel):
    display_name: str
    accreditation_number: str | None
    verification_status: Literal["pendente", "aprovado", "rejeitado"]
    categories: list[Literal["A", "B"]]
    cities: list[CityOut]
    terrains: list[TerrainOut]
    phone: str | None
    bio: str | None
    training_structure: str | None
    category_vehicle_alerts: list[CategoryVehicleAlertOut] = Field(default_factory=list)


class VehicleIn(BaseModel):
    type: VehicleType
    brand_model: str
    year: int
    transmission: Literal["manual", "automatico"]
    dual_control: bool
    category: Literal["A", "B"] | None = None

    @field_validator("type", mode="before")
    @classmethod
    def _type(cls, v: object) -> str:
        normalized = v.strip().lower() if isinstance(v, str) else ""
        if normalized not in VEHICLE_TYPE_TO_CATEGORY:
            raise ValueError("Informe o tipo de veículo (carro ou moto).")
        return normalized

    @field_validator("brand_model")
    @classmethod
    def _brand_model(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Informe a marca e o modelo do veículo.")
        if len(v) > 120:
            raise ValueError("A marca e o modelo devem ter no máximo 120 caracteres.")
        return v

    @field_validator("year", mode="before")
    @classmethod
    def _year(cls, v: object) -> int:
        max_year = datetime.now(UTC).year + 1
        parsed: int | None = None
        if isinstance(v, int) and not isinstance(v, bool):
            parsed = v
        elif isinstance(v, str) and re.fullmatch(r"-?\d+", v.strip()):
            parsed = int(v.strip())
        if parsed is None or parsed < 1980 or parsed > max_year:
            raise ValueError(f"Informe um ano válido entre 1980 e {max_year}.")
        return parsed

    @field_validator("transmission", mode="before")
    @classmethod
    def _transmission(cls, v: object) -> str:
        normalized = v.strip().lower() if isinstance(v, str) else ""
        if normalized not in ("manual", "automatico"):
            raise ValueError("Informe o tipo de câmbio (manual ou automático).")
        return normalized

    @field_validator("category", mode="before")
    @classmethod
    def _category(cls, v: object) -> object:
        if isinstance(v, str):
            return v.strip().upper()
        return v

    @model_validator(mode="after")
    def _sync_category(self):
        expected = VEHICLE_TYPE_TO_CATEGORY[self.type]
        if self.category is None:
            self.category = expected
        elif self.category != expected:
            raise ValueError(
                "A categoria do veículo deve corresponder ao tipo informado (carro → B, moto → A)."
            )
        return self


class VehicleOut(BaseModel):
    id: int
    type: VehicleType
    brand_model: str
    year: int
    transmission: Literal["manual", "automatico"]
    dual_control: bool
    category: Literal["A", "B"]


class InstructorVehiclesOut(BaseModel):
    items: list[VehicleOut]
    declared_categories: list[Literal["A", "B"]] = Field(default_factory=list)
    category_vehicle_alerts: list[CategoryVehicleAlertOut] = Field(default_factory=list)
