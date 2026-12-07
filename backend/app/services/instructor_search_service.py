# app/services/instructor_search_service.py
from dataclasses import dataclass, replace

from sqlalchemy import and_, func, select
from sqlalchemy.orm import Session, contains_eager, selectinload

from app.models import Review, Student, User
from app.models.catalog import City, TerrainType
from app.models.instructor import (
    Instructor,
    InstructorAvailability,
    InstructorCategory,
    Vehicle,
)
from app.schemas.instructor_public import CityOut
from app.schemas.instructor_search import (
    InstructorCardOut,
    InstructorCompatibilityOut,
    InstructorSearchOut,
)
from app.services.instructor_compatibility import (
    compatibility_guidance,
    compatibility_sort_key,
    evaluate_compatibility,
)
from app.services.instructor_public_service import _photo_url
from app.services.instructor_visibility import approved_only


@dataclass(frozen=True)
class SearchFilters:
    city_ibge: int | None = None
    uf: str | None = None
    categories: tuple[str, ...] = ()
    vehicle_type: str | None = None
    transmission: str | None = None
    dual_control: bool = False
    terrain_ids: tuple[int, ...] = ()
    weekdays: tuple[int, ...] = ()
    periods: tuple[str, ...] = ()


def get_student_profile(db: Session, viewer: User | None) -> Student | None:
    if viewer is None or getattr(viewer, "role", None) != "aluno":
        return None
    return db.get(Student, viewer.id)


def student_default_city(db: Session, viewer: User | None) -> int | None:
    if viewer is None or getattr(viewer, "role", None) != "aluno":
        return None
    return db.scalar(select(Student.city_ibge).where(Student.user_id == viewer.id))


def _conditions(f: SearchFilters) -> list:
    conds = [User.deleted_at.is_(None)]
    if f.city_ibge is not None:
        conds.append(Instructor.cities.any(City.ibge_code == f.city_ibge))
    if f.uf:
        conds.append(Instructor.cities.any(City.uf == f.uf))
    for c in f.categories:
        conds.append(Instructor.categories.any(InstructorCategory.category == c))

    vehicle = []
    if f.vehicle_type:
        vehicle.append(Vehicle.type == f.vehicle_type)
    if f.transmission:
        vehicle.append(Vehicle.transmission == f.transmission)
    if f.dual_control:
        vehicle.append(Vehicle.dual_control.is_(True))
    if vehicle:
        conds.append(Instructor.vehicles.any(and_(*vehicle)))

    if f.terrain_ids:
        conds.append(Instructor.terrains.any(TerrainType.id.in_(f.terrain_ids)))

    if f.weekdays or f.periods:
        av = []
        if f.weekdays:
            av.append(InstructorAvailability.weekday.in_(f.weekdays))
        if f.periods:
            av.append(InstructorAvailability.period.in_(f.periods))
        conds.append(Instructor.availability.any(and_(*av)))
    return conds


def _load_ratings(db: Session, instructor_ids: list) -> dict:
    if not instructor_ids:
        return {}
    rows = db.execute(
        select(Review.instructor_id, func.avg(Review.rating), func.count(Review.id))
        .where(Review.instructor_id.in_(instructor_ids), Review.hidden.is_(False))
        .group_by(Review.instructor_id)
    ).all()
    return {r[0]: (float(r[1]), r[2]) for r in rows}


def _build_card(
    instructor: Instructor,
    avg: float | None,
    count: int,
    compatibility: InstructorCompatibilityOut | None = None,
) -> InstructorCardOut:
    return InstructorCardOut(
        id=instructor.user_id,
        display_name=instructor.user.display_name,
        photo_url=_photo_url(instructor.photo_key),
        cities=[
            CityOut(ibge_code=c.ibge_code, name=c.name, uf=c.uf)
            for c in sorted(instructor.cities, key=lambda c: c.name)
        ],
        categories=sorted(c.category for c in instructor.categories),
        terrains=sorted(t.code for t in instructor.terrains),
        vehicle_types=sorted({v.type for v in instructor.vehicles}),
        rating_average=round(avg, 1) if avg is not None else None,
        rating_count=count,
        compatibility=compatibility,
    )


def search_instructors(
    db: Session,
    filters: SearchFilters,
    page: int,
    page_size: int,
    default_city_ibge: int | None = None,
    student: Student | None = None,
) -> InstructorSearchOut:
    if default_city_ibge is None and student is not None:
        default_city_ibge = student.city_ibge

    default_city = None
    if (
        filters.city_ibge is None
        and not filters.uf
        and default_city_ibge is not None
    ):
        filters = replace(filters, city_ibge=default_city_ibge)
        default_city = db.get(City, default_city_ibge)

    conds = _conditions(filters)
    base_query = (
        approved_only(select(Instructor).join(Instructor.user).where(*conds))
        .options(
            contains_eager(Instructor.user),
            selectinload(Instructor.categories),
            selectinload(Instructor.cities),
            selectinload(Instructor.terrains),
            selectinload(Instructor.vehicles),
        )
    )
    default_city_out = (
        CityOut(
            ibge_code=default_city.ibge_code,
            name=default_city.name,
            uf=default_city.uf,
        )
        if default_city
        else None
    )

    if student is None:
        total = db.scalar(
            approved_only(
                select(func.count())
                .select_from(Instructor)
                .join(Instructor.user)
                .where(*conds)
            )
        )

        instructors = db.scalars(
            base_query
            .order_by(User.display_name, Instructor.user_id)
            .offset((page - 1) * page_size)
            .limit(page_size)
        ).all()

        ratings = _load_ratings(db, [i.user_id for i in instructors])
        items = [
            _build_card(i, *ratings.get(i.user_id, (None, 0)))
            for i in instructors
        ]

        return InstructorSearchOut(
            items=items,
            total=total or 0,
            page=page,
            page_size=page_size,
            default_city=default_city_out,
        )

    instructors = db.scalars(base_query).all()
    ratings = _load_ratings(db, [i.user_id for i in instructors])

    ranked = [
        (i, evaluate_compatibility(student, i), *ratings.get(i.user_id, (None, 0)))
        for i in instructors
    ]
    ranked.sort(
        key=lambda row: compatibility_sort_key(row[0], row[1], row[2], row[3])
    )

    total = len(ranked)
    has_perfect_match = any(compat.is_perfect_match for _, compat, _, _ in ranked)
    start = (page - 1) * page_size
    page_slice = ranked[start : start + page_size]

    items = [
        _build_card(i, avg, count, compatibility=compat)
        for i, compat, avg, count in page_slice
    ]

    return InstructorSearchOut(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        default_city=default_city_out,
        personalized=True,
        has_perfect_match=has_perfect_match,
        guidance_message=compatibility_guidance(total, has_perfect_match),
    )