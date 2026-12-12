import re
import uuid
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

TERMS_VERSION = "2026-12"  # mude quando os termos forem atualizados

PublicRole = Literal["aluno", "instrutor"]
UserRole = Literal["aluno", "instrutor", "admin"]


def _normalize_email(value: str) -> str:
    return value.strip().lower()


def validate_password_strength(value: str) -> str:
    if not re.search(r"[A-Za-z]", value) or not re.search(r"\d", value):
        raise ValueError("A senha deve ter letras e números.")
    return value


class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    role: PublicRole
    accepted_terms: bool

    @field_validator("name")
    @classmethod
    def clean_name(cls, v: str) -> str:
        v = " ".join(v.split())
        if len(v) < 2:
            raise ValueError("Informe seu nome.")
        return v

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return _normalize_email(v)

    @field_validator("password")
    @classmethod
    def strong_enough(cls, v: str) -> str:
        return validate_password_strength(v)

    @field_validator("accepted_terms")
    @classmethod
    def must_accept(cls, v: bool) -> bool:
        if v is not True:
            raise ValueError("É necessário aceitar os termos de uso.")
        return v


class RegisterResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    email: str
    role: PublicRole


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return _normalize_email(v)


class AuthUser(BaseModel):
    id: uuid.UUID
    name: str
    email: str
    role: UserRole


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: AuthUser
