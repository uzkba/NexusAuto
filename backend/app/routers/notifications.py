from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies import get_current_user
from app.models import User
from app.schemas.notification import NotificationOut
from app.services import notification_service as service

router = APIRouter(prefix="/notificacoes", tags=["notificacoes"])


@router.get("", response_model=list[NotificationOut])
def listar_notificacoes(
    limit: int = Query(50, ge=1, le=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.list_notifications(db, user.id, limit)


@router.patch("/{notification_id}/lida", response_model=NotificationOut)
def marcar_notificacao_lida(
    notification_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return service.mark_notification_read(db, user.id, notification_id)
    except service.NotificationNotFoundError:
        raise HTTPException(status_code=404, detail="Notificação não encontrada.") from None
