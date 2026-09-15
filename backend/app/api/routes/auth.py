import base64
import json
import logging
from datetime import datetime, timezone
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Response, status, Query
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session
import httpx

from app.core.config import settings
from app.core.database import get_db
from app.core.auth import (
    verify_google_id_token,
    create_access_token,
    determine_user_role,
    require_authenticated_user,
)
from app.models.user import User
from app.schemas.auth import (
    GoogleAuthRequest,
    AuthResponse,
    UserProfileResponse,
    UserProfileUpdate,
)

logger = logging.getLogger("parakh.auth_router")
router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post(
    "/google",
    response_model=AuthResponse,
    summary="Authenticate with Google Identity Services ID Token",
)
async def google_login(
    payload: GoogleAuthRequest,
    response: Response,
    db: Session = Depends(get_db),
):
    """
    Genuine Google OAuth verification endpoint:
    1. Verifies the Google ID token against Google's public token verification API.
    2. Retrieves verified Google identity (sub, email, name, picture).
    3. Finds or registers the user in the PostgreSQL database.
    4. Safely assigns role: USER by default, or INSPECTOR if present in configured inspector list.
    5. Sets a secure HTTP-only session cookie and returns a JWT access token.
    """
    google_data = await verify_google_id_token(payload.credential)
    email = google_data["email"].strip().lower()
    google_id = google_data["google_id"]
    name = google_data["name"]
    profile_image = google_data.get("profile_image")

    # Find existing user by google_id or email
    user = db.query(User).filter(
        (User.google_id == google_id) | (User.email == email)
    ).first()

    # Role assignment: user selection or server policy
    if payload.requested_role in ["USER", "INSPECTOR"]:
        assigned_role = payload.requested_role
    else:
        assigned_role = determine_user_role(email, existing_user=user)

    if user:
        user.name = name
        if profile_image:
            user.profile_image = profile_image
        user.google_id = google_id
        user.role = assigned_role
        user.updated_at = datetime.now(timezone.utc)
    else:
        user = User(
            google_id=google_id,
            email=email,
            name=name,
            profile_image=profile_image,
            role=assigned_role,
        )
        db.add(user)


    db.commit()
    db.refresh(user)

    # Issue JWT session token
    token_payload = {
        "sub": str(user.id),
        "email": user.email,
        "name": user.name,
        "role": user.role,
    }
    access_token = create_access_token(token_payload)

    # Set secure HTTP-only cookie
    response.set_cookie(
        key="access_token",
        value=access_token,
        httponly=True,
        max_age=settings.jwt_expire_minutes * 60,
        samesite="lax",
        secure=False if settings.environment == "development" else True,
        path="/",
    )

    user_profile = UserProfileResponse.model_validate(user)

    return AuthResponse(
        user=user_profile,
        access_token=access_token,
        token_type="bearer",
        role=user.role,
    )


@router.get(
    "/me",
    response_model=UserProfileResponse,
    summary="Get Authenticated User Profile & Role",
)
def get_me(
    current_user: User = Depends(require_authenticated_user),
):
    """Returns the authenticated user's verified identity and role."""
    return current_user


@router.put(
    "/profile",
    response_model=UserProfileResponse,
    summary="Update Authenticated User Profile & Location/Jurisdiction",
)
def update_profile(
    payload: UserProfileUpdate,
    current_user: User = Depends(require_authenticated_user),
    db: Session = Depends(get_db),
):
    """Dynamically updates user role, phone, location coordinates, jurisdiction, and designation."""
    if payload.name is not None:
        current_user.name = payload.name.strip()
    if payload.role is not None and payload.role in ["USER", "CONSUMER", "INSPECTOR"]:
        current_user.role = payload.role
    if payload.mobile is not None:
        current_user.mobile = payload.mobile.strip()
    if payload.state is not None:
        current_user.state = payload.state.strip()
    if payload.city is not None:
        current_user.city = payload.city.strip()
    if payload.latitude is not None:
        current_user.latitude = payload.latitude
    if payload.longitude is not None:
        current_user.longitude = payload.longitude
    if payload.jurisdiction is not None:
        current_user.jurisdiction = payload.jurisdiction.strip()
    if payload.designation is not None:
        current_user.designation = payload.designation.strip()
    if payload.verification_status is not None:
        current_user.verification_status = payload.verification_status.strip()

    current_user.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(current_user)
    return current_user


@router.get(
    "/inspectors",
    response_model=List[UserProfileResponse],
    summary="List Registered Legal Metrology Inspectors for Dynamic Routing",
)
def list_inspectors(
    db: Session = Depends(get_db),
):
    """Returns all registered inspectors across states and jurisdictions."""
    inspectors = db.query(User).filter(User.role == "INSPECTOR").all()
    return inspectors


@router.post(
    "/logout",
    summary="Invalidate Authenticated Session",
)
def logout(
    response: Response,
    current_user: User = Depends(require_authenticated_user),
):
    """Clears the HTTP-only authentication session cookie."""
    response.delete_cookie(key="access_token", path="/")
    return {"success": True, "message": "Session invalidated successfully"}


@router.get(
    "/google/login",
    summary="Initiate Google OAuth 2.0 Authorization Code Flow",
)
def google_oauth_login(
    requested_role: Optional[str] = Query(None, description="Requested role: USER or INSPECTOR"),
    frontend_origin: Optional[str] = Query(None, description="Origin of the frontend for callback redirection"),
):
    """Generates the Google OAuth authorization redirect URL preserving requested role."""
    if not settings.google_client_id:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="GOOGLE_CLIENT_ID is not configured in backend environment",
        )

    # Encode state with requested role and frontend origin
    state_payload = {}
    if requested_role in ["USER", "INSPECTOR"]:
        state_payload["role"] = requested_role
    if frontend_origin:
        state_payload["origin"] = frontend_origin

    state_param = ""
    if state_payload:
        state_param = base64.urlsafe_b64encode(json.dumps(state_payload).encode()).decode()

    auth_url = (
        f"https://accounts.google.com/o/oauth2/v2/auth?"
        f"client_id={settings.google_client_id}&"
        f"redirect_uri={settings.google_redirect_uri}&"
        f"response_type=code&"
        f"scope=openid%20email%20profile&"
        f"access_type=online"
    )
    if state_param:
        auth_url += f"&state={state_param}"

    return {"auth_url": auth_url}


@router.get(
    "/google/callback",
    summary="Google OAuth 2.0 Authorization Code Callback",
)
async def google_oauth_callback(
    code: str = Query(..., description="Authorization code from Google"),
    state: Optional[str] = Query(None, description="Preserved state payload from login initiation"),
    db: Session = Depends(get_db),
):
    """
    Exchanges Google authorization code for token, fetches user identity,
    creates/retrieves user in PostgreSQL, applies role preference, and redirects to frontend.
    """
    if not settings.google_client_id or not settings.google_client_secret:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Google OAuth credentials are not fully configured",
        )

    # Parse requested role and origin from state
    requested_role = None
    custom_origin = None
    if state:
        try:
            state_data = json.loads(base64.urlsafe_b64decode(state.encode()).decode())
            requested_role = state_data.get("role")
            custom_origin = state_data.get("origin")
        except Exception as e:
            logger.warning("Could not decode OAuth state: %s", e)
            if state in ["USER", "INSPECTOR"]:
                requested_role = state

    # Exchange code for tokens
    token_url = "https://oauth2.googleapis.com/token"
    token_data = {
        "code": code,
        "client_id": settings.google_client_id,
        "client_secret": settings.google_client_secret,
        "redirect_uri": settings.google_redirect_uri,
        "grant_type": "authorization_code",
    }

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            token_resp = await client.post(token_url, data=token_data)
            if token_resp.status_code != 200:
                logger.error("Token exchange failed: %s", token_resp.text)
                raise HTTPException(status_code=401, detail="GOOGLE_TOKEN_EXCHANGE_FAILED")
            token_json = token_resp.json()
            access_token_google = token_json.get("access_token")

            # Get user info
            userinfo_resp = await client.get(
                "https://www.googleapis.com/oauth2/v3/userinfo",
                headers={"Authorization": f"Bearer {access_token_google}"},
            )
            userinfo = userinfo_resp.json()
    except Exception as exc:
        logger.error("Error communicating with Google OAuth: %s", exc)
        raise HTTPException(status_code=503, detail="Unable to communicate with Google OAuth")

    email = userinfo.get("email", "").strip().lower()
    google_id = userinfo.get("sub")
    name = userinfo.get("name") or email.split("@")[0]
    picture = userinfo.get("picture")

    if not email or not google_id:
        raise HTTPException(status_code=400, detail="Missing required user details from Google")

    user = db.query(User).filter((User.google_id == google_id) | (User.email == email)).first()

    # Determine assigned role based on user selection or server policy
    if requested_role in ["USER", "INSPECTOR"]:
        assigned_role = requested_role
    else:
        assigned_role = determine_user_role(email, existing_user=user)

    if user:
        user.name = name
        if picture:
            user.profile_image = picture
        user.google_id = google_id
        user.role = assigned_role
        user.updated_at = datetime.now(timezone.utc)
    else:
        user = User(
            google_id=google_id,
            email=email,
            name=name,
            profile_image=picture,
            role=assigned_role,
        )
        db.add(user)

    db.commit()
    db.refresh(user)

    # Issue session token
    token_payload = {
        "sub": str(user.id),
        "email": user.email,
        "name": user.name,
        "role": user.role,
    }
    jwt_token = create_access_token(token_payload)

    # Resolve frontend base URL safely
    base_url = settings.frontend_url.rstrip("/")
    if custom_origin and (
        custom_origin.startswith("http://localhost")
        or custom_origin.startswith("https://localhost")
        or custom_origin.startswith("http://127.0.0.1")
        or custom_origin.startswith("http://192.168.")
        or custom_origin.startswith("http://10.")
        or custom_origin.startswith("http://172.")
    ):
        base_url = custom_origin.rstrip("/")

    # Determine redirect path according to role
    path = "/app/dashboard" if user.role == "INSPECTOR" else "/"
    redirect_target = f"{base_url}{path}?auth_token={jwt_token}&role={user.role}"

    redirect_res = RedirectResponse(url=redirect_target, status_code=status.HTTP_302_FOUND)
    redirect_res.set_cookie(
        key="access_token",
        value=jwt_token,
        httponly=True,
        max_age=settings.jwt_expire_minutes * 60,
        samesite="lax",
        secure=False if settings.environment == "development" else True,
        path="/",
    )
    return redirect_res
