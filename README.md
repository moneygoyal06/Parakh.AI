# PARAKH AI (पारख)

> **Autonomous Multi-Modal Legal Metrology Compliance & Regulatory Enforcement Platform**

PARAKH AI is an end-to-end intelligent platform engineered for the **Department of Legal Metrology (Government of India)** to automate consumer discrepancy reporting, photographic label verification, and statutory enforcement under the **Legal Metrology Act, 2009** and **Legal Metrology (Packaged Commodities) Rules, 2011**.

---

## 🏛️ System Architecture

The repository is structured as a unified monorepo containing both frontend and backend modules:

```
PARAKH.AI/
├── frontend/                     # React 19 + Vite + Tailwind CSS v4 Single Page App
│   ├── src/
│   │   ├── components/           # Reusable UI & Modal components
│   │   ├── pages/
│   │   │   ├── consumer/         # Citizen Portal (ReportViolationPage, ConsumerDashboard, ConsumerReportDetailPage)
│   │   │   ├── inspector/        # Regulatory Docket Workspace (InspectorReportDetailPage, Queue)
│   │   │   └── app/              # Legal Metrology Audit, Supply Consignment & Risk Lens
│   │   ├── services/             # API client & live cross-device pub/sub service
│   │   └── types/                # TypeScript statutory data models
│   └── package.json
│
└── backend/                      # Python FastAPI + Legal Metrology Rule Engine
    ├── app/
    │   ├── ai/                   # Multi-modal OCR, RapidOCR, Florence-2 & Real-ESRGAN modules
    │   ├── api/routes/           # REST endpoints (auth, reports, inspections, user_reports, supply)
    │   ├── compliance/           # Statutory rule engines, government guidelines & penalty matrix
    │   ├── core/                 # Config, JWT authentication, database engines
    │   ├── models/               # SQLAlchemy ORM schemas
    │   └── services/             # Inspection intelligence, risk assessment, image storage
    ├── tests/                    # Complete pytest compliance test suite
    └── requirements.txt
```

---

## ✨ Key Platform Capabilities

### 1. 📱 Citizen Consumer Redressal Portal
- **Mobile Camera-Only Evidence Capture**: Enforces tamper-resistant live camera snapshots with orientation normalization and zero photo-upload tampering.
- **Proximity Geolocation Verification**: Automated validation verifying consumer coordinates against the retailer premises (0m threshold check).
- **Statutory Analysis Sign & Score Gauge**: Instant verifiability confidence score (`0-100`) validating printed MRP, actual charged amount, and package metadata.
- **Live Docket Tracking**: Permanent public redressal tracking with dynamic status progression:
  `Submitted` ➔ `Assigned Authority` ➔ `Inspector Review` ➔ `Physical Verification` ➔ `Resolved`.

### 2. 🛡️ Inspector Enforcement & Regulatory Workspace
- **Forensic Evidence Lens**: Side-by-side comparative inspection between original camera capture and **Real-ESRGAN 4x Super-Resolution** sharpened imagery.
- **High-Impact Statutory Determination Bar**: One-click solid action controls for Legal Metrology Officers:
  - 🔵 **Accept for Verification** (`UNDER REVIEW`)
  - 🟣 **Order Spot Audit** (`FIELD INSPECTION`)
  - 🟠 **Request More Evidence** (`VERIFICATION REQUIRED`)
  - 🔴 **Issue Notice (Section 36)** (`STATUTORY NOTICE ISSUED`)
  - 🟢 **Resolve & Compound Penalty** (`RESOLVED`)
- **Automated Notice Generator**: Synthesizes Section 36 statutory violation dockets citing Rule 18(2) for immediate compounding or prosecution.

### 3. 📦 Supply Consignment Batch Screening
- High-throughput consignment auditing for wholesale distributors, automated risk scoring, and mandatory declarations validation (Net Qty, Packer Address, Country of Origin).

---

## 🚀 Quick Start Guide

### Prerequisites
- **Node.js**: v18.0 or higher
- **Python**: v3.10, v3.11, or v3.12
- **Git**: Installed and configured

---

### Backend Setup (FastAPI)

1. Open a terminal in the `backend/` directory:
   ```bash
   cd backend
   ```

2. Create and activate a Python virtual environment:
   ```bash
   python -m venv .venv
   
   # Windows PowerShell:
   .\.venv\Scripts\Activate.ps1
   
   # Linux / macOS:
   source .venv/bin/activate
   ```

3. Install required dependencies:
   ```bash
   pip install -r requirements.txt
   ```

4. Configure environment settings:
   ```bash
   cp .env.example .env
   ```

5. Launch the FastAPI server:
   ```bash
   python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
   ```
   *API will be available at: `http://localhost:8000` (Swagger Docs: `http://localhost:8000/docs`)*

---

### Frontend Setup (React + Vite)

1. Open a terminal in the `frontend/` directory:
   ```bash
   cd frontend
   ```

2. Install Node dependencies:
   ```bash
   npm install
   ```

3. Configure environment settings:
   ```bash
   cp .env.example .env
   ```

4. Start the development server:
   ```bash
   npm run dev
   ```
   *Web application will be accessible at `http://localhost:8443` or your local LAN IP (e.g., `http://192.168.x.x:8443` for mobile testing).*

---

## 🧪 Testing

Execute the statutory compliance test suite:
```bash
cd backend
pytest tests/ -v
```

---

## ⚖️ Statutory & Legal Framework

PARAKH AI operates in strict compliance with:
- **The Legal Metrology Act, 2009 (Act No. 1 of 2010)**
- **The Legal Metrology (Packaged Commodities) Rules, 2011**
- **Consumer Protection Act, 2019**

*Developed for the National Legal Metrology Hackathon & Enforcement Modernization.*
