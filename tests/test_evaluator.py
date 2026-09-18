"""Unit tests for the precision/recall evaluation module."""

import pytest

from src.detector import Detection
from src.evaluator import (
    EvaluationError,
    GroundTruthBox,
    evaluate_detections,
    iou,
    load_yolo_labels,
)


def det(x1, y1, x2, y2, conf=0.9, class_id=0):
    return Detection(x1, y1, x2, y2, conf, class_id, f"class_{class_id}")


class TestIoU:
    def test_identical_boxes(self):
        assert iou((0, 0, 10, 10), (0, 0, 10, 10)) == pytest.approx(1.0)

    def test_disjoint_boxes(self):
        assert iou((0, 0, 10, 10), (20, 20, 30, 30)) == 0.0

    def test_half_overlap(self):
        # Boxes of equal area overlapping half of each: IoU = 1/3.
        assert iou((0, 0, 10, 10), (5, 0, 15, 10)) == pytest.approx(1 / 3)


class TestEvaluateDetections:
    def test_perfect_detections(self):
        gt = [GroundTruthBox(0, 0, 0, 10, 10), GroundTruthBox(0, 20, 20, 30, 30)]
        dets = [det(0, 0, 10, 10), det(20, 20, 30, 30)]
        result = evaluate_detections(dets, gt)
        assert result["precision"] == 1.0
        assert result["recall"] == 1.0
        assert result["f1"] == 1.0

    def test_missed_object_lowers_recall(self):
        gt = [GroundTruthBox(0, 0, 0, 10, 10), GroundTruthBox(0, 20, 20, 30, 30)]
        result = evaluate_detections([det(0, 0, 10, 10)], gt)
        assert result["true_positives"] == 1
        assert result["false_negatives"] == 1
        assert result["recall"] == 0.5
        assert result["precision"] == 1.0

    def test_false_positive_lowers_precision(self):
        gt = [GroundTruthBox(0, 0, 0, 10, 10)]
        dets = [det(0, 0, 10, 10), det(50, 50, 60, 60)]
        result = evaluate_detections(dets, gt)
        assert result["false_positives"] == 1
        assert result["precision"] == 0.5

    def test_class_mismatch_is_not_a_match(self):
        gt = [GroundTruthBox(1, 0, 0, 10, 10)]
        result = evaluate_detections([det(0, 0, 10, 10, class_id=0)], gt)
        assert result["true_positives"] == 0

    def test_one_gt_box_matched_only_once(self):
        gt = [GroundTruthBox(0, 0, 0, 10, 10)]
        dets = [det(0, 0, 10, 10, conf=0.9), det(1, 1, 10, 10, conf=0.8)]
        result = evaluate_detections(dets, gt)
        assert result["true_positives"] == 1
        assert result["false_positives"] == 1

    def test_no_detections_no_gt(self):
        result = evaluate_detections([], [])
        assert result["precision"] == 0.0
        assert result["recall"] == 0.0

    def test_invalid_iou_threshold(self):
        with pytest.raises(EvaluationError):
            evaluate_detections([], [], iou_threshold=0.0)


class TestLoadYoloLabels:
    def test_parses_normalized_labels(self, tmp_path):
        labels = tmp_path / "img.txt"
        # Centered box covering the middle 50% of a 100x200 (h x w) image.
        labels.write_text("0 0.5 0.5 0.5 0.5\n")
        boxes = load_yolo_labels(labels, (100, 200))
        assert len(boxes) == 1
        box = boxes[0]
        assert (box.x1, box.y1, box.x2, box.y2) == (50.0, 25.0, 150.0, 75.0)

    def test_missing_file_raises(self, tmp_path):
        with pytest.raises(EvaluationError, match="not found"):
            load_yolo_labels(tmp_path / "nope.txt", (100, 100))

    def test_malformed_line_raises(self, tmp_path):
        labels = tmp_path / "bad.txt"
        labels.write_text("0 0.5 0.5\n")
        with pytest.raises(EvaluationError, match="expected 5"):
            load_yolo_labels(labels, (100, 100))
