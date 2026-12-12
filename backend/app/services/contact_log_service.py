from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import ContactLog, Instructor, Student, User
from app.schemas.contact_log import ContactLogOut
from app.services.instructor_visibility import approved_only


class InstructorNotFoundError(Exception):
    pass


class StudentProfileRequiredError(Exception):
    pass


def create_contact_log(db: Session, student_id: UUID, instructor_id: UUID) -> ContactLogOut:
    visible_instructor_id = db.scalar(
        approved_only(
            select(Instructor.user_id)
            .join(Instructor.user)
            .where(
                Instructor.user_id == instructor_id,
                User.deleted_at.is_(None),
            )
        )
    )
    if visible_instructor_id is None:
        raise InstructorNotFoundError
    if db.get(Student, student_id) is None:
        raise StudentProfileRequiredError

    contact_log = ContactLog(student_id=student_id, instructor_id=instructor_id)
    db.add(contact_log)
    db.commit()
    db.refresh(contact_log)
    return ContactLogOut.model_validate(contact_log)
