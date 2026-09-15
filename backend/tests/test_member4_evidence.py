"""Unit tests for Member 4 Evidence Adapter (app.services.m4_evidence_adapter)."""
from pathlib import Path
import numpy as np
import cv2
from app.services.m4_evidence_adapter import Member4EvidenceAdapter


def test_clamp_and_convert_bbox():
    # [x, y, w, h] -> [x1, y1, x2, y2]
    x1, y1, x2, y2 = Member4EvidenceAdapter.clamp_and_convert_bbox([100, 200, 50, 60], width=500, height=500, is_xywh=True)
    assert (x1, y1, x2, y2) == (100, 200, 150, 260)

    # Clamping outside boundaries
    x1, y1, x2, y2 = Member4EvidenceAdapter.clamp_and_convert_bbox([-20, -30, 800, 900], width=500, height=500, is_xywh=True)
    assert x1 >= 0
    assert y1 >= 0
    assert x2 <= 500
    assert y2 <= 500


def test_generate_evidence_files(tmp_path):
    # Create test image
    img = np.zeros((400, 400, 3), dtype=np.uint8)
    img[:, :] = (200, 200, 200)
    # Draw sample text box
    cv2.putText(img, "TEST LABEL", (50, 100), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (0, 0, 0), 2)
    img_path = tmp_path / "test_pkg.jpg"
    cv2.imwrite(str(img_path), img)

    crop_path, highlighted_path = Member4EvidenceAdapter.generate_evidence(
        image_path=str(img_path),
        bbox=[40, 70, 200, 50],
        output_dir=tmp_path / "crops",
        finding_id="F-TEST-001",
        is_xywh=True,
    )

    assert Path(crop_path).exists()
    assert Path(highlighted_path).exists()
    assert Path(crop_path).stat().st_size > 0
    assert Path(highlighted_path).stat().st_size > 0
