import io
from PIL import Image
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def _generate_test_image_bytes(format="JPEG", size=(200, 200), color="blue") -> bytes:
    img = Image.new("RGB", size, color=color)
    buf = io.BytesIO()
    img.save(buf, format=format)
    return buf.getvalue()


def test_upload_image_success():
    # 1. Create inspection first
    create_res = client.post("/inspection", json={"inspection_type": "SURPRISE", "location": "Delhi"})
    assert create_res.status_code == 201
    insp_id = create_res.json()["inspection_id"]

    # 2. Upload valid image
    img_bytes = _generate_test_image_bytes("JPEG", (300, 300))
    upload_res = client.post(
        f"/inspection/{insp_id}/images",
        files={"image": ("package_front.jpg", img_bytes, "image/jpeg")},
        data={"image_type": "FRONT"},
    )
    assert upload_res.status_code == 201
    data = upload_res.json()
    assert data["image_id"].startswith("IMG-")
    assert data["inspection_id"] == insp_id
    assert data["image_type"] == "FRONT"
    assert data["status"] == "UPLOADED"


def test_upload_image_non_existent_inspection():
    img_bytes = _generate_test_image_bytes("JPEG")
    res = client.post(
        "/inspection/INS-DOESNOTEXIST/images",
        files={"image": ("test.jpg", img_bytes, "image/jpeg")},
        data={"image_type": "BACK"},
    )
    assert res.status_code == 404
    assert "INSPECTION_NOT_FOUND" in res.json()["detail"]


def test_upload_invalid_image_format():
    create_res = client.post("/inspection", json={"inspection_type": "ROUTINE"})
    insp_id = create_res.json()["inspection_id"]

    # Send plain text pretending to be image
    res = client.post(
        f"/inspection/{insp_id}/images",
        files={"image": ("document.txt", b"This is not an image", "text/plain")},
        data={"image_type": "OTHER"},
    )
    assert res.status_code == 400
    assert "INVALID_IMAGE" in res.json()["detail"]
