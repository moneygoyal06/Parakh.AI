from unittest.mock import patch
from fastapi.testclient import TestClient
from app.main import app
from app.core.database import SessionLocal
from app.core.auth import (
    create_access_token,
    decode_access_token,
    determine_user_role,
    get_current_user,
)
from app.models.user import User

client = TestClient(app)


def test_token_creation_and_decoding():
    payload = {"sub": "123", "email": "user@example.com", "role": "USER"}
    token = create_access_token(payload)
    assert token is not None
    decoded = decode_access_token(token)
    assert decoded["sub"] == "123"
    assert decoded["email"] == "user@example.com"
    assert decoded["role"] == "USER"


def test_determine_user_role():
    # Normal user defaults to USER
    role_user = determine_user_role("regular.citizen@example.com")
    assert role_user == "USER"

    # Configured inspector email assigns INSPECTOR
    role_inspector = determine_user_role("r.sharma@legalmetrology.gov.in")
    assert role_inspector == "INSPECTOR"


@patch("app.api.routes.auth.verify_google_id_token")
def test_google_login_flow_for_user_and_inspector(mock_verify):
    app.dependency_overrides.pop(get_current_user, None)

    # 1. Test Normal User Login
    mock_verify.return_value = {
        "google_id": "google-user-98765",
        "email": "priya.sharma@gmail.com",
        "name": "Priya Sharma",
        "profile_image": "https://lh3.googleusercontent.com/a/user123",
    }

    res_user = client.post("/auth/google", json={"credential": "mocked-valid-google-id-token"})
    assert res_user.status_code == 200
    data_user = res_user.json()
    assert data_user["role"] == "USER"
    assert data_user["user"]["email"] == "priya.sharma@gmail.com"
    assert data_user["user"]["name"] == "Priya Sharma"
    assert "access_token" in data_user

    # Verify user exists in PostgreSQL
    with SessionLocal() as db:
        db_user = db.query(User).filter(User.email == "priya.sharma@gmail.com").first()
        assert db_user is not None
        assert db_user.role == "USER"
        assert db_user.google_id == "google-user-98765"

    # 2. Test Inspector Login
    mock_verify.return_value = {
        "google_id": "google-inspector-54321",
        "email": "r.sharma@legalmetrology.gov.in",
        "name": "Insp. Rajesh Sharma",
        "profile_image": "https://lh3.googleusercontent.com/a/inspector123",
    }

    res_insp = client.post("/auth/google", json={"credential": "mocked-valid-google-id-token-2"})
    assert res_insp.status_code == 200
    data_insp = res_insp.json()
    assert data_insp["role"] == "INSPECTOR"
    assert data_insp["user"]["email"] == "r.sharma@legalmetrology.gov.in"

    # Verify inspector in PostgreSQL
    with SessionLocal() as db:
        db_insp = db.query(User).filter(User.email == "r.sharma@legalmetrology.gov.in").first()
        assert db_insp is not None
        assert db_insp.role == "INSPECTOR"


def test_auth_me_and_logout():
    app.dependency_overrides.pop(get_current_user, None)
    client.cookies.clear()

    # 1. Unauthenticated request to /auth/me should fail with 401
    res_unauth = client.get("/auth/me")
    assert res_unauth.status_code == 401


    # 2. Authenticated request with Bearer token
    with SessionLocal() as db:
        user = db.query(User).filter(User.email == "priya.sharma@gmail.com").first()
        if not user:
            user = User(
                google_id="google-user-98765",
                email="priya.sharma@gmail.com",
                name="Priya Sharma",
                role="USER",
            )
            db.add(user)
            db.commit()
            db.refresh(user)
        user_id = user.id

    token = create_access_token({"sub": str(user_id), "email": "priya.sharma@gmail.com", "role": "USER"})
    res_auth = client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert res_auth.status_code == 200
    me_data = res_auth.json()
    assert me_data["email"] == "priya.sharma@gmail.com"
    assert me_data["role"] == "USER"

    # 3. Test logout endpoint
    res_logout = client.post("/auth/logout", headers={"Authorization": f"Bearer {token}"})
    assert res_logout.status_code == 200
    assert res_logout.json()["success"] is True


@patch("app.api.routes.auth.verify_google_id_token")
def test_role_selection_in_google_login(mock_verify):
    app.dependency_overrides.pop(get_current_user, None)

    # When user explicitly selects USER role
    mock_verify.return_value = {
        "google_id": "google-select-user-1",
        "email": "drajsh121@gmail.com",
        "name": "Rajesh D",
        "profile_image": "https://lh3.googleusercontent.com/a/rajesh",
    }

    res_user = client.post(
        "/auth/google",
        json={"credential": "mocked-valid-token-3", "requested_role": "USER"},
    )
    assert res_user.status_code == 200
    assert res_user.json()["role"] == "USER"

    # When user explicitly selects INSPECTOR role
    res_insp = client.post(
        "/auth/google",
        json={"credential": "mocked-valid-token-3", "requested_role": "INSPECTOR"},
    )
    assert res_insp.status_code == 200
    assert res_insp.json()["role"] == "INSPECTOR"


def test_google_login_url_generation():
    res = client.get("/auth/google/login?requested_role=INSPECTOR&frontend_origin=http://localhost:8443")
    assert res.status_code == 200
    data = res.json()
    assert "auth_url" in data
    assert "client_id=" in data["auth_url"]
    assert "state=" in data["auth_url"]

