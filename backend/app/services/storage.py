import logging
import uuid

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError
from fastapi import UploadFile

from app.core.config import settings

logger = logging.getLogger(__name__)
MAX_SIZE = 5 * 1024 * 1024
ACCREDITATION_DOWNLOAD_EXPIRES_IN = 300
EXT_BY_MIME = {"application/pdf": ".pdf", "image/jpeg": ".jpg", "image/png": ".png"}


class InvalidFileError(Exception):
    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


class StorageUnavailableError(Exception):
    pass


class StorageFileNotFoundError(Exception):
    pass


def _detect_mime(head: bytes) -> str | None:
    if head.startswith(b"%PDF-"):
        return "application/pdf"
    if head.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    return None


def validate_upload(file: UploadFile) -> tuple[bytes, str]:
    data = file.file.read(MAX_SIZE + 1)
    if len(data) > MAX_SIZE:
        raise InvalidFileError("O arquivo excede o tamanho máximo de 5MB.")
    if not data:
        raise InvalidFileError("O arquivo está vazio.")
    mime = _detect_mime(data[:16])  # magic bytes; extensão e content-type do cliente não valem
    if mime is None:
        raise InvalidFileError("Formato inválido. Envie PDF, JPG ou PNG.")
    return data, mime


def _client():
    return boto3.client(
        "s3",
        endpoint_url=settings.s3_endpoint_url or None,
        aws_access_key_id=settings.s3_access_key_id,
        aws_secret_access_key=settings.s3_secret_access_key,
        config=Config(signature_version="s3v4"),
    )


def upload_accreditation_file(instructor_id: uuid.UUID, data: bytes, mime: str) -> str:
    if not settings.s3_bucket:
        raise StorageUnavailableError  # defaults do config são vazios
    key = f"accreditations/{instructor_id}/{uuid.uuid4().hex}{EXT_BY_MIME[mime]}"
    try:
        _client().put_object(
            Bucket=settings.s3_bucket, Key=key, Body=data, ContentType=mime
        )  # sem ACL pública: o bucket tem que ser privado
    except (BotoCoreError, ClientError):
        raise StorageUnavailableError from None
    return key


def delete_file(key: str) -> None:
    try:
        _client().delete_object(Bucket=settings.s3_bucket, Key=key)
    except (BotoCoreError, ClientError):
        # limpeza best-effort: não pode derrubar a requisição
        logger.warning("Falha ao apagar objeto %s do storage.", key, exc_info=True)


def generate_accreditation_download_url(
    key: str,
    expires_in: int = ACCREDITATION_DOWNLOAD_EXPIRES_IN,
) -> str:
    if not settings.s3_bucket:
        raise StorageUnavailableError

    try:
        client = _client()
        client.head_object(Bucket=settings.s3_bucket, Key=key)
        return client.generate_presigned_url(
            "get_object",
            Params={"Bucket": settings.s3_bucket, "Key": key},
            ExpiresIn=expires_in,
        )
    except ClientError as exc:
        error = exc.response.get("Error", {})
        status_code = exc.response.get("ResponseMetadata", {}).get("HTTPStatusCode")
        if error.get("Code") in {"404", "NoSuchKey", "NotFound"} or status_code == 404:
            raise StorageFileNotFoundError from None
        raise StorageUnavailableError from None
    except BotoCoreError:
        raise StorageUnavailableError from None
