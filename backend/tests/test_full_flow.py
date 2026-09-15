import io
from PIL import Image
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def _generate_test_image_bytes(color="purple") -> bytes:
    img = Image.new("RGB", (500, 500), color=color)
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


def test_complete_parakh_pipeline_flow():
    # 1. Health Check
    health_res = client.get("/health")
    assert health_res.status_code == 200
    assert health_res.json()["status"] == "ok"

    # 2. Create Inspection
    create_res = client.post(
        "/inspection",
        json={
            "inspector_id": 901,
            "inspection_type": "ROUTINE",
            "location": "Central Hypermarket, Connaught Place",
            "category": "Packaged Commodities",
        },
    )
    assert create_res.status_code == 201
    insp_id = create_res.json()["inspection_id"]

    # 3. Upload Package Images (Front and Back)
    front_img = _generate_test_image_bytes(color="yellow")
    front_res = client.post(
        f"/inspection/{insp_id}/images",
        files={"image": ("front_panel.jpg", front_img, "image/jpeg")},
        data={"image_type": "FRONT"},
    )
    assert front_res.status_code == 201
    assert front_res.json()["image_id"].startswith("IMG-")

    back_img = _generate_test_image_bytes(color="cyan")
    back_res = client.post(
        f"/inspection/{insp_id}/images",
        files={"image": ("back_panel.jpg", back_img, "image/jpeg")},
        data={"image_type": "BACK"},
    )
    assert back_res.status_code == 201

    # 4. Trigger Analysis Pipeline (Member 1 AI/OCR + Member 2 Compliance + Member 4 Evidence/Risk)
    analyze_res = client.post(f"/inspection/{insp_id}/analyze")
    assert analyze_res.status_code == 200
    detail = analyze_res.json()

    assert detail["inspection_id"] == insp_id
    assert detail["status"] == "NEEDS_REVIEW"
    assert detail["declarations"] is not None
    assert detail["risk"]["score"] is not None
    assert detail["risk"]["level"] in ["LOW", "MODERATE", "MEDIUM", "HIGH", "CRITICAL"]

    # 5. Fetch Findings
    findings_res = client.get(f"/inspection/{insp_id}/findings")
    assert findings_res.status_code == 200
    findings = findings_res.json()
    assert len(findings) > 0

    # 6. Inspector verifies the findings
    for f in findings:
        verify_res = client.post(
            f"/finding/{f['finding_id']}/verify",
            json={
                "inspector_id": 901,
                "decision": "VERIFIED",
                "note": f"Inspector verified field: {f['field']}",
            },
        )
        assert verify_res.status_code == 200

    # 7. Generate Compliance Report
    report_res = client.get(f"/inspection/{insp_id}/report")
    assert report_res.status_code == 200
    report = report_res.json()
    assert report["report_metadata"]["inspection_id"] == insp_id
    assert report["report_file"] is not None
    assert len(report["findings_summary"]) > 0

    # 8. Verify Inspection reflects final VERIFIED status
    final_detail = client.get(f"/inspection/{insp_id}").json()
    assert final_detail["status"] == "VERIFIED"
    assert final_detail["inspector_review"]["status"] == "COMPLETED"
