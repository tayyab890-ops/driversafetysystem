"""
DriveGuard AI — Auth Schemas (Request & Response)
"""
from pydantic import BaseModel, EmailStr, Field
from typing import Optional


class RegisterRequest(BaseModel):
    """Fleet Manager (Admin) organization sign-up request."""
    name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    organization_name: Optional[str] = Field(default=None, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=32)
    role: str = Field(default="admin")
    vehicle_id: Optional[str] = None
    device_id: Optional[str] = "default"
    platform: Optional[str] = "mobile"


class RegisterPersonalRequest(BaseModel):
    """Personal Driver solo account sign-up request."""
    name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    phone: Optional[str] = Field(default=None, max_length=32)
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
    organization_id: Optional[str] = None
    organization_name: Optional[str] = None
    org_type: Optional[str] = None  # 'personal' | 'fleet'
    is_org_owner: bool = False
    plan_tier: Optional[str] = None  # org plan: 'free' | 'pro'
    max_drivers: Optional[int] = None
    vehicle_id: Optional[str] = None
    phone: Optional[str] = None
    avatar: Optional[str] = None
    is_active: bool
    must_change_password: bool = False
    email_verified: bool = True
    pending_email: Optional[str] = None

    model_config = {"from_attributes": True}


class RegisterPendingResponse(BaseModel):
    requiresEmailVerification: bool = True
    email: str
    emailSent: bool
    emailMode: str
    emailStatus: str
    message: str = "Enter the 6-digit code sent to your email."


class VerifyEmailRequest(BaseModel):
    email: EmailStr
    code: str = Field(..., min_length=4, max_length=32)
    device_id: Optional[str] = "default"
    platform: Optional[str] = "mobile"


class ResendOtpRequest(BaseModel):
    email: EmailStr
    purpose: str = Field(default="signup_verify")  # signup_verify | password_reset | email_change


class RequestEmailChangeRequest(BaseModel):
    new_email: EmailStr


class ConfirmEmailChangeRequest(BaseModel):
    code: str = Field(..., min_length=4, max_length=32)


class ForgotPasswordResponse(BaseModel):
    message: str
    emailSent: bool = False
    emailMode: str = "unknown"
    emailStatus: str = ""


TokenResponse.model_rebuild()
