import io
from PIL import Image
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def _generate_test_image_bytes() -> bytes:
    img = Image.new("RGB", (600, 600), color="green")
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


def test_analyze_inspection_flow():
    # 1. Create inspection
    create_res = client.post("/inspection", json={"inspection_type": "ROUTINE", "category": "Food"})
    assert create_res.status_code == 201
    insp_id = create_res.json()["inspection_id"]

    # 2. Upload image
    img_bytes = _generate_test_image_bytes()
    upload_res = client.post(
        f"/inspection/{insp_id}/images",
        files={"image": ("biscuit_label.jpg", img_bytes, "image/jpeg")},
        data={"image_type": "FRONT"},
    )
    assert upload_res.status_code == 201

    # 3. Trigger analyze
    analyze_res = client.post(f"/inspection/{insp_id}/analyze")
    assert analyze_res.status_code == 200
    detail = analyze_res.json()

    assert detail["inspection_id"] == insp_id
    assert detail["status"] == "NEEDS_REVIEW"
    assert detail["declarations"] is not None
    assert "mrp" in detail["declarations"]
    assert len(detail["findings"]) > 0
    assert detail["risk"] is not None
    assert "score" in detail["risk"]
    assert "level" in detail["risk"]


def test_analyze_without_images():
    create_res = client.post("/inspection", json={"inspection_type": "ROUTINE"})
    insp_id = create_res.json()["inspection_id"]

    res = client.post(f"/inspection/{insp_id}/analyze")
    assert res.status_code == 400
    assert "INVALID_REQUEST" in res.json()["detail"]
