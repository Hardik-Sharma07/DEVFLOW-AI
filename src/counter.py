"""Product counting module.

What it does:
    Turns a list of detections into counting statistics: the total number
    of detected products and a per-class breakdown.

Why it is required:
    Store staff care about "how many products (and of which kind) are
    visible on the shelf", not raw bounding boxes. This module aggregates
    detections into those numbers.

Input:
    ``Detection`` objects from ``src.detector`` (single image) or from the
    tracker (video, where each detection carries a ``track_id``).

Output:
    A JSON-compatible dictionary, e.g.::

        {"total": 27, "by_class": {"bottle": 20, "cup": 7}}

Duplicate handling:
    * Within a single image, duplicate boxes for the same object are
      already suppressed by the detector's non-maximum suppression (NMS).
    * Across video frames the same physical object appears many times, so
      counting per-frame detections would overcount massively. For video,
      ``count_unique_tracks`` counts each tracker id only once.
"""

from __future__ import annotations

from collections import Counter
from typing import Iterable

from src.detector import Detection


class ProductCounter:
    """Aggregates detections into product counts."""

    @staticmethod
    def count(detections: Iterable[Detection]) -> dict:
        """Count detections in a single frame/image.

        Returns:
            ``{"total": int, "by_class": {class_name: count}}`` with class
            names sorted by descending count for stable, readable output.
        """
        by_class = Counter(d.class_name for d in detections)
        ordered = dict(sorted(by_class.items(), key=lambda kv: (-kv[1], kv[0])))
        return {"total": sum(ordered.values()), "by_class": ordered}

    @staticmethod
    def count_unique_tracks(detections: Iterable[Detection]) -> dict:
        """Count unique tracked objects across many video frames.

        Each tracker id is counted exactly once, which avoids re-counting
        the same physical product in every frame it appears in. A track is
        assigned to the class it was first observed with (class flicker on
        later frames is ignored to keep the logic simple and explainable).

        Detections without a ``track_id`` are skipped, because without an
        identity they cannot be de-duplicated across frames.

        Returns:
            ``{"total": int, "by_class": {...}, "track_ids": [...]}``.
        """
        track_class: dict[int, str] = {}
        for det in detections:
            if det.track_id is None:
                continue
            track_class.setdefault(det.track_id, det.class_name)

        by_class = Counter(track_class.values())
        ordered = dict(sorted(by_class.items(), key=lambda kv: (-kv[1], kv[0])))
        return {
            "total": len(track_class),
            "by_class": ordered,
            "track_ids": sorted(track_class),
        }

    @staticmethod
    def format_counts(counts: dict) -> str:
        """Human-readable multi-line summary for terminal output."""
        lines = [f"Total products: {counts['total']}"]
        if counts["by_class"]:
            lines.append("Products by class:")
            for name, num in counts["by_class"].items():
                lines.append(f"  {name}: {num}")
        return "\n".join(lines)
