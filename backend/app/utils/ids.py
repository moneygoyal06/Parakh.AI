import uuid


def generate_id(prefix: str = "INS") -> str:
    """Generate a clean, standardized identifier (e.g. INS-A1B2C3D4)."""
    return f"{prefix.upper()}-{uuid.uuid4().hex[:8].upper()}"
