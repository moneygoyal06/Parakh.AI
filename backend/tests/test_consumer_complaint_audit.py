from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_consumer_distance_validation_and_evidence():
    # 1. Test distance validation failure: Consumer is in Rohini (28.7041, 77.1025) while shop is in Dwarka (28.5823, 77.0500) (~14 km away)
    far_payload = {
        "reporter_name": "Test Consumer",
        "reporter_mobile": "9811122233",
        "shop_name": "Gupta General Store",
        "shop_address": "Shop 14, Main Market, Sector 6, Dwarka",
        "city": "Delhi",
        "state": "Delhi",
        "latitude": 28.5823,
        "longitude": 77.0500,
        "consumer_latitude": 28.7041,
        "consumer_longitude": 77.1025,
        "consumer_address": "Sector 3, Rohini, New Delhi",
        "product_name": "Butter Cookies 200g",
        "brand": "Golden Crunch",
        "violation_type": "MRP Overcharging",
        "mrp": 100.0,
        "charged_price": 120.0,
        "excess_amount": 20.0,
        "reason": "Potential MRP Overcharging",
        "description": "Store charged 120 for 100 MRP item.",
        "evidence_items": [
            {"category": "Product / MRP", "name": "product.jpg"},
            {"category": "Bill / Receipt", "name": "bill.jpg"}
        ]
    }
    res_far = client.post("/reports", json=far_payload)
    assert res_far.status_code == 400
    assert "too far" in res_far.json()["detail"].lower()

    # 2. Test valid nearby submission: Consumer is ~40 meters from shop
    near_payload = dict(far_payload)
    near_payload["consumer_latitude"] = 28.5825
    near_payload["consumer_longitude"] = 77.0502
    near_payload["consumer_address"] = "Main Market Corridor, Sector 6, Dwarka"
    
    res_near = client.post("/reports", json=near_payload)
    assert res_near.status_code == 201
    data = res_near.json()
    assert data["report_id"].startswith("PARAKH-")
    assert data["shop_proximity_distance"] is not None
    assert data["shop_proximity_distance"] < 100
    assert data["shop_location_status"] == "VERIFIED_AT_PREMISES"

    # 3. Check evidence items tagged with complaint ID
    ev_items = data.get("evidence_items")
    assert ev_items and len(ev_items) == 2
    for item in ev_items:
        assert item["complaint_id"] == data["report_id"]

    # 4. Check single report detail endpoint by report_id
    res_get = client.get(f"/reports/{data['report_id']}")
    assert res_get.status_code == 200
    assert res_get.json()["report_id"] == data["report_id"]
