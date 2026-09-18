"""Report generation module.

What it does:
    Serializes the full analysis result into machine-readable files:
    a JSON report, a CSV summary and a per-detection CSV.

Why it is required:
    Downstream systems (dashboards, spreadsheets, inventory tools) need
    structured data, not annotated pixels. JSON/CSV are the two most
    universally consumable formats.

Input:
    Counting results, shelf analysis, processing metadata and the raw
    detections.

Output:
    ``report.json``, ``report.csv`` and ``detections.csv`` inside the
    chosen output directory.
"""

from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

from src.detector import Detection

logger = logging.getLogger(__name__)


class ReportError(Exception):
    """Raised when a report cannot be written."""


class ReportGenerator:
    """Builds and saves JSON/CSV analysis reports."""

    @staticmethod
    def build_report(
        input_path: str,
        mode: str,
        model_name: str,
        confidence: float,
        counts: dict,
        analysis: dict | None,
        processing: dict,
        detections: list[Detection] | None = None,
    ) -> dict:
        """Assemble the JSON-compatible report dictionary.

        Args:
            input_path: the analyzed file.
            mode: ``image`` or ``video``.
            model_name: model file used for detection.
            confidence: confidence threshold applied.
            counts: output of ``ProductCounter`` (single image counts, or
                unique-track counts for video).
            analysis: ``ShelfAnalysis.to_dict()`` output (or None).
            processing: timing metadata (seconds, FPS for video, frames).
            detections: optional raw detections to embed in the report.
        """
        report = {
            "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "input": str(input_path),
            "mode": mode,
            "model": model_name,
            "confidence_threshold": confidence,
            "total_products": counts.get("total", 0),
            "classes": counts.get("by_class", {}),
            "shelf_analysis": analysis,
            "processing": processing,
        }
        if analysis:
            # Convenience top-level field matching the project specification.
            report["shelf_occupancy"] = analysis.get("shelf_occupancy_pct")
        if detections is not None:
            report["detections"] = [d.to_dict() for d in detections]
        return report

    @staticmethod
    def save_json(report: dict, path: str | Path) -> Path:
        """Write the report as pretty-printed JSON."""
        path = Path(path)
        try:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        except OSError as exc:
            raise ReportError(f"Could not write JSON report to {path}: {exc}") from exc
        logger.info("Saved JSON report: %s", path)
        return path

    @staticmethod
    def save_csv_summary(report: dict, path: str | Path) -> Path:
        """Write a flat metric/value CSV summary of the report."""
        rows: list[dict] = [
            {"metric": "input", "value": report["input"]},
            {"metric": "mode", "value": report["mode"]},
            {"metric": "model", "value": report["model"]},
            {"metric": "confidence_threshold", "value": report["confidence_threshold"]},
            {"metric": "total_products", "value": report["total_products"]},
        ]
        analysis = report.get("shelf_analysis") or {}
        for key in ("shelf_occupancy_pct", "empty_area_pct", "density_per_megapixel"):
            if key in analysis:
                rows.append({"metric": key, "value": analysis[key]})
        if analysis.get("low_stock_regions") is not None:
            rows.append(
                {"metric": "low_stock_region_count", "value": len(analysis["low_stock_regions"])}
            )
        for key, value in (report.get("processing") or {}).items():
            rows.append({"metric": f"processing_{key}", "value": value})
        for cls, count in report.get("classes", {}).items():
            rows.append({"metric": f"count_{cls}", "value": count})

        path = Path(path)
        try:
            path.parent.mkdir(parents=True, exist_ok=True)
            pd.DataFrame(rows).to_csv(path, index=False)
        except OSError as exc:
            raise ReportError(f"Could not write CSV summary to {path}: {exc}") from exc
        logger.info("Saved CSV summary: %s", path)
        return path

    @staticmethod
    def save_detections_csv(detections: list[Detection], path: str | Path) -> Path:
        """Write one CSV row per detection (class, confidence, box, track id)."""
        rows = [
            {
                "class_id": d.class_id,
                "class_name": d.class_name,
                "confidence": round(float(d.confidence), 4),
                "x1": round(d.x1, 1),
                "y1": round(d.y1, 1),
                "x2": round(d.x2, 1),
                "y2": round(d.y2, 1),
                "track_id": d.track_id if d.track_id is not None else "",
            }
            for d in detections
        ]
        path = Path(path)
        try:
            path.parent.mkdir(parents=True, exist_ok=True)
            columns = [
                "class_id", "class_name", "confidence", "x1", "y1", "x2", "y2", "track_id",
            ]
            pd.DataFrame(rows, columns=columns).to_csv(path, index=False)
        except OSError as exc:
            raise ReportError(f"Could not write detections CSV to {path}: {exc}") from exc
        logger.info("Saved detections CSV: %s", path)
        return path
