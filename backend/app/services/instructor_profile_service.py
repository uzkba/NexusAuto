from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import (
    AccreditationSubmission,
    City,
    Instructor,
    InstructorCategory,
    TerrainType,
    User,
    Vehicle,
)
from app.schemas.instructor_profile import (
    VEHICLE_TYPE_TO_CATEGORY,
    InstructorProfileIn,
    InstructorProfileOut,
    InstructorVehiclesOut,
    TerrainOut,
    VehicleIn,
    VehicleOut,
)
from app.schemas.instructor_public import CityOut
from app.services import storage
from app.services.instructor_vehicle_validation import compute_category_vehicle_alerts


class ProfileNotFoundError(Exception):
    pass


class VehicleNotFoundError(Exception):
    pass


class InvalidReferenceError(Exception):
    def __init__(self, field: str, message: str):
        super().__init__(message)
        self.field = field
        self.message = message


def _load_all(db: Session, model, column, values, field: str, message: str):
    rows = db.scalars(select(model).where(column.in_(values))).all()
    if len(rows) != len(set(values)):
        raise InvalidReferenceError(field, message)
    return rows


def _latest_submission(db: Session, instructor_id: UUID) -> AccreditationSubmission | None:
    return db.scalars(
        select(AccreditationSubmission)
        .where(AccreditationSubmission.instructor_id == instructor_id)
        .order_by(
            AccreditationSubmission.submitted_at.desc(),
            AccreditationSubmission.id.desc(),
        )
        .limit(1)
    ).first()


def _sync_categories(instructor: Instructor, wanted: list[str]) -> None:
    wanted_set = set(wanted)
    current = {c.category for c in instructor.categories}
    # Diff em vez de recriar tudo: evita conflito de PK composta no mesmo flush.
    instructor.categories = [
        c for c in instructor.categories if c.category in wanted_set
    ] + [InstructorCategory(category=c) for c in sorted(wanted_set - current)]


def _sync_accreditation(db: Session, instructor: Instructor, number: str) -> None:
    latest = _latest_submission(db, instructor.user_id)
    if latest is None:
        db.add(AccreditationSubmission(instructor_id=instructor.user_id,
                                       accreditation_number=number))
        instructor.verification_status = "pendente"
    elif latest.accreditation_number != number:
        if latest.status == "pendente":
            latest.accreditation_number = number
        else:
            # Número alterado após análise: nova submissão volta para revisão.
            db.add(AccreditationSubmission(instructor_id=instructor.user_id,
                                           accreditation_number=number))
            instructor.verification_status = "pendente"


def _to_out(db: Session, user: User, instructor: Instructor) -> InstructorProfileOut:
    latest = _latest_submission(db, instructor.user_id)
    categories = sorted(c.category.strip() for c in instructor.categories)
    return InstructorProfileOut(
        display_name=user.display_name,
        accreditation_number=latest.accreditation_number if latest else None,
        verification_status=instructor.verification_status,
        categories=categories,
        cities=[
            CityOut(ibge_code=c.ibge_code, name=c.name, uf=c.uf)
            for c in sorted(instructor.cities, key=lambda c: c.name)
        ],
        terrains=[
            TerrainOut(id=t.id, code=t.code)
            for t in sorted(instructor.terrains, key=lambda t: t.id)
        ],
        phone=instructor.phone,
        bio=instructor.experience,
        training_structure=instructor.training_structure,
        category_vehicle_alerts=compute_category_vehicle_alerts(
            categories, instructor.vehicles
        ),
    )


def get_profile(db: Session, user: User) -> InstructorProfileOut:
    db_user = db.get(User, user.id)
    instructor = db.scalars(
        select(Instructor)
        .options(
            selectinload(Instructor.categories),
            selectinload(Instructor.cities),
            selectinload(Instructor.terrains),
            selectinload(Instructor.vehicles),
        )
        .where(Instructor.user_id == user.id)
    ).one_or_none()
    if instructor is None:
        raise ProfileNotFoundError
    return _to_out(db, db_user, instructor)


def save_profile(db: Session, user: User, data: InstructorProfileIn) -> InstructorProfileOut:
    cities = _load_all(
        db, City, City.ibge_code, data.city_ibge_codes,
        "city_ibge_codes", "Uma ou mais cidades informadas não existem.",
    )
    terrains = _load_all(
        db, TerrainType, TerrainType.id, data.terrain_ids,
        "terrain_ids", "Um ou mais tipos de terreno informados não existem.",
    )

    db_user = db.get(User, user.id)
    db_user.display_name = data.display_name

    instructor = db.get(Instructor, db_user.id)
    if instructor is None:
        instructor = Instructor(user_id=db_user.id)
        db.add(instructor)

    instructor.experience = data.bio
    instructor.training_structure = data.training_structure
    instructor.phone = data.phone
    instructor.cities = list(cities)
    instructor.terrains = list(terrains)
    _sync_categories(instructor, data.categories)
    db.flush()

    _sync_accreditation(db, instructor, data.accreditation_number)
    db.commit()
    return _to_out(db, db_user, instructor)

def attach_accreditation_file(
    db: Session, instructor_id: UUID, data: bytes, mime: str
) -> AccreditationSubmission:
    instructor = db.get(Instructor, instructor_id)
    latest = _latest_submission(db, instructor_id)
    if instructor is None or latest is None:
        raise ProfileNotFoundError

    new_key = storage.upload_accreditation_file(instructor_id, data, mime)
    old_key = None
    try:
        if latest.status == "pendente":
            old_key = latest.file_key
            latest.file_key = new_key
            submission = latest
        else:
            # Documento novo após análise volta para revisão (mesma regra do número).
            submission = AccreditationSubmission(
                instructor_id=instructor_id,
                accreditation_number=latest.accreditation_number,
                file_key=new_key,
                status="pendente",
            )
            db.add(submission)
            instructor.verification_status = "pendente"
        db.commit()
    except Exception:
        db.rollback()
        storage.delete_file(new_key)  # não deixa objeto órfão no bucket
        raise

    if old_key and old_key != new_key:
        storage.delete_file(old_key)
    return submission


def _vehicle_to_out(vehicle: Vehicle) -> VehicleOut:
    return VehicleOut(
        id=vehicle.id,
        type=vehicle.type,
        brand_model=vehicle.brand_model,
        year=vehicle.year,
        transmission=vehicle.transmission,
        dual_control=vehicle.dual_control,
        category=vehicle.category.strip(),
    )


def _get_owned_vehicle(db: Session, user_id: UUID, vehicle_id: int) -> Vehicle:
    vehicle = db.scalars(
        select(Vehicle).where(
            Vehicle.id == vehicle_id,
            Vehicle.instructor_id == user_id,
        )
    ).one_or_none()
    if vehicle is None:
        raise VehicleNotFoundError
    return vehicle


def list_vehicles(db: Session, user: User) -> InstructorVehiclesOut:
    instructor = db.scalars(
        select(Instructor)
        .options(
            selectinload(Instructor.categories),
            selectinload(Instructor.vehicles),
        )
        .where(Instructor.user_id == user.id)
    ).one_or_none()
    if instructor is None:
        return InstructorVehiclesOut(
            items=[],
            declared_categories=[],
            category_vehicle_alerts=[],
        )
    vehicles = sorted(instructor.vehicles, key=lambda v: v.id)
    declared_categories = sorted(c.category.strip() for c in instructor.categories)
    return InstructorVehiclesOut(
        items=[_vehicle_to_out(v) for v in vehicles],
        declared_categories=declared_categories,
        category_vehicle_alerts=compute_category_vehicle_alerts(
            declared_categories, vehicles
        ),
    )


def create_vehicle(db: Session, user: User, data: VehicleIn) -> VehicleOut:
    instructor = db.get(Instructor, user.id)
    if instructor is None:
        instructor = Instructor(user_id=user.id, verification_status="pendente")
        db.add(instructor)
        db.flush()

    vehicle = Vehicle(
        instructor_id=user.id,
        type=data.type,
        brand_model=data.brand_model,
        year=data.year,
        transmission=data.transmission,
        dual_control=data.dual_control,
        category=data.category or VEHICLE_TYPE_TO_CATEGORY[data.type],
    )
    db.add(vehicle)
    db.commit()
    db.refresh(vehicle)
    return _vehicle_to_out(vehicle)


def update_vehicle(
    db: Session, user: User, vehicle_id: int, data: VehicleIn
) -> VehicleOut:
    vehicle = _get_owned_vehicle(db, user.id, vehicle_id)
    vehicle.type = data.type
    vehicle.brand_model = data.brand_model
    vehicle.year = data.year
    vehicle.transmission = data.transmission
    vehicle.dual_control = data.dual_control
    vehicle.category = data.category or VEHICLE_TYPE_TO_CATEGORY[data.type]
    db.commit()
    db.refresh(vehicle)
    return _vehicle_to_out(vehicle)


def delete_vehicle(db: Session, user: User, vehicle_id: int) -> None:
    vehicle = _get_owned_vehicle(db, user.id, vehicle_id)
    db.delete(vehicle)
    db.commit()
