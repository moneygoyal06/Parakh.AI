import io
from PIL import Image, ImageDraw
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.core.database import SessionLocal
from app.models.evidence import Evidence
from app.models.finding import Finding
from app.models.image import Image as DBImage
from app.models.inspection import Inspection as DBInspection
from app.schemas.ocr import OCRAnalysisOutput, DeclarationField, EvidenceRegion
from app.services.evidence_service import EvidenceService
from app.services.compliance_service import ComplianceService

client = TestClient(app)


def _make_package_image(text: str, bg_color="white", size=(600, 600)) -> bytes:
    img = Image.new("RGB", size, color=bg_color)
    draw = ImageDraw.Draw(img)
    draw.rectangle([20, 20, size[0] - 20, size[1] - 20], outline="black", width=3)
    draw.text((50, 100), text, fill="black")
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=90)
    return buf.getvalue()


def test_multi_angle_upload_and_evidence_routing():
    # 1. Create inspection
    create_res = client.post("/inspection", json={"inspection_type": "MARKET_SURVEILLANCE", "category": "Packaged Food"})
    assert create_res.status_code == 201
    insp_id = create_res.json()["inspection_id"]

    # 2. Upload Front image (product name panel)
    front_bytes = _make_package_image("PARLE-G GLUCOSE BISCUITS\nNET WEIGHT: 250g", bg_color="#f5f5f5")
    res_front = client.post(
        f"/inspection/{insp_id}/images",
        files={"image": ("front_panel.jpg", front_bytes, "image/jpeg")},
        data={"image_type": "FRONT"},
    )
    assert res_front.status_code == 201
    front_img_id = res_front.json()["image_id"]

    # 3. Upload Back image (statutory panel: MRP, Date, Mfg)
    back_bytes = _make_package_image("MRP Rs. 20.00 INCL TAXES\nMFD: 02/2026\nBATCH: BN202\nPARLE PRODUCTS MUMBAI", bg_color="#ffffff")
    res_back = client.post(
        f"/inspection/{insp_id}/images",
        files={"image": ("back_panel.jpg", back_bytes, "image/jpeg")},
        data={"image_type": "BACK"},
    )
    assert res_back.status_code == 201
    back_img_id = res_back.json()["image_id"]

    # 4. Verify batch upload works as well
    batch_img1 = _make_package_image("SIDE VIEW A", size=(300, 300))
    batch_img2 = _make_package_image("SIDE VIEW B", size=(300, 300))
    res_batch = client.post(
        f"/inspection/{insp_id}/images/batch",
        files=[
            ("images", ("side_a.jpg", batch_img1, "image/jpeg")),
            ("images", ("side_b.jpg", batch_img2, "image/jpeg")),
        ],
        data={"image_types": ["SIDE", "SIDE"]},
    )
    assert res_batch.status_code == 201
    assert len(res_batch.json()) == 2

    # 5. Test EvidenceService routing logic with multi-image regions
    db = SessionLocal()
    try:
        db_insp = db.query(DBInspection).filter(DBInspection.inspection_id == insp_id).first()
        images = db.query(DBImage).filter(DBImage.inspection_id == db_insp.id).order_by(DBImage.id).all()
        assert len(images) == 4

        # Simulate OCR output spanning Front (image_index=0) and Back (image_index=1)
        mock_ocr = OCRAnalysisOutput(
            product_name=DeclarationField(value="Parle-G Glucose Biscuits", confidence=0.95),
            mrp=DeclarationField(value="₹20.00", confidence=0.95),
            net_quantity=DeclarationField(value="250 g", confidence=0.95),
            manufacturer=DeclarationField(value="Parle Products Pvt Ltd, Mumbai", confidence=0.90),
            date=DeclarationField(value="02/2026", confidence=0.90),
            batch=DeclarationField(value="BN202", confidence=0.90),
            evidence_regions=[
                # Product name on Image 0 (FRONT)
                EvidenceRegion(field="product_name", bbox=[40, 80, 400, 60], confidence=0.95, image_index=0),
                # MRP on Image 1 (BACK)
                EvidenceRegion(field="mrp", bbox=[40, 90, 300, 50], confidence=0.95, image_index=1),
                # Manufacturer on Image 1 (BACK)
                EvidenceRegion(field="manufacturer", bbox=[40, 150, 450, 80], confidence=0.90, image_index=1),
            ],
            raw_text="Multi-angle test extraction",
        )

        # Run compliance engine
        comp_res = ComplianceService.evaluate_compliance(mock_ocr, category="Packaged Food")
        saved_findings = ComplianceService.save_findings(db, db_insp, comp_res)
        assert len(saved_findings) > 0

        # Run multi-angle evidence generation
        evidences = EvidenceService.process_and_save_evidence(
            db=db,
            findings=saved_findings,
            images=images,
            regions=mock_ocr.evidence_regions,
        )

        assert len(evidences) == len(saved_findings)

        # Check that MRP finding got routed to Back Image (images[1])
        mrp_ev = next((ev for ev in evidences if ev.finding.field == "mrp"), None)
        if mrp_ev:
            assert mrp_ev.image_id == images[1].id, "MRP evidence should be associated with back image"
            assert mrp_ev.crop_path is not None

        # Check that detail endpoint returns all images
        detail_res = client.get(f"/inspection/{insp_id}")
        assert detail_res.status_code == 200
        detail_data = detail_res.json()
        assert "images" in detail_data
        assert len(detail_data["images"]) == 4

        # Findings should indicate image_id
        for f in detail_data["findings"]:
            if f["field"] == "mrp":
                assert f["image_id"] == back_img_id
                assert f["image_type"] == "BACK"

    finally:
        db.close()
