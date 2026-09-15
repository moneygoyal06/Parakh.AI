import io
from PIL import Image
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def _generate_test_image_bytes() -> bytes:
    img = Image.new("RGB", (400, 400), color="white")
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


def test_get_findings():
    # 1. Setup inspection with analysis
    create_res = client.post("/inspection", json={"inspection_type": "ROUTINE"})
    insp_id = create_res.json()["inspection_id"]

    client.post(
        f"/inspection/{insp_id}/images",
        files={"image": ("pkg.jpg", _generate_test_image_bytes(), "image/jpeg")},
        data={"image_type": "BACK"},
    )
    client.post(f"/inspection/{insp_id}/analyze")

    # 2. Get findings
    findings_res = client.get(f"/inspection/{insp_id}/findings")
    assert findings_res.status_code == 200
    findings = findings_res.json()
    assert isinstance(findings, list)
    assert len(findings) > 0

    first = findings[0]
    assert "finding_id" in first
    assert first["finding_id"].startswith("F-")
    assert "field" in first
    assert "status" in first
    assert "severity" in first
