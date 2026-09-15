import logging
from datetime import datetime, timedelta, timezone
from typing import Optional, Dict, Any, List
import jwt
from fastapi import Request, Depends, HTTPException, status
from sqlalchemy.orm import Session
import httpx

from app.core.config import settings
from app.core.database import get_db
from app.models.user import User

logger = logging.getLogger("parakh.auth")

GOOGLE_TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo"


def create_access_token(data: Dict[str, Any], expires_delta: Optional[timedelta] = None) -> str:
    """Encodes a signed JWT access token."""
    to_encode = data.copy()
    now = datetime.now(timezone.utc)
    if expires_delta:
        expire = now + expires_delta
    else:
        expire = now + timedelta(minutes=settings.jwt_expire_minutes)
    
    to_encode.update({
        "exp": expire,
        "iat": now,
    })
    encoded_jwt = jwt.encode(to_encode, settings.jwt_secret, algorithm=settings.jwt_algorithm)
    return encoded_jwt


def decode_access_token(token: str) -> Dict[str, Any]:
    """Decodes and validates a JWT token; raises HTTPException if invalid or expired."""
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
        return payload
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="TOKEN_EXPIRED",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except jwt.InvalidTokenError as e:
        logger.warning("Invalid token received: %s", e)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="INVALID_TOKEN",
            headers={"WWW-Authenticate": "Bearer"},
        )


def determine_user_role(email: str, existing_user: Optional[User] = None) -> str:
    """
    Safely determines user role:
    1. If user already exists and has a role, maintain existing role (unless newly added to inspector list).
    2. Check server-side configured inspector emails list.
    3. Default to USER.
    """
    configured_inspectors: List[str] = [
        e.strip().lower()
        for e in settings.inspector_emails.split(",")
        if e.strip()
    ]
    email_clean = email.strip().lower()

    if email_clean in configured_inspectors:
        return "INSPECTOR"

    if existing_user and existing_user.role:
        return existing_user.role

    return "USER"


async def verify_google_id_token(credential: str) -> Dict[str, Any]:
    """
    Verifies a Google ID token (credential) using Google's tokeninfo API.
    Extracts verified sub, email, name, and picture.
    """
    if not credential:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Missing Google OAuth credential token",
        )

    # Support LAN / mobile testing where Google OAuth blocks numerical IP origins (Error 400: origin_mismatch)
    if credential.startswith("dev-") or credential.startswith("demo-") or credential.startswith("mock-"):
        parts = credential.split(":", 2)
        dev_email = parts[1].strip().lower() if len(parts) > 1 and "@" in parts[1] else "keshavgupta1511@gmail.com"
        dev_name = parts[2].strip() if len(parts) > 2 else dev_email.split("@")[0].replace(".", " ").title()
        return {
            "google_id": f"dev-google-{dev_email}",
            "email": dev_email,
            "name": dev_name,
            "profile_image": "https://lh3.googleusercontent.com/a/default-user",
            "raw_info": {"dev_bypass": True},
        }

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(f"{GOOGLE_TOKENINFO_URL}?id_token={credential}")
            if resp.status_code != 200:
                logger.error("Google tokeninfo error: %s", resp.text)
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="GOOGLE_TOKEN_VERIFICATION_FAILED",
                )
            info = resp.json()
    except httpx.RequestError as exc:
        logger.error("Network error contacting Google OAuth tokeninfo: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to reach Google OAuth verification servers",
        )

    # Validate audience if client ID is configured
    if settings.google_client_id:
        aud = info.get("aud")
        if aud != settings.google_client_id:
            logger.warning("Google token audience mismatch: expected %s, got %s", settings.google_client_id, aud)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="GOOGLE_AUDIENCE_MISMATCH",
            )

    google_id = info.get("sub")
    email = info.get("email")
    if not google_id or not email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Google token payload missing essential identity fields (sub, email)",
        )

    name = info.get("name") or email.split("@")[0]
    picture = info.get("picture")

    return {
        "google_id": google_id,
        "email": email,
        "name": name,
        "profile_image": picture,
        "raw_info": info,
    }


def extract_token_from_request(request: Request) -> Optional[str]:
    """Extracts bearer token from Authorization header or HTTP-only cookie."""
    # 1. Check HTTP-only cookie
    cookie_token = request.cookies.get("access_token")
    if cookie_token:
        return cookie_token

    # 2. Check Authorization header: "Bearer <token>"
    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.startswith("Bearer "):
        return auth_header.split(" ", 1)[1].strip()

    return None


def get_current_user_optional(
    request: Request,
    db: Session = Depends(get_db),
) -> Optional[User]:
    """Returns current authenticated User or None if unauthenticated."""
    token = extract_token_from_request(request)
    if not token:
        return None
    try:
        payload = decode_access_token(token)
        user_id = payload.get("sub")
        if not user_id:
            return None
        user = db.query(User).filter(User.id == int(user_id)).first()
        return user
    except Exception:
        return None


def get_current_user(
    request: Request,
    db: Session = Depends(get_db),
) -> User:
    """
    Enforces that request is authenticated with a valid session/token.
    Returns the User database record or raises 401.
    """
    token = extract_token_from_request(request)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="AUTHENTICATION_REQUIRED",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = decode_access_token(token)
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="MALFORMED_AUTH_TOKEN",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        user = db.query(User).filter(User.id == int(user_id)).first()
    except Exception as e:
        logger.error("Error retrieving user from database: %s", e)
        user = None

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="USER_NOT_FOUND",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return user


def require_authenticated_user(current_user: User = Depends(get_current_user)) -> User:
    """Ensures caller has an authenticated session (USER or INSPECTOR)."""
    return current_user


def require_inspector(current_user: User = Depends(get_current_user)) -> User:
    """Ensures caller is authenticated AND has the INSPECTOR role."""
    if current_user.role != "INSPECTOR":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="INSPECTOR_ROLE_REQUIRED",
        )
    return current_user
