"""
DriveGuard AI — Role-Based Access Control Dependencies

Security isolation:
- Tenant identities (driver/admin) live in `users` and use JWT kind="user".
- Platform operators live in `super_admins` and use JWT kind="superadmin".
- Cross-kind tokens are always rejected (superadmin token ≠ fleet admin).
"""
from fastapi import Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.app.core.security import oauth2_scheme, decode_access_token
from backend.app.database.connection import get_db
from backend.app.models.user import User
from backend.app.models.superadmin import SuperAdmin


def _reject_superadmin_token(payload: dict) -> None:
    if payload.get("kind") == "superadmin" or payload.get("role") == "superadmin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Platform superadmin tokens cannot access tenant APIs. Use /api/superadmin/*.",
        )


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Extract and validate the current tenant user from the JWT access token."""
    payload = decode_access_token(token)
    _reject_superadmin_token(payload)

    user_id: str = payload.get("sub")
    if user_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token missing subject claim",
        )
    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account deactivated",
        )
    return user


def require_driver(user: User = Depends(get_current_user)) -> User:
    """Require the current user to have the 'driver' role."""
    if user.role != "driver":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Driver access required",
        )
    return user


def require_admin(user: User = Depends(get_current_user)) -> User:
    """Require the current user to have the tenant 'admin' (Fleet Manager) role."""
    if user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator access required",
        )
    return user


def get_current_superadmin(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> SuperAdmin:
    """Validate a platform superadmin JWT and load SuperAdmin row (never User)."""
    payload = decode_access_token(token)

    if payload.get("kind") != "superadmin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Platform superadmin access required",
        )

    admin_id: str = payload.get("sub")
    if not admin_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token missing subject claim",
        )

    admin = db.query(SuperAdmin).filter(SuperAdmin.id == admin_id).first()
    if admin is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Superadmin not found",
        )
    if not admin.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Superadmin account deactivated",
        )
    return admin


def require_superadmin(admin: SuperAdmin = Depends(get_current_superadmin)) -> SuperAdmin:
    """Explicit dependency alias for platform control-plane routes."""
    return admin
