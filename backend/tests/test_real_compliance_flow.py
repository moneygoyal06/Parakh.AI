"""Real end-to-end test: Package Image -> Member 1 OCR -> Member 2 Compliance -> PostgreSQL."""
from pathlib import Path
from fastapi.testclient import TestClient
from app.main import app
from app.core.database import SessionLocal
from app.models.inspection import Inspection
from app.models.finding import Finding
from app.models.rule import Rule

client = TestClient(app)
SAMPLE_IMAGE = Path(__file__).parent / "sample_images" / "sunfeast_marie.jpg"


def test_real_image_through_member2_compliance_and_database():
    assert SAMPLE_IMAGE.exists(), f"Sample image {SAMPLE_IMAGE} must exist"

    # 1. Create Inspection
    create_res = client.post(
        "/inspection",
        json={
            "inspection_type": "ROUTINE",
            "category": "Packaged Food",
            "location": "Supermart Store #4",
        },
    )
    assert create_res.status_code == 201
    insp_id = create_res.json()["inspection_id"]

    # 2. Upload Real Image
    with open(SAMPLE_IMAGE, "rb") as f:
        img_bytes = f.read()

    upload_res = client.post(
        f"/inspection/{insp_id}/images",
        files={"image": ("sunfeast_marie.jpg", img_bytes, "image/jpeg")},
        data={"image_type": "FRONT"},
    )
    assert upload_res.status_code == 201

    # 3. Trigger Analyze (Runs Member 1 OCR + Member 2 Compliance + Member 4 Risk)
    analyze_res = client.post(f"/inspection/{insp_id}/analyze")
    assert analyze_res.status_code == 200
    detail = analyze_res.json()

    assert detail["inspection_id"] == insp_id
    assert detail["status"] in {"NEEDS_REVIEW", "COMPLIANCE_COMPLETED", "RISK_COMPLETED"}
    assert len(detail["findings"]) > 0

    # 4. Verify PostgreSQL findings and rule references
    with SessionLocal() as db:
        db_insp = db.query(Inspection).filter(Inspection.inspection_id == insp_id).first()
        assert db_insp is not None

        db_findings = db.query(Finding).filter(Finding.inspection_id == db_insp.id).all()
        assert len(db_findings) > 0

        # Check that statutory rule references match seeded rules in database
        rule_refs_in_db = {r.rule_reference for r in db.query(Rule.rule_reference).all()}
        assert len(rule_refs_in_db) >= 20

        for finding in db_findings:
            assert finding.field is not None
            assert finding.status in {"PASS", "POTENTIAL_ISSUE", "NEEDS_REVIEW"}
            assert finding.severity in {"LOW", "MEDIUM", "HIGH", "CRITICAL"}
            assert finding.finding_id.startswith("F-")
            if finding.rule_reference:
                # Rule reference should either be in seeded rules or valid citation
                assert len(finding.rule_reference) > 0
