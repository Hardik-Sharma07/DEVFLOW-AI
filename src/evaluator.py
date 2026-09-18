"""Evaluation module (optional, requires ground-truth labels).

What it does:
    Compares the system's detections against ground-truth annotations for
    the same image and reports precision, recall and F1 at a given IoU
    threshold.

Why it is required:
    A Computer Vision project should be able to quantify detection
    quality. Without ground truth this is impossible, so this module only
    runs when the user supplies a label file (``--labels``).

Input:
    Detections plus a ground-truth file in YOLO label format: one line per
    object, ``class_id x_center y_center width height`` with coordinates
    normalized to [0, 1].

Output:
    A dictionary with true positives, false positives, false negatives,
    precision, recall and F1.

Honest limitations:
    * Single-image precision/recall at IoU 0.5 is reported. Mean Average
      Precision (mAP) requires ranking detections over a whole labeled
      dataset and is out of scope for per-image evaluation; use
      Ultralytics' built-in ``model.val()`` with a labeled dataset for mAP.
    * If no label file is provided, no detection-quality metrics are
      produced — the system does not fabricate them.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from pathlib import Path

from src.detector import Detection

logger = logging.getLogger(__name__)


class EvaluationError(Exception):
    """Raised for invalid ground-truth input."""


@dataclass
class GroundTruthBox:
    """One annotated object in absolute pixel coordinates."""

    class_id: int
    x1: float
    y1: float
    x2: float
    y2: float


def iou(box_a: tuple[float, float, float, float], box_b: tuple[float, float, float, float]) -> float:
    """Intersection-over-Union of two (x1, y1, x2, y2) boxes, in [0, 1]."""
    ax1, ay1, ax2, ay2 = box_a
    bx1, by1, bx2, by2 = box_b
    inter_w = max(0.0, min(ax2, bx2) - max(ax1, bx1))
    inter_h = max(0.0, min(ay2, by2) - max(ay1, by1))
    inter = inter_w * inter_h
    area_a = max(0.0, ax2 - ax1) * max(0.0, ay2 - ay1)
    area_b = max(0.0, bx2 - bx1) * max(0.0, by2 - by1)
    union = area_a + area_b - inter
    return inter / union if union > 0 else 0.0


def load_yolo_labels(path: str | Path, image_shape: tuple[int, ...]) -> list[GroundTruthBox]:
    """Parse a YOLO-format label file into absolute pixel boxes.

    Each line: ``class_id x_center y_center width height`` (normalized).
    """
    path = Path(path)
    if not path.exists():
        raise EvaluationError(f"Label file not found: {path}")
    height, width = int(image_shape[0]), int(image_shape[1])
    boxes: list[GroundTruthBox] = []
    for lineno, line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
        line = line.strip()
        if not line:
            continue
        parts = line.split()
        if len(parts) != 5:
            raise EvaluationError(f"{path}:{lineno}: expected 5 values, got {len(parts)}")
        try:
            cls = int(parts[0])
            xc, yc, w, h = (float(v) for v in parts[1:])
        except ValueError as exc:
            raise EvaluationError(f"{path}:{lineno}: non-numeric value") from exc
        boxes.append(
            GroundTruthBox(
                class_id=cls,
                x1=(xc - w / 2) * width,
                y1=(yc - h / 2) * height,
                x2=(xc + w / 2) * width,
                y2=(yc + h / 2) * height,
            )
        )
    return boxes


def evaluate_detections(
    detections: list[Detection],
    ground_truth: list[GroundTruthBox],
    iou_threshold: float = 0.5,
    class_aware: bool = True,
) -> dict:
    """Match detections to ground truth and compute precision/recall/F1.

    Matching is greedy: detections are processed in descending confidence
    order and each is matched to the unmatched ground-truth box with the
    highest IoU >= ``iou_threshold`` (and same class when ``class_aware``).
    This is the standard simple protocol used in detection benchmarks.
    """
    if not 0.0 < iou_threshold <= 1.0:
        raise EvaluationError("iou_threshold must be in (0, 1].")

    matched_gt: set[int] = set()
    tp = 0
    for det in sorted(detections, key=lambda d: d.confidence, reverse=True):
        best_iou, best_idx = 0.0, -1
        for idx, gt in enumerate(ground_truth):
            if idx in matched_gt:
                continue
            if class_aware and gt.class_id != det.class_id:
                continue
            overlap = iou((det.x1, det.y1, det.x2, det.y2), (gt.x1, gt.y1, gt.x2, gt.y2))
            if overlap > best_iou:
                best_iou, best_idx = overlap, idx
        if best_idx >= 0 and best_iou >= iou_threshold:
            matched_gt.add(best_idx)
            tp += 1

    fp = len(detections) - tp
    fn = len(ground_truth) - tp
    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1 = 2 * precision * recall / (precision + recall) if (precision + recall) > 0 else 0.0
    return {
        "iou_threshold": iou_threshold,
        "class_aware": class_aware,
        "true_positives": tp,
        "false_positives": fp,
        "false_negatives": fn,
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1": round(f1, 4),
    }
