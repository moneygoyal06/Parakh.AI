from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_create_and_get_inspection():
    # 1. Create inspection
    payload = {
        "inspector_id": 101,
        "inspection_type": "ROUTINE",
        "location": "Warehouse Mumbai Sector 4",
        "category": "Packaged Food",
    }
    create_res = client.post("/inspection", json=payload)
    assert create_res.status_code == 201
    data = create_res.json()
    assert "inspection_id" in data
    assert data["inspection_id"].startswith("INS-")
    assert data["status"] == "CREATED"

    insp_id = data["inspection_id"]

    # 2. Get inspection details
    get_res = client.get(f"/inspection/{insp_id}")
    assert get_res.status_code == 200
    detail = get_res.json()
    assert detail["inspection_id"] == insp_id
    assert detail["status"] == "CREATED"
    assert detail["inspector_review"]["status"] == "PENDING"


def test_get_non_existent_inspection():
    res = client.get("/inspection/INS-NONEXISTENT")
    assert res.status_code == 404
    assert "INSPECTION_NOT_FOUND" in res.json()["detail"]


def test_list_inspections_and_dashboard_stats():
    # 1. Test listing
    res = client.get("/inspections?limit=10")
    assert res.status_code == 200
    items = res.json()
    assert isinstance(items, list)
    assert len(items) > 0
    first = items[0]
    assert "inspection_id" in first
    assert "status" in first
    assert "review_status" in first

    # 2. Test dashboard stats
    stats_res = client.get("/dashboard/stats")
    assert stats_res.status_code == 200
    stats = stats_res.json()
    assert "today_inspections" in stats
    assert "pending_review" in stats
    assert "high_risk" in stats
    assert "completed" in stats
    assert "total_inspections" in stats
    assert stats["total_inspections"] >= len(items)

