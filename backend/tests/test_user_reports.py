from fastapi.testclient import TestClient
from app.main import app
from app.core.database import SessionLocal
from app.core.auth import create_access_token, get_current_user
from app.models.user import User
from app.models.report import Report

client = TestClient(app)


def test_user_report_lifecycle():
    app.dependency_overrides.pop(get_current_user, None)

    # Setup User & Inspector in DB
    with SessionLocal() as db:
        user = db.query(User).filter(User.email == "complaint.filer@example.com").first()
        if not user:
            user = User(
                google_id="google-user-complaint-1",
                email="complaint.filer@example.com",
                name="Aakash Verma",
                role="USER",
            )
            db.add(user)
            db.commit()
            db.refresh(user)
        user_id = user.id

        inspector = db.query(User).filter(User.email == "insp.review@parakh.gov.in").first()
        if not inspector:
            inspector = User(
                google_id="google-insp-review-1",
                email="insp.review@parakh.gov.in",
                name="Insp. Sunita Rao",
                role="INSPECTOR",
            )
            db.add(inspector)
            db.commit()
            db.refresh(inspector)
        insp_id = inspector.id

    user_token = create_access_token({"sub": str(user_id), "email": "complaint.filer@example.com", "role": "USER"})
    user_headers = {"Authorization": f"Bearer {user_token}"}

    insp_token = create_access_token({"sub": str(insp_id), "email": "insp.review@parakh.gov.in", "role": "INSPECTOR"})
    insp_headers = {"Authorization": f"Bearer {insp_token}"}

    # 1. User submits a real report
    report_payload = {
        "reason": "Misleading MRP / Overcharging",
        "description": "Retail shop charged ₹65 for a packaged snack printed with MRP ₹50.",
        "product_name": "Haldiram Takatak 100g",
        "location": "Sector 14 Supermart, Delhi",
    }
    res_submit = client.post("/reports", json=report_payload, headers=user_headers)
    assert res_submit.status_code == 201
    created_rep = res_submit.json()
    assert created_rep["status"] == "SUBMITTED"
    assert created_rep["report_id"].startswith("REP-")
    assert created_rep["user_id"] == user_id
    assert created_rep["user_name"] == "Aakash Verma"
    assert created_rep["product_name"] == "Haldiram Takatak 100g"

    rep_id = created_rep["report_id"]

    # 2. Verify report in PostgreSQL
    with SessionLocal() as db:
        db_rep = db.query(Report).filter(Report.report_id == rep_id).first()
        assert db_rep is not None
        assert db_rep.status == "SUBMITTED"
        assert db_rep.user_id == user_id
        assert db_rep.reason == "Misleading MRP / Overcharging"

    # 3. User lists their submitted reports
    res_my = client.get("/reports/my", headers=user_headers)
    assert res_my.status_code == 200
    my_reports = res_my.json()
    assert len(my_reports) > 0
    assert any(r["report_id"] == rep_id for r in my_reports)

    # 4. User cannot access inspector-only /reports/all
    res_all_user = client.get("/reports/all", headers=user_headers)
    assert res_all_user.status_code == 403

    # 5. Inspector can view all reports
    res_all_insp = client.get("/reports/all", headers=insp_headers)
    assert res_all_insp.status_code == 200
    all_reports = res_all_insp.json()
    assert any(r["report_id"] == rep_id for r in all_reports)
