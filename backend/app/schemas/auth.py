import re
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, EmailStr, ConfigDict, field_validator

USERNAME_PATTERN = re.compile(r"^[a-z0-9._-]{3,64}$")


def normalize_username(value: str) -> str:
    clean = (value or "").strip().lower()
    if not USERNAME_PATTERN.match(clean):
        raise ValueError(
            "Username must be 3-64 characters and contain only letters, numbers, dots, underscores, or hyphens"
        )
    return clean


def normalize_optional_email(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    clean = value.strip()
    return clean.lower() if clean else None


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str
    user_name: str
    username: str
    email: Optional[str] = None


class TokenData(BaseModel):
    sub: Optional[str] = None
    role: Optional[str] = None


class LoginRequest(BaseModel):
    username: str
    password: str

    @field_validator("username")
    @classmethod
    def validate_login_username(cls, v: str) -> str:
        clean = (v or "").strip()
        if not clean:
            raise ValueError("Username is required")
        return clean


class UserBase(BaseModel):
    username: str
    email: Optional[EmailStr] = None
    full_name: str
    role: str = "STAFF"
    is_active: bool = True

    @field_validator("username")
    @classmethod
    def validate_username(cls, v: str) -> str:
        return normalize_username(v)

    @field_validator("email", mode="before")
    @classmethod
    def empty_email_to_none(cls, v):
        if isinstance(v, str) and not v.strip():
            return None
        return v


class UserCreate(UserBase):
    password: str


class UserUpdate(BaseModel):
    username: Optional[str] = None
    email: Optional[EmailStr] = None
    full_name: Optional[str] = None
    password: Optional[str] = None
    role: Optional[str] = None
    is_active: Optional[bool] = None

    @field_validator("username")
    @classmethod
    def validate_optional_username(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return normalize_username(v)

    @field_validator("email", mode="before")
    @classmethod
    def empty_optional_email_to_none(cls, v):
        if isinstance(v, str) and not v.strip():
            return None
        return v


class UserResponse(UserBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime


class PasswordChangeRequest(BaseModel):
    old_password: str
    new_password: str


class DeveloperAccessRequest(BaseModel):
    password: str
