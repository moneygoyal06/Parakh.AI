import pytest
from pathlib import Path
from app.services.m1_ai_adapter import Member1AIAdapter
from app.schemas.ocr import OCRAnalysisOutput

SAMPLE_IMAGE = Path(__file__).parent / "sample_images" / "sunfeast_marie.jpg"


def test_member1_adapter_normalization():
    assert SAMPLE_IMAGE.exists(), f"Sample image not found at: {SAMPLE_IMAGE}"

    output: OCRAnalysisOutput = Member1AIAdapter.analyze_image(str(SAMPLE_IMAGE))

    assert isinstance(output, OCRAnalysisOutput)
    # 1. Product Name & Category
    assert output.product_name.value is not None
    assert "SUNFEAST" in output.product_name.value.upper() or "MARIE" in output.product_name.value.upper()
    assert output.category.value == "Biscuits & Bakery"

    # 2. Declarations
    assert output.mrp.value is not None
    assert "20" in output.mrp.value
    assert output.mrp.confidence is not None

    assert output.net_quantity.value is not None
    assert "200" in output.net_quantity.value

    assert output.manufacturer.value is not None
    assert "ITC" in output.manufacturer.value

    assert output.batch.value is not None
    assert "SFM" in output.batch.value

    assert output.date.value is not None

    # 3. Evidence Regions & Bounding Box Conversion ([x, y, w, h])
    assert len(output.evidence_regions) >= 4
    for er in output.evidence_regions:
        assert er.field in {"product_name", "net_quantity", "mrp", "manufacturer", "batch", "date"}
        assert len(er.bbox) == 4
        x, y, w, h = er.bbox
        assert x >= 0
        assert y >= 0
        assert w > 0
        assert h > 0
        assert er.confidence is not None

    # 4. Raw JSON preserved
    assert output.raw_text is not None
    assert "evidence_regions" in output.raw_text
