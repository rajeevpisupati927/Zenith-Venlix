"""CLI script to parse, validate, and export structured VIS protocol rules (Phase 3)."""

from __future__ import annotations

import json

from config import ROOT
from data_engine.cleaner import CANONICAL_VACCINES
from data_engine.vis_parser import parse_vis_protocol, save_structured_vis_outputs


def main() -> None:
    spec = parse_vis_protocol(strict=True)
    parsed_vaccines = tuple(v.item for v in spec.vaccine_rules)
    if parsed_vaccines != CANONICAL_VACCINES:
        raise ValueError(
            f"Parsed VIS-3.1 vaccines {parsed_vaccines} differ from cleaner.CANONICAL_VACCINES {CANONICAL_VACCINES}"
        )

    out_dir = ROOT / "debug_outputs"
    json_path, report_path = save_structured_vis_outputs(spec, out_dir)
    print(
        json.dumps(
            {
                "status": "PASS" if spec.is_valid else "FAIL",
                "reference_date": spec.reference_date,
                "sections_parsed": len(spec.sections),
                "counting_conventions": len(spec.counting_conventions),
                "anc_rules": len(spec.anc_rules),
                "vaccine_rules": len(spec.vaccine_rules),
                "hbnc_schedules": list(spec.hbnc_schedules.keys()),
                "high_risk_thresholds": len(spec.high_risk_thresholds),
                "priority_tiers": len(spec.priority_tiers),
                "sources": len(spec.sources),
                "structured_json": str(json_path),
                "audit_report": str(report_path),
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
