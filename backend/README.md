




# PARAKH AI — Backend Platform

AI-Powered Legal Metrology Compliance & Inspector Assistance Platform.

FastAPI + PostgreSQL + SQLAlchemy + Pydantic + Google GenAI / Offline Fallback.

---

## 🏗️ Architecture & Module Layout

` parakh-backend/
│
├── app/
│   ├── __init__.py
│   ├── main.py                     # FastAPI app, CORS, static storage mount, startup lifespan
│   │
│   ├── ai/                         # Member 1 AI/OCR Pipeline Integration
│   │   ├── __init__.py
│   │   ├── config.py               # Preprocessing thresholds, regex patterns, keywords, confidence weights
│   │   ├── pipeline.py             # Member 1 process_image() master coordinator
│   │   ├── preprocessing/          # Blur detection, CLAHE enhancement, unsharp mask, perspective warp
│   │   ├── ocr/                    # PaddleOCR engine wrapper with Gemini Vision & fallback providers
│   │   ├── extraction/             # Field extractor (MRP, net qty, mfg/batch/dates, consumer care)
│   │   ├── evidence/               # Bounding box calculation, original-coordinate remapping, truncation
│   │   ├── schemas/                # Member 1 ScanResult, FieldResult, EvidenceRegion models
│   │   └── utils/                  # Safe image loading, resizing & coordinate utilities
│   │
│   ├── api/
│   │   ├── __init__.py
│   │   └── routes/
│   │       ├── __init__.py         # Router aggregation
│   │       ├── health.py           # GET /health
│   │       ├── inspections.py      # POST /inspection, POST .../analyze, GET .../{id}, GET .../findings
│   │       ├── images.py           # POST /inspection/{id}/images (multipart upload & validation)
│   │       ├── findings.py         # POST /finding/{id}/verify (human inspector verification)
│   │       └── reports.py          # GET /inspection/{id}/report (JSON & PDF download ?format=pdf)
│   │
│   ├── assets/
│   │   └── parakh_ai_logo.jpeg     # Official PARAKH AI emblem for PDF reports
│   │
│   ├── compliance/                 # Member 2 Legal Metrology Compliance Engine
│   │   ├── __init__.py
│   │   ├── engine.py               # LMPC Rule Engine (base declarations, exceptions, categories)
│   │   ├── government.py           # Offline government guidelines engine (FSSAI, DCA, BIS)
│   │   ├── seeder.py               # Synchronizes rules.json and guidelines into PostgreSQL rules table
│   │   ├── rules.json              # Versioned LMPC statutory ruleset (IN-LMPC-DRAFT-2026-09)
│   │   ├── government_guidelines.json # Official DCA, FSSAI & BIS guidelines
│   │   └── offline_registry.json   # Offline snapshot container for FSSAI / BIS registries
│   │
│   ├── core/
│   │   ├── __init__.py
│   │   ├── config.py               # Pydantic Settings & storage paths
│   │   └── database.py             # SQLAlchemy 2.0 DeclarativeBase, engine & get_db session
│   │
│   ├── models/
│   │   ├── __init__.py
│   │   ├── inspection.py           # inspections table
│   │   ├── product.py              # products table
│   │   ├── image.py                # images table
│   │   ├── ocr_result.py           # ocr_results table (statutory declarations & raw JSON)
│   │   ├── finding.py              # findings table (compliance anomalies)
│   │   ├── evidence.py             # evidence table (bounding boxes, plain & highlighted crops)
│   │   ├── rule.py                 # rules table (Legal Metrology Packaged Commodity rules)
│   │   └── inspector_decision.py   # inspector_decisions table (human-in-the-loop decisions)
│   │
│   ├── schemas/
│   │   ├── __init__.py
│   │   ├── inspection.py           # Inspection creation & basic response
│   │   ├── image.py                # Image upload responses
│   │   ├── ocr.py                  # Member 1 AI/OCR contracts & declaration schemas
│   │   ├── compliance.py           # Member 2 Compliance Engine contracts & finding items
│   │   ├── evidence.py             # Member 4 Evidence contracts & crop responses
│   │   ├── risk.py                 # Member 4 Risk assessment contracts
│   │   ├── decision.py             # Inspector review verification schemas
│   │   └── result.py               # Aggregated inspection details & findings schema
│   │
│   ├── services/
│   │   ├── __init__.py
│   │   ├── inspection_service.py   # End-to-end pipeline orchestrator & inspection operations
│   │   ├── m1_ai_adapter.py        # Member 1 Adapter: runs process_image(), maps [x1,y1,x2,y2]->[x,y,w,h]
│   │   ├── m2_compliance_adapter.py# Member 2 Adapter: bridges OCR -> LMPC Engine & Guidelines -> Findings
│   │   ├── m4_evidence_adapter.py  # Member 4 Adapter: OpenCV bounding box clamping, amber highlight & crops
│   │   ├── m4_risk_adapter.py      # Member 4 Adapter: Deterministic multi-issue severity risk scoring
│   │   ├── image_service.py        # Pillow validation, safe file storage, metadata persistence
│   │   ├── ai_service.py           # AI vision interface routing to Member1AIAdapter
│   │   ├── ocr_service.py          # OCR data persistence, raw JSON preservation, product extraction
│   │   ├── compliance_service.py   # Compliance service routing to Member2ComplianceAdapter + DB persistence
│   │   ├── evidence_service.py     # Member 4 crop extraction, amber highlights & evidence persistence
│   │   ├── risk_service.py         # Member 4 risk scoring, severity weighting & level determination
│   │   └── report_service.py       # Member 4 ReportLab multi-page branded PDF & JSON report generator
│   │
│   └── utils/
│       ├── __init__.py
│       ├── file_storage.py         # Pillow image validation, dimensions, safe crops & path traversal guards
│       └── ids.py                  # Standardized ID generators (INS-, IMG-, F-)
│
├── storage/
│   ├── images/                     # Raw uploaded inspection images
│   ├── crops/                      # Cropped evidence bounding box regions (plain & highlighted)
│   └── reports/                    # Generated JSON and ReportLab PDF compliance report artifacts
│
├── tests/
│   ├── sample_images/              # Real test package images (Haldiram's, Sunfeast, Lay's, etc.)
│   ├── test_health.py              # Health check suite
│   ├── test_inspections.py         # Inspection creation and retrieval tests
│   ├── test_images.py              # Multipart image validation, dimensions & upload tests
│   ├── test_analysis.py            # AI & compliance pipeline tests
│   ├── test_findings.py            # Finding retrieval and status tests
│   ├── test_decisions.py           # Inspector verification tests
│   ├── test_full_flow.py           # End-to-end pipeline verification test
│   ├── test_member1_adapter.py     # Member 1 schema adapter & coordinate converter tests
│   ├── test_member1_real_flow.py   # Real image upload + Member 1 AI pipeline + DB persistence tests
│   ├── test_compliance_engine.py   # Member 2 LMPC engine unit tests
│   ├── test_government_compliance.py # Member 2 FSSAI, DCA & BIS guidelines tests
│   ├── test_member2_adapter.py     # Member 2 schema & category normalization adapter tests
│   ├── test_deterministic_compliance.py # Deterministic compliance cases (PASS, POTENTIAL_ISSUE, EXCEPTION)
│   ├── test_real_compliance_flow.py # Real image -> Member 2 Compliance -> PostgreSQL tests
│   ├── test_member4_evidence.py    # Member 4 evidence cropping, box clamping & amber highlight tests
│   ├── test_member4_risk.py        # Member 4 deterministic risk scoring & multi-issue aggregation tests
│   ├── test_member4_report.py      # Member 4 ReportLab PDF generation and format download tests
│   └── test_system_full_audit.py   # Complete 5-Member end-to-end lifecycle integration audit test
│
├── .env                            # Environment variables (DB URL, Gemini key, storage path)
├── .gitignore                      # Git ignore rules
├── requirements.txt                # Python dependencies (FastAPI, SQLAlchemy, ReportLab, etc.)
└── README.md                       # Documentation
```

---

## 🔄 End-to-End Pipeline & Status Flow

```text
[1. Create Inspection]  ──> status: CREATED
         │
[2. Upload Images]      ──> status: IMAGE_UPLOADED
         │
[3. Trigger Analyze]    ──> status: PROCESSING
         │
  ├── Member 1 AI/OCR   ──> app/ai/pipeline.py (Preprocessing + OCR + Field Extractor + BBoxes)
  │                         └── Mapped by Member1AIAdapter ([x1,y1,x2,y2] -> [x,y,w,h])
  ├── Member 2 Rules    ──> status: COMPLIANCE_COMPLETED (LMPC Rule 6, Rule 26 exemptions & FSSAI)
  │                         └── Mapped by Member2ComplianceAdapter -> PostgreSQL findings
  ├── Member 4 Evidence ──> Member4EvidenceAdapter: Clamps bboxes, crops regions, draws amber highlights
  │                         └── Plain + highlighted crops saved to storage/crops/ & DB evidence table
  └── Member 4 Risk     ──> Member4RiskAdapter: Deterministic confidence-weighted risk scoring
                            └── status: RISK_COMPLETED ──> status: NEEDS_REVIEW
         │
[4. Inspector Review]   ──> Inspector verifies / overrides findings (POST /finding/{id}/verify)
         │
[5. All Verified]       ──> status: VERIFIED
         │
[6. Generate Report]    ──> Member4 ReportLab multi-page branded PDF & JSON report generated
```

---

## 🔌 API Endpoints Summary

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Health check probe & service status |
| `POST` | `/inspection` | Create a new inspection record |
| `POST` | `/inspection/{id}/images` | Upload package image (`FRONT`, `BACK`, `SIDE`, `TOP`, `OTHER`) |
| `POST` | `/inspection/{id}/analyze` | Trigger end-to-end AI extraction, compliance, evidence & risk analysis |
| `GET` | `/inspection/{id}` | Get full aggregated inspection status, product, declarations & risk |
| `GET` | `/inspection/{id}/findings` | Retrieve detected compliance findings |
| `POST` | `/finding/{id}/verify` | Submit human inspector verification decision |
| `GET` | `/inspection/{id}/report` | Generate and fetch official compliance report (`format=json` or `format=pdf`) |
| `GET` | `/docs` | Interactive Swagger UI documentation |

---

## 🧪 Running Tests

Run the complete test suite with pytest:

```bash
.\.venv\Scripts\python.exe -m pytest tests -v
```

All 36 unit and integration tests validate the full lifecycle from image upload to report generation, Member 1 AI coordinate adaptation, Member 2 Legal Metrology rule engine & government guidelines evaluation, Member 4 evidence cropping, box clamping, amber highlighting, deterministic multi-issue risk scoring, ReportLab multi-page PDF generation, and full end-to-end system audit across all modules.
