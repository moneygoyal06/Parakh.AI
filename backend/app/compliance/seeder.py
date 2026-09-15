"""PARAKH AI: Rule Database Seeder.

Reads statutory rules from rules.json and government_guidelines.json and ensures
they are registered in the PostgreSQL `rules` table for legal auditability.
"""
import json
import logging
from pathlib import Path
from typing import Dict, Any
from sqlalchemy.orm import Session

from app.models.rule import Rule
from app.compliance.engine import load_rules
from app.compliance.government import load_guidance

logger = logging.getLogger("parakh.compliance.seeder")


def seed_compliance_rules(db: Session) -> int:
    """
    Seeds rules from rules.json and government_guidelines.json into the rules table.
    Returns the count of newly inserted rules.
    """
    rules_data = load_rules()
    guidance_data = load_guidance()

    existing_refs = {r.rule_reference for r in db.query(Rule.rule_reference).all()}
    inserted_count = 0

    rule_version = rules_data.get("rule_set_id", "IN-LMPC-DRAFT-2026-09")

    # 1. Base LMPC Rule 6 Declarations
    for decl in rules_data.get("base_declarations", []):
        ref = decl["rule_reference"]
        if ref not in existing_refs:
            rule_obj = Rule(
                rule_reference=ref,
                title=f"LMPC Declaration: {decl.get('label', decl['field'])}",
                description=f"Statutory declaration requirement under Legal Metrology (Packaged Commodities) Rules for {decl['field']}. Format: {decl.get('format', 'text')}.",
                category="General Packaged Commodities",
                version=rule_version,
                active=True,
            )
            db.add(rule_obj)
            existing_refs.add(ref)
            inserted_count += 1

    # 2. Applicability Exceptions (Rule 26)
    for exc in rules_data.get("applicability_exceptions", []):
        ref = exc["id"]
        if ref not in existing_refs:
            rule_obj = Rule(
                rule_reference=ref,
                title=f"LMPC Exception: {ref}",
                description=exc.get("reason", "Statutory exemption under Rule 26 of LMPC Rules."),
                category="Applicability Exemptions",
                version=rule_version,
                active=True,
            )
            db.add(rule_obj)
            existing_refs.add(ref)
            inserted_count += 1

    # 3. Category Specific Extra Rules
    for cat_name, cat_data in rules_data.get("categories", {}).items():
        for extra in cat_data.get("extra", []):
            ref = extra.get("rule_reference")
            if ref and ref not in existing_refs:
                rule_obj = Rule(
                    rule_reference=ref,
                    title=f"{cat_name}: {extra.get('label', extra['field'])}",
                    description=f"Category-specific statutory requirement for {cat_name}. Format: {extra.get('format', 'text')}.",
                    category=cat_name,
                    version=rule_version,
                    active=True,
                )
                db.add(rule_obj)
                existing_refs.add(ref)
                inserted_count += 1

    # 4. DCA Legal Metrology Guidelines
    gov_version = guidance_data.get("version", "IN-OFFLINE-GOV-GUIDANCE-2026-09-DRAFT")
    for item in guidance_data.get("legal_metrology", []):
        ref = item.get("reference")
        if ref and ref not in existing_refs:
            rule_obj = Rule(
                rule_reference=ref,
                title=f"DCA Guideline: {item.get('label', item['field'])}",
                description=f"Department of Consumer Affairs guidance for {item['field']}.",
                category="DCA Legal Metrology Guidance",
                version=gov_version,
                active=True,
            )
            db.add(rule_obj)
            existing_refs.add(ref)
            inserted_count += 1

    # 5. FSSAI Food Safety Guidelines
    for item in guidance_data.get("food_fssai", []):
        ref = item.get("reference")
        if ref and ref not in existing_refs:
            rule_obj = Rule(
                rule_reference=ref,
                title=f"FSSAI Guideline: {item.get('label', item['field'])}",
                description=f"Food Safety and Standards (Labelling and Display) requirement for {item['field']}.",
                category="FSSAI Food Safety Guidance",
                version=gov_version,
                active=True,
            )
            db.add(rule_obj)
            existing_refs.add(ref)
            inserted_count += 1

    # 6. BIS Standards
    for item in guidance_data.get("bis", []):
        ref = item.get("reference")
        if ref and ref not in existing_refs:
            rule_obj = Rule(
                rule_reference=ref,
                title=f"BIS Guideline: {item.get('label', item['field'])}",
                description=f"Bureau of Indian Standards compliance check for {item['field']}.",
                category="BIS Standards",
                version=gov_version,
                active=True,
            )
            db.add(rule_obj)
            existing_refs.add(ref)
            inserted_count += 1

    # 7. Fallback general selector rule
    if "RULESET-SELECTION" not in existing_refs:
        rule_obj = Rule(
            rule_reference="RULESET-SELECTION",
            title="Ruleset Category Selection Check",
            description="Verification of valid recognized commodity category for statutory rule routing.",
            category="System",
            version=rule_version,
            active=True,
        )
        db.add(rule_obj)
        existing_refs.add("RULESET-SELECTION")
        inserted_count += 1

    # 8. Seed Legal Metrology statutory rules (LM001 - LM012)
    config_path = Path(__file__).parent / "rules_config.json"
    if config_path.exists():
        try:
            with open(config_path, "r", encoding="utf-8") as f:
                lm_data = json.load(f)
            for r in lm_data.get("rules", []):
                ref = r.get("id")
                if ref and ref not in existing_refs:
                    rule_obj = Rule(
                        rule_reference=ref,
                        title=r.get("title", f"Legal Metrology Rule {ref}"),
                        description=r.get("description", r.get("expected", "")),
                        category=r.get("category", "Legal Metrology Statutory"),
                        version=lm_data.get("version", "LMPC-2011-AMENDED-2021"),
                        active=True,
                    )
                    db.add(rule_obj)
                    existing_refs.add(ref)
                    inserted_count += 1
        except Exception as e:
            logger.warning("Failed to seed rules_config.json: %s", e)

    if inserted_count > 0:
        db.commit()
        logger.info("Successfully seeded %d new compliance rules into database.", inserted_count)

    return inserted_count
