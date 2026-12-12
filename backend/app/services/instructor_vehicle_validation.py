from collections.abc import Iterable
from typing import Literal

from app.models import Vehicle
from app.schemas.instructor_profile import CategoryVehicleAlertOut

CATEGORY_REQUIRED_VEHICLE_TYPE: dict[str, Literal["carro", "moto"]] = {
    "A": "moto",
    "B": "carro",
}


def compute_category_vehicle_alerts(
    categories: Iterable[str],
    vehicles: Iterable[Vehicle | str],
) -> list[CategoryVehicleAlertOut]:
    present_types = {
        (v if isinstance(v, str) else v.type).strip().lower()
        for v in vehicles
    }
    normalized_categories = sorted(
        {c.strip().upper() for c in categories if c and c.strip()}
    )

    alerts: list[CategoryVehicleAlertOut] = []
    for category in normalized_categories:
        required_type = CATEGORY_REQUIRED_VEHICLE_TYPE.get(category)
        if required_type is None or required_type in present_types:
            continue
        alerts.append(
            CategoryVehicleAlertOut(
                code="missing_vehicle_for_category",
                category=category,
                missing_vehicle_type=required_type,
                message=(
                    f"Você declarou a categoria {category}, mas ainda não "
                    f"cadastrou nenhum veículo do tipo {required_type}."
                ),
            )
        )
    return alerts
