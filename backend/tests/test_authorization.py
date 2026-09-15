from fastapi.testclient import TestClient
from app.main import app
from app.core.database import SessionLocal
from app.core.auth import create_access_token, get_current_user
from app.models.user import User

client = TestClient(app)


def test_unauthenticated_access_rejected():
    app.dependency_overrides.pop(get_current_user, None)
    client.cookies.clear()

    # Calling inspector endpoints without token must return 401 Unauthorized
    res = client.get("/inspections")
    assert res.status_code == 401
    assert "AUTHENTICATION_REQUIRED" in res.json()["detail"]


    res_stats = client.get("/dashboard/stats")
    assert res_stats.status_code == 401

    res_create = client.post("/inspection", json={"category": "Packaged Food"})
    assert res_create.status_code == 401


def test_normal_user_forbidden_from_inspector_endpoints():
    app.dependency_overrides.pop(get_current_user, None)
    client.cookies.clear()

    with SessionLocal() as db:

        user = db.query(User).filter(User.email == "normal.citizen@example.com").first()
        if not user:
            user = User(
                google_id="google-citizen-111",
                email="normal.citizen@example.com",
                name="Normal Citizen",
                role="USER",
            )
            db.add(user)
            db.commit()
            db.refresh(user)
        user_id = user.id

    user_token = create_access_token({"sub": str(user_id), "email": "normal.citizen@example.com", "role": "USER"})
    headers = {"Authorization": f"Bearer {user_token}"}

    # 1. Normal user calling /inspections -> 403 Forbidden
    res_list = client.get("/inspections", headers=headers)
    assert res_list.status_code == 403
    assert res_list.json()["detail"] == "INSPECTOR_ROLE_REQUIRED"

    # 2. Normal user calling /dashboard/stats -> 403 Forbidden
    res_stats = client.get("/dashboard/stats", headers=headers)
    assert res_stats.status_code == 403
    assert res_stats.json()["detail"] == "INSPECTOR_ROLE_REQUIRED"

    # 3. Normal user calling /inspection (create) -> 403 Forbidden
    res_create = client.post("/inspection", json={"category": "Packaged Food"}, headers=headers)
    assert res_create.status_code == 403
    assert res_create.json()["detail"] == "INSPECTOR_ROLE_REQUIRED"


def test_inspector_allowed_on_inspector_endpoints():
    app.dependency_overrides.pop(get_current_user, None)

    with SessionLocal() as db:
        inspector = db.query(User).filter(User.email == "active.inspector@parakh.gov.in").first()
        if not inspector:
            inspector = User(
                google_id="google-insp-222",
                email="active.inspector@parakh.gov.in",
                name="Active Inspector",
                role="INSPECTOR",
            )
            db.add(inspector)
            db.commit()
            db.refresh(inspector)
        insp_id = inspector.id

    insp_token = create_access_token({"sub": str(insp_id), "email": "active.inspector@parakh.gov.in", "role": "INSPECTOR"})
    headers = {"Authorization": f"Bearer {insp_token}"}

    # Inspector calling /dashboard/stats -> 200 OK
    res_stats = client.get("/dashboard/stats", headers=headers)
    assert res_stats.status_code == 200

    # Inspector calling /inspections -> 200 OK
    res_list = client.get("/inspections?limit=5", headers=headers)
    assert res_list.status_code == 200
    assert isinstance(res_list.json(), list)
