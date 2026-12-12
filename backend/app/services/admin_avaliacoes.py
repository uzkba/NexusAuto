from datetime import UTC, datetime

from sqlalchemy import select, update
from sqlalchemy.orm import Session, aliased

from app.models import Review, ReviewReport, User
from app.schemas.admin_avaliacoes import (
    AdminModerationOut,
    AdminReviewOut,
    AdminReviewReportOut,
    AdminUserOut,
    ModerationAction,
)


class AdminReviewReportNotFoundError(Exception):
    pass


class AdminReviewAlreadyHiddenError(Exception):
    pass


def list_active_review_reports(db: Session) -> list[AdminReviewReportOut]:
    author = aliased(User)
    instructor = aliased(User)
    reporter = aliased(User)
    rows = db.execute(
        select(
            ReviewReport,
            Review,
            author.display_name,
            instructor.display_name,
            reporter.display_name,
        )
        .join(Review, ReviewReport.review_id == Review.id)
        .join(author, Review.student_id == author.id)
        .join(instructor, Review.instructor_id == instructor.id)
        .join(reporter, ReviewReport.reporter_id == reporter.id)
        .where(
            ReviewReport.resolved_at.is_(None),
            Review.hidden.is_(False),
        )
        .order_by(ReviewReport.created_at, ReviewReport.id)
    ).all()

    return [
        AdminReviewReportOut(
            id=report.id,
            reason=report.reason,
            created_at=report.created_at,
            review=AdminReviewOut(
                id=review.id,
                rating=review.rating,
                comment=review.comment,
                author=AdminUserOut(
                    id=review.student_id,
                    display_name=author_name,
                ),
                instructor=AdminUserOut(
                    id=review.instructor_id,
                    display_name=instructor_name,
                ),
            ),
            reporter=AdminUserOut(
                id=report.reporter_id,
                display_name=reporter_name,
            ),
        )
        for report, review, author_name, instructor_name, reporter_name in rows
    ]


def moderate_review_report(
    db: Session,
    report_id: int,
    action: ModerationAction,
) -> AdminModerationOut:
    report = db.scalar(
        select(ReviewReport)
        .where(
            ReviewReport.id == report_id,
            ReviewReport.resolved_at.is_(None),
        )
        .with_for_update()
    )
    if report is None:
        raise AdminReviewReportNotFoundError

    review = db.get(Review, report.review_id, with_for_update=True)
    if review is None:
        raise AdminReviewReportNotFoundError
    if review.hidden:
        raise AdminReviewAlreadyHiddenError

    now = datetime.now(UTC)
    if action == "manter":
        report.resolved_at = now
        resolved_reports = 1
    else:
        review.hidden = True
        review.updated_at = now
        resolved_reports = db.execute(
            update(ReviewReport)
            .where(
                ReviewReport.review_id == review.id,
                ReviewReport.resolved_at.is_(None),
            )
            .values(resolved_at=now)
            .execution_options(synchronize_session=False)
        ).rowcount

    db.commit()
    return AdminModerationOut(
        report_id=report.id,
        review_id=review.id,
        action=action,
        hidden=review.hidden,
        resolved_reports=resolved_reports,
    )
