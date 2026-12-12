from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, field_validator, model_validator


class AdminAccreditationListItem(BaseModel):
    id: int
    instructor_id: UUID
    instructor_name: str
    accreditation_number: str
    submitted_at: datetime
    has_document: bool


class AdminAccreditationDocumentOut(BaseModel):
    url: str
    expires_in: int


class AdminAccreditationDecisionIn(BaseModel):
    decision: Literal["aprovado", "rejeitado"]
    rejection_reason: str | None = None

    @field_validator("rejection_reason")
    @classmethod
    def _normalize_reason(cls, value: str | None) -> str | None:
        return (value or "").strip() or None

    @model_validator(mode="after")
    def _require_rejection_reason(self):
        if self.decision == "rejeitado" and self.rejection_reason is None:
            raise ValueError("Informe o motivo da rejeição.")
        return self


class AdminAccreditationDecisionOut(BaseModel):
    id: int
    instructor_id: UUID
    status: Literal["aprovado", "rejeitado"]
    rejection_reason: str | None
    reviewed_by: UUID
    reviewed_at: datetime
