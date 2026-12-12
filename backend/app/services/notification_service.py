import logging
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from typing import Literal
from uuid import UUID

from fastapi import BackgroundTasks
from sqlalchemy import String, cast, exists, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.core.database import SessionLocal
from app.models import ContactLog, Notification, Review, User

logger = logging.getLogger(__name__)

ACCREDITATION_APPROVED = "accreditation_approved"
ACCREDITATION_REJECTED = "accreditation_rejected"
NEW_REVIEW = "new_review"
REVIEW_REMINDER = "review_reminder"

SessionFactory = Callable[[], Session]
AccreditationDecision = Literal["aprovado", "rejeitado"]


def get_notification_session_factory() -> sessionmaker[Session]:
    """Fornece sessões independentes da requisição para tarefas em segundo plano."""
    return SessionLocal


def send_in_app(
    db: Session,
    *,
    user_id: UUID,
    notification_type: str,
    payload: dict,
) -> Notification:
    notification = Notification(user_id=user_id, type=notification_type, payload=payload)
    db.add(notification)
    db.commit()
    db.refresh(notification)
    return notification


def list_notifications(db: Session, user_id: UUID, limit: int = 50) -> list[Notification]:
    return list(
        db.scalars(
            select(Notification)
            .where(Notification.user_id == user_id)
            .order_by(Notification.created_at.desc(), Notification.id.desc())
            .limit(limit)
        ).all()
    )


class NotificationNotFoundError(Exception):
    pass


def mark_notification_read(db: Session, user_id: UUID, notification_id: int) -> Notification:
    notification = db.scalar(
        select(Notification).where(
            Notification.id == notification_id,
            Notification.user_id == user_id,
        )
    )
    if notification is None:
        raise NotificationNotFoundError
    if notification.read_at is None:
        notification.read_at = datetime.now(UTC)
        db.commit()
        db.refresh(notification)
    return notification


def dispatch_new_review(
    review_id: int,
    *,
    session_factory: SessionFactory = SessionLocal,
) -> None:
    """Worker do BackgroundTasks; nunca propaga falha para a criação da avaliação."""
    try:
        with session_factory() as db:
            row = db.execute(
                select(Review, User.display_name)
                .join(User, User.id == Review.student_id)
                .where(Review.id == review_id)
            ).one_or_none()
            if row is None:
                logger.warning("Avaliação %s não encontrada para notificação", review_id)
                return
            review, student_name = row
            send_in_app(
                db,
                user_id=review.instructor_id,
                notification_type=NEW_REVIEW,
                payload={
                    "review_id": review.id,
                    "instructor_id": str(review.instructor_id),
                    "student_id": str(review.student_id),
                    "student_name": student_name,
                    "rating": review.rating,
                    "message": f"{student_name} avaliou você com {review.rating} estrelas.",
                },
            )
    except Exception:
        logger.exception("Falha ao notificar instrutor sobre avaliação %s", review_id)


def schedule_new_review(
    background_tasks: BackgroundTasks,
    review_id: int,
    *,
    session_factory: SessionFactory,
) -> None:
    background_tasks.add_task(
        dispatch_new_review,
        review_id,
        session_factory=session_factory,
    )


def dispatch_accreditation_decision(
    *,
    instructor_id: UUID,
    submission_id: int,
    decision: AccreditationDecision,
    rejection_reason: str | None = None,
    session_factory: SessionFactory = SessionLocal,
) -> None:
    """Worker chamado pelo hook de decisão; falhas ficam apenas no log."""
    try:
        if decision not in ("aprovado", "rejeitado"):
            raise ValueError("Decisão de credenciamento inválida")
        notification_type = (
            ACCREDITATION_APPROVED
            if decision == "aprovado"
            else ACCREDITATION_REJECTED
        )
        message = (
            "Seu credenciamento foi aprovado."
            if decision == "aprovado"
            else "Seu credenciamento foi rejeitado."
        )
        with session_factory() as db:
            send_in_app(
                db,
                user_id=instructor_id,
                notification_type=notification_type,
                payload={
                    "submission_id": submission_id,
                    "instructor_id": str(instructor_id),
                    "decision": decision,
                    "rejection_reason": rejection_reason,
                    "message": message,
                },
            )
    except Exception:
        logger.exception(
            "Falha ao notificar instrutor %s sobre credenciamento %s",
            instructor_id,
            submission_id,
        )


def schedule_accreditation_decision(
    background_tasks: BackgroundTasks,
    *,
    instructor_id: UUID,
    submission_id: int,
    decision: AccreditationDecision,
    rejection_reason: str | None = None,
    session_factory: SessionFactory = SessionLocal,
) -> None:
    """Hook para a futura decisão admin da issue #20, após persistir a decisão."""
    background_tasks.add_task(
        dispatch_accreditation_decision,
        instructor_id=instructor_id,
        submission_id=submission_id,
        decision=decision,
        rejection_reason=rejection_reason,
        session_factory=session_factory,
    )


def process_review_reminders(
    db: Session,
    *,
    now: datetime | None = None,
    days: int | None = None,
) -> int:
    """Ponto de invocação para um job futuro; envia cada lembrete no máximo uma vez."""
    reminder_days = settings.review_reminder_days if days is None else days
    if reminder_days < 0:
        raise ValueError("O período do lembrete não pode ser negativo")
    reference = now or datetime.now(UTC)
    cutoff = reference - timedelta(days=reminder_days)

    has_review = exists().where(
        Review.student_id == ContactLog.student_id,
        Review.instructor_id == ContactLog.instructor_id,
    )
    has_reminder = exists().where(
        Notification.user_id == ContactLog.student_id,
        Notification.type == REVIEW_REMINDER,
        Notification.payload["contact_log_id"].astext == cast(ContactLog.id, String),
    )
    candidates = db.execute(
        select(
            ContactLog.id,
            ContactLog.student_id,
            ContactLog.instructor_id,
            User.display_name,
        )
        .join(User, User.id == ContactLog.instructor_id)
        .where(
            ContactLog.created_at <= cutoff,
            ~has_review,
            ~has_reminder,
        )
        .order_by(ContactLog.id)
    ).all()

    sent = 0
    for contact_id, student_id, instructor_id, instructor_name in candidates:
        try:
            send_in_app(
                db,
                user_id=student_id,
                notification_type=REVIEW_REMINDER,
                payload={
                    "contact_log_id": contact_id,
                    "instructor_id": str(instructor_id),
                    "instructor_name": instructor_name,
                    "message": f"Que tal avaliar suas aulas com {instructor_name}?",
                },
            )
            sent += 1
        except IntegrityError as exc:
            db.rollback()
            if "uq_notifications_review_reminder_contact" in str(exc.orig):
                continue
            logger.exception("Falha ao enviar lembrete do contato %s", contact_id)
        except Exception:
            db.rollback()
            logger.exception("Falha ao enviar lembrete do contato %s", contact_id)
    return sent
