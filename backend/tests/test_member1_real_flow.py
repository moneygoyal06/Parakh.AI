from pathlib import Path
from fastapi.testclient import TestClient
from app.main import app
from app.core.database import SessionLocal
from app.models.inspection import Inspection
from app.models.ocr_result import OCRResult as DBOCRResult
from app.models.evidence import Evidence as DBEvidence
from app.models.finding import Finding as DBFinding

client = TestClient(app)
SAMPLE_IMAGE = Path(__file__).parent / "sample_images" / "sunfeast_marie.jpg"


def test_member1_real_product_pipeline_and_db():
    assert SAMPLE_IMAGE.exists(), f"Sample image not found: {SAMPLE_IMAGE}"

    # 1. Create inspection
    create_res = client.post(
        "/inspection",
        json={
            "inspection_type": "MARKET_SURVEILLANCE",
            "location": "Retail Mart, Sector 18",
            "category": "Packaged Food",
        },
    )
    assert create_res.status_code == 201
    insp_id = create_res.json()["inspection_id"]

    # 2. Upload real product image
    with open(SAMPLE_IMAGE, "rb") as f:
        upload_res = client.post(
            f"/inspection/{insp_id}/images",
            files={"image": ("sunfeast_marie.jpg", f, "image/jpeg")},
            data={"image_type": "FRONT"},
        )
    assert upload_res.status_code == 201
    img_data = upload_res.json()
    assert img_data["inspection_id"] == insp_id
    assert img_data["status"] == "UPLOADED"

    # 3. Trigger full analysis
    analyze_res = client.post(f"/inspection/{insp_id}/analyze")
    assert analyze_res.status_code == 200
    detail = analyze_res.json()

    # 4. Verify API response
    assert detail["inspection_id"] == insp_id
    assert detail["status"] in ("NEEDS_REVIEW", "COMPLETED", "VERIFIED")
    assert detail["product"] is not None
    assert "SUNFEAST" in detail["product"]["name"].upper() or "MARIE" in detail["product"]["name"].upper()

    # Declarations check
    decls = detail["declarations"]
    assert decls is not None
    assert "mrp" in decls and decls["mrp"]["value"] is not None
    assert "net_quantity" in decls and decls["net_quantity"]["value"] is not None
    assert "manufacturer" in decls and decls["manufacturer"]["value"] is not None

    # Evidence regions check
    evidence = detail["evidence"]
    assert len(evidence) >= 1
    first_ev = evidence[0]
    assert len(first_ev["bbox"]) == 4
    x, y, w, h = first_ev["bbox"]
    assert x >= 0 and y >= 0 and w > 0 and h > 0

    # Risk assessment check
    assert detail["risk"] is not None
    assert "score" in detail["risk"]
    assert "level" in detail["risk"]

    # 5. Verify PostgreSQL database persistence directly
    db = SessionLocal()
    try:
        db_insp = db.query(Inspection).filter(Inspection.inspection_id == insp_id).first()
        assert db_insp is not None
        assert db_insp.status == detail["status"]
        assert db_insp.product is not None
        assert "SUNFEAST" in db_insp.product.name.upper() or "MARIE" in db_insp.product.name.upper()

        # Check ocr_results table
        db_ocr = db.query(DBOCRResult).filter(DBOCRResult.inspection_id == db_insp.id).first()
        assert db_ocr is not None
        assert db_ocr.mrp is not None
        assert db_ocr.net_quantity is not None
        assert db_ocr.raw_json is not None

        # Check evidence table
        db_evidence = db.query(DBEvidence).join(DBFinding).filter(DBFinding.inspection_id == db_insp.id).all()
        assert len(db_evidence) > 0
        for ev in db_evidence:
            assert ev.width > 0
            assert ev.height > 0
            assert ev.crop_path is not None
    finally:
        db.close()
