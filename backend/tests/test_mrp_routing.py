from fastapi.testclient import TestClient
from app.main import app
from app.core.database import SessionLocal
from app.models.report import Report

client = TestClient(app)

def test_mrp_violation_routing_and_jurisdiction():
    # 1. Delhi Consumer submits report
    delhi_payload = {
        "reporter_name": "Rahul Sharma",
        "reporter_mobile": "9810012345",
        "shop_name": "Gupta General Store",
        "shop_address": "Shop 12, Main Market, Dwarka Sector 10",
        "city": "Delhi",
        "state": "Delhi",
        "latitude": 28.5823,
        "longitude": 77.0500,
        "product_name": "Packaged Biscuits 200g",
        "brand": "Britannia",
        "category": "Packaged Food",
        "violation_type": "MRP Overcharging",
        "mrp": 100.0,
        "charged_price": 120.0,
        "excess_amount": 20.0,
        "reason": "Potential MRP Overcharging",
        "description": "Shopkeeper charged 120 INR for packet printed with MRP 100 INR.",
        "evidence_items": [
            {"category": "Product / MRP", "name": "product_mrp.jpg"},
            {"category": "Bill / Receipt", "name": "receipt.jpg"}
        ]
    }
    res_del = client.post("/reports", json=delhi_payload)
    assert res_del.status_code == 201
    del_data = res_del.json()
    assert del_data["report_id"].startswith("PARAKH-LM-DEL-")
    assert del_data["assigned_state"] == "Delhi"
    assert del_data["priority"] == "HIGH"
    assert del_data["excess_amount"] == 20.0
    del_report_id = del_data["report_id"]

    # 2. Mumbai Consumer submits report
    mumbai_payload = {
        "reporter_name": "Pooja Patil",
        "reporter_mobile": "9820054321",
        "shop_name": "Patel Provisions",
        "shop_address": "Shop 4, SV Road, Andheri West",
        "city": "Mumbai",
        "state": "Maharashtra",
        "latitude": 19.1197,
        "longitude": 72.8468,
        "product_name": "Fruit Juice 1L",
        "brand": "Real",
        "category": "Beverage",
        "violation_type": "MRP Overcharging",
        "mrp": 80.0,
        "charged_price": 95.0,
        "excess_amount": 15.0,
        "reason": "Potential MRP Overcharging",
        "description": "Store overcharged beyond declared MRP.",
        "evidence_items": [
            {"category": "Product / MRP", "name": "juice_box.jpg"}
        ]
    }
    res_mum = client.post("/reports", json=mumbai_payload)
    assert res_mum.status_code == 201
    mum_data = res_mum.json()
    assert mum_data["report_id"].startswith("PARAKH-LM-MUM-")
    assert mum_data["assigned_state"] == "Maharashtra"
    mum_report_id = mum_data["report_id"]

    # 3. STRICT JURISDICTION ROUTING: Delhi Inspector queries jurisdiction reports
    res_del_insp = client.get("/reports/jurisdiction?state=Delhi&city=Delhi")
    assert res_del_insp.status_code == 200
    del_reports = res_del_insp.json()
    del_ids = [r["report_id"] for r in del_reports]
    assert del_report_id in del_ids
    assert mum_report_id not in del_ids, "Delhi inspector must NEVER see Mumbai reports!"

    # 4. STRICT JURISDICTION ROUTING: Mumbai Inspector queries jurisdiction reports
    res_mum_insp = client.get("/reports/jurisdiction?state=Maharashtra&city=Mumbai")
    assert res_mum_insp.status_code == 200
    mum_reports = res_mum_insp.json()
    mum_ids = [r["report_id"] for r in mum_reports]
    assert mum_report_id in mum_ids
    assert del_report_id not in mum_ids, "Mumbai inspector must NEVER see Delhi reports!"

    # 5. Inspector Action & Status Transition
    action_payload = {
        "action": "STATUS_UPDATE",
        "status": "UNDER REVIEW",
        "inspector_name": "Insp. Rajesh Sharma",
        "note": "Package and purchase receipt examined. Verification in progress."
    }
    res_action = client.post(f"/reports/{del_report_id}/action", json=action_payload)
    assert res_action.status_code == 200
    updated_rep = res_action.json()
    assert updated_rep["status"] == "UNDER REVIEW"
    assert len(updated_rep["action_logs"]) >= 2
    assert updated_rep["action_logs"][-1]["inspector_name"] == "Insp. Rajesh Sharma"
