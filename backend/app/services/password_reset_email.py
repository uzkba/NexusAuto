import html
import json
import logging
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from app.core.config import settings

logger = logging.getLogger(__name__)
RESEND_URL = "https://api.resend.com/emails"


def build_reset_url(token: str) -> str:
    query = urlencode({"token": token})
    return f"{settings.frontend_origin.rstrip('/')}/redefinir-senha?{query}"


def send_password_reset_email(email: str, token: str) -> None:
    reset_url = build_reset_url(token)
    if not settings.resend_api_key or not settings.email_from:
        if settings.environment.lower() == "development":
            logger.warning(
                "Resend não configurado. Link de recuperação exclusivo para "
                "desenvolvimento: %s",
                reset_url,
            )
        else:
            logger.error(
                "Resend não configurado; o e-mail de recuperação não foi enviado."
            )
        return

    safe_url = html.escape(reset_url, quote=True)
    payload = {
        "from": settings.email_from,
        "to": [email],
        "subject": "Recuperação de senha | NEXUS AUTO",
        "html": (
            "<p>Recebemos uma solicitação para redefinir sua senha no NEXUS AUTO.</p>"
            f'<p><a href="{safe_url}">Redefinir minha senha</a></p>'
            "<p>O link expira em 30 minutos e pode ser usado uma única vez.</p>"
            "<p>Se você não fez esta solicitação, ignore este e-mail.</p>"
        ),
        "text": (
            "Recebemos uma solicitação para redefinir sua senha no NEXUS AUTO.\n\n"
            f"Acesse: {reset_url}\n\n"
            "O link expira em 30 minutos e pode ser usado uma única vez. "
            "Se você não fez esta solicitação, ignore este e-mail."
        ),
    }
    request = Request(
        RESEND_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {settings.resend_api_key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    with urlopen(request, timeout=10) as response:
        response.read()


def send_password_reset_email_safely(email: str, token: str) -> None:
    try:
        send_password_reset_email(email, token)
    except Exception:
        logger.exception("Falha ao enviar o e-mail de recuperação de senha.")
