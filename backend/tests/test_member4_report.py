"""Tests for Member 4 ReportLab PDF & JSON Report Generation."""
from pathlib import Path
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)
SAMPLE_IMAGE = Path(__file__).parent / "sample_images" / "sunfeast_marie.jpg"


def test_generate_pdf_and_json_reports():
    # 1. Create inspection & upload image
    create_res = client.post("/inspection", json={"inspection_type": "ROUTINE", "category": "Packaged Food"})
    assert create_res.status_code == 201
    insp_id = create_res.json()["inspection_id"]

    with open(SAMPLE_IMAGE, "rb") as f:
        img_bytes = f.read()

    upload_res = client.post(
        f"/inspection/{insp_id}/images",
        files={"image": ("sunfeast.jpg", img_bytes, "image/jpeg")},
        data={"image_type": "FRONT"},
    )
    assert upload_res.status_code == 201

    # 2. Analyze
    analyze_res = client.post(f"/inspection/{insp_id}/analyze")
    assert analyze_res.status_code == 200

    # 3. Request JSON Report
    report_res = client.get(f"/inspection/{insp_id}/report")
    assert report_res.status_code == 200
    report_json = report_res.json()

    assert "report_file" in report_json
    assert "report_pdf_file" in report_json
    assert Path(report_json["report_file"]).exists()
    assert Path(report_json["report_pdf_file"]).exists()
    assert Path(report_json["report_pdf_file"]).stat().st_size > 0

    # 4. Request PDF Download (?format=pdf)
    pdf_res = client.get(f"/inspection/{insp_id}/report?format=pdf")
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert len(pdf_res.content) > 0
