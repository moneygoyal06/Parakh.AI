from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict


class GoogleAuthRequest(BaseModel):
    credential: str  # Google ID token
    requested_role: Optional[str] = None  # "USER" or "INSPECTOR"



class UserProfileResponse(BaseModel):
    id: int
    google_id: str
    email: str
    name: str
    profile_image: Optional[str] = None
    role: str  # "USER" | "CONSUMER" | "INSPECTOR"
    mobile: Optional[str] = None
    state: Optional[str] = None
    city: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    jurisdiction: Optional[str] = None
    designation: Optional[str] = None
    verification_status: Optional[str] = "PENDING"
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class UserProfileUpdate(BaseModel):
    name: Optional[str] = None
    role: Optional[str] = None
    mobile: Optional[str] = None
    state: Optional[str] = None
    city: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    jurisdiction: Optional[str] = None
    designation: Optional[str] = None
    verification_status: Optional[str] = None


class AuthResponse(BaseModel):
    user: UserProfileResponse
    access_token: str
    token_type: str = "bearer"
    role: str

