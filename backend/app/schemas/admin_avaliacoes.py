from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict

ModerationAction = Literal["manter", "ocultar"]


class AdminUserOut(BaseModel):
    id: UUID
    display_name: str


class AdminReviewOut(BaseModel):
    id: int
    rating: int
    comment: str | None
    author: AdminUserOut
    instructor: AdminUserOut


class AdminReviewReportOut(BaseModel):
    id: int
    reason: str
    created_at: datetime
    review: AdminReviewOut
    reporter: AdminUserOut


class AdminModerationIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    action: ModerationAction


class AdminModerationOut(BaseModel):
    report_id: int
    review_id: int
    action: ModerationAction
    hidden: bool
    resolved_reports: int
