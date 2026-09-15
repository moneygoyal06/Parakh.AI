import io
from PIL import Image
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def _generate_test_image_bytes() -> bytes:
    img = Image.new("RGB", (300, 300), color="red")
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


def test_inspector_verification_flow():
    # 1. Setup inspection with findings
    create_res = client.post("/inspection", json={"inspection_type": "ROUTINE"})
    insp_id = create_res.json()["inspection_id"]

    client.post(
        f"/inspection/{insp_id}/images",
        files={"image": ("side.jpg", _generate_test_image_bytes(), "image/jpeg")},
        data={"image_type": "SIDE"},
    )
    client.post(f"/inspection/{insp_id}/analyze")

    findings = client.get(f"/inspection/{insp_id}/findings").json()
    assert len(findings) > 0
    target_finding = findings[0]
    fid = target_finding["finding_id"]

    # 2. Inspector verifies finding
    verify_payload = {
        "inspector_id": 42,
        "decision": "VERIFIED",
        "note": "Verified statutory declaration is compliant on actual packaging.",
    }
    verify_res = client.post(f"/finding/{fid}/verify", json=verify_payload)
    assert verify_res.status_code == 200
    v_data = verify_res.json()
    assert v_data["finding_id"] == fid
    assert v_data["decision"] == "VERIFIED"
    assert v_data["inspector_id"] == 42
    assert v_data["status"] == "UPDATED"


def test_verify_non_existent_finding():
    res = client.post(
        "/finding/F-NONEXISTENT/verify",
        json={"inspector_id": 1, "decision": "VERIFIED"},
    )
    assert res.status_code == 404
    assert "FINDING_NOT_FOUND" in res.json()["detail"]


def test_verify_invalid_decision():
    create_res = client.post("/inspection", json={"inspection_type": "ROUTINE"})
    insp_id = create_res.json()["inspection_id"]
    client.post(
        f"/inspection/{insp_id}/images",
        files={"image": ("t.jpg", _generate_test_image_bytes(), "image/jpeg")},
        data={"image_type": "TOP"},
    )
    client.post(f"/inspection/{insp_id}/analyze")
    fid = client.get(f"/inspection/{insp_id}/findings").json()[0]["finding_id"]

    res = client.post(
        f"/finding/{fid}/verify",
        json={"inspector_id": 1, "decision": "INVALID_DECISION_TYPE"},
    )
    assert res.status_code == 400
    assert "INVALID_REQUEST" in res.json()["detail"]
