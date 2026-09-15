"""Full System Audit Test: Multi-product package verification across Members 1, 2, 3, 4."""
from pathlib import Path
from fastapi.testclient import TestClient
from app.main import app
from app.core.database import SessionLocal
from app.models.inspection import Inspection
from app.models.finding import Finding
from app.models.evidence import Evidence

client = TestClient(app)
HALDIRAM_IMAGE = Path(__file__).parent / "sample_images" / "haldiram_takatak.jpg"


def test_full_system_audit_with_haldiram_takatak():
    assert HALDIRAM_IMAGE.exists(), f"Sample image {HALDIRAM_IMAGE} must exist"

    # 1. Create Inspection
    create_res = client.post(
        "/inspection",
        json={
            "inspection_type": "MARKET_SURVEILLANCE",
            "category": "Packaged Food",
            "location": "Retail Outlet Sector 18",
            "inspector_id": 104,
        },
    )
    assert create_res.status_code == 201
    insp_id = create_res.json()["inspection_id"]

    # 2. Upload Haldiram's package image
    with open(HALDIRAM_IMAGE, "rb") as f:
        img_bytes = f.read()

    upload_res = client.post(
        f"/inspection/{insp_id}/images",
        files={"image": ("haldiram_takatak.jpg", img_bytes, "image/jpeg")},
        data={"image_type": "FRONT"},
    )
    assert upload_res.status_code == 201

    # 3. Run Analysis Pipeline (Member 1 AI/OCR + Member 2 Rules + Member 4 Evidence/Risk)
    analyze_res = client.post(f"/inspection/{insp_id}/analyze")
    assert analyze_res.status_code == 200
    detail = analyze_res.json()

    assert detail["inspection_id"] == insp_id
    assert detail["status"] == "NEEDS_REVIEW"
    assert detail["risk"] is not None
    assert detail["risk"]["score"] >= 0
    assert detail["risk"]["level"] in {"LOW", "MEDIUM", "HIGH", "CRITICAL"}
    assert len(detail["findings"]) > 0

    # 4. Verify Inspector Decision Sign-off
    findings = detail["findings"]
    first_finding = findings[0]
    verify_res = client.post(
        f"/finding/{first_finding['finding_id']}/verify",
        json={
            "decision": "VERIFIED",
            "note": "Verified by senior inspector.",
            "inspector_id": 104,
        },
    )
    assert verify_res.status_code == 200

    # 5. Generate and check ReportLab PDF
    report_res = client.get(f"/inspection/{insp_id}/report")
    assert report_res.status_code == 200
    report_data = report_res.json()
    assert report_data["report_pdf_file"] is not None
    assert Path(report_data["report_pdf_file"]).exists()

    # 6. Database Relationship Audit
    with SessionLocal() as db:
        db_insp = db.query(Inspection).filter(Inspection.inspection_id == insp_id).first()
        assert db_insp is not None
        assert db_insp.risk_score is not None
        assert db_insp.risk_level is not None

        # Verify evidence records exist and have valid crop files
        evidences = db.query(Evidence).join(Finding).filter(Finding.inspection_id == db_insp.id).all()
        for ev in evidences:
            if ev.crop_path:
                assert Path(ev.crop_path).exists()
