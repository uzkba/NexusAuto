from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import AccreditationSubmission, Instructor, User
from app.schemas.admin_credenciamento import (
    AdminAccreditationDecisionIn,
    AdminAccreditationDecisionOut,
    AdminAccreditationListItem,
)


class AccreditationNotFoundError(Exception):
    pass


class AccreditationDecisionConflictError(Exception):
    pass


class AccreditationDocumentNotFoundError(Exception):
    pass


def list_pending_submissions(db: Session) -> list[AdminAccreditationListItem]:
    rows = db.execute(
        select(AccreditationSubmission, User.display_name)
        .join(Instructor, Instructor.user_id == AccreditationSubmission.instructor_id)
        .join(User, User.id == Instructor.user_id)
        .where(AccreditationSubmission.status == "pendente")
        .order_by(AccreditationSubmission.submitted_at, AccreditationSubmission.id)
    ).all()
    return [
        AdminAccreditationListItem(
            id=submission.id,
            instructor_id=submission.instructor_id,
            instructor_name=instructor_name,
            accreditation_number=submission.accreditation_number,
            submitted_at=submission.submitted_at,
            has_document=bool(submission.file_key),
        )
        for submission, instructor_name in rows
    ]


def get_submission_document_key(db: Session, submission_id: int) -> str:
    submission = db.get(AccreditationSubmission, submission_id)
    if submission is None:
        raise AccreditationNotFoundError
    if not submission.file_key:
        raise AccreditationDocumentNotFoundError
    return submission.file_key


def decide_submission(
    db: Session,
    submission_id: int,
    admin_id: UUID,
    data: AdminAccreditationDecisionIn,
) -> AdminAccreditationDecisionOut:
    submission = db.scalar(
        select(AccreditationSubmission)
        .where(AccreditationSubmission.id == submission_id)
        .with_for_update()
    )
    if submission is None:
        raise AccreditationNotFoundError
    if submission.status != "pendente":
        raise AccreditationDecisionConflictError

    instructor = db.get(Instructor, submission.instructor_id, with_for_update=True)
    if instructor is None:
        raise AccreditationNotFoundError

    reason = data.rejection_reason if data.decision == "rejeitado" else None
    submission.status = data.decision
    submission.rejection_reason = reason
    submission.reviewed_by = admin_id
    submission.reviewed_at = datetime.now(UTC)
    instructor.verification_status = data.decision

    try:
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(submission)

    return AdminAccreditationDecisionOut(
        id=submission.id,
        instructor_id=submission.instructor_id,
        status=submission.status,
        rejection_reason=submission.rejection_reason,
        reviewed_by=submission.reviewed_by,
        reviewed_at=submission.reviewed_at,
    )
