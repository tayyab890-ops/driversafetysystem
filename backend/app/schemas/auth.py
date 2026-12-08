"""
DriveGuard AI — Auth Schemas (Request & Response)
"""
from pydantic import BaseModel, EmailStr, Field
from typing import Optional


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    role: str = Field(default="driver")
    vehicle_id: Optional[str] = None
    device_id: Optional[str] = "default"
    platform: Optional[str] = "mobile"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str
    role: Optional[str] = None  # Optional: validated when provided (web); omitted for unified mobile login
    device_id: Optional[str] = "default"
    platform: Optional[str] = "mobile"


class OAuthLoginRequest(BaseModel):
    id_token: str = Field(..., min_length=5)
    device_id: Optional[str] = "default"
    platform: Optional[str] = "mobile"
    email: Optional[EmailStr] = None
    name: Optional[str] = None


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    email: EmailStr
    code: str = Field(..., min_length=4, max_length=32)
    new_password: str = Field(..., min_length=8, max_length=128)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=8, max_length=128)


class ConsentSubmitRequest(BaseModel):
    policyVersion: str
    consentType: str
    acceptedAt: Optional[str] = None
    accepted: bool = True


class DeleteAccountRequest(BaseModel):
    verification: Optional[str] = None


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: "UserResponse"


class RefreshRequest(BaseModel):
    refresh_token: Optional[str] = None
    device_id: Optional[str] = None
    platform: Optional[str] = None


class UserResponse(BaseModel):
    id: str
    name: str
    email: str
    role: str
    vehicle_id: Optional[str] = None
    phone: Optional[str] = None
    avatar: Optional[str] = None
    is_active: bool

    model_config = {"from_attributes": True}


TokenResponse.model_rebuild()
