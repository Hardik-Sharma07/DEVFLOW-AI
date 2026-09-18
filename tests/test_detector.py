"""Unit tests for detection result parsing and input validation.

These tests exercise the pure-Python parsing/validation logic and do NOT
load a YOLO model, so they run fast and offline.
"""

import numpy as np
import pytest

from src.detector import (
    Detection,
    DetectorError,
    parse_detections,
    read_image,
    validate_confidence,
)

CLASS_NAMES = {0: "bottle", 1: "cup", 2: "bowl"}


def make_raw(n=3):
    boxes = [[10 * i, 20 * i, 10 * i + 50, 20 * i + 80] for i in range(n)]
    confs = [0.9, 0.6, 0.3][:n]
    classes = [0, 1, 0][:n]
    return boxes, confs, classes


class TestValidateConfidence:
    def test_valid_value_passes(self):
        assert validate_confidence(0.5) == 0.5

    @pytest.mark.parametrize("bad", [0.0, 1.0, -0.2, 1.5])
    def test_out_of_range_raises(self, bad):
        with pytest.raises(DetectorError):
            validate_confidence(bad)

    @pytest.mark.parametrize("bad", ["high", None])
    def test_non_numeric_raises(self, bad):
        with pytest.raises(DetectorError):
            validate_confidence(bad)


class TestParseDetections:
    def test_parses_all_fields(self):
        boxes, confs, classes = make_raw(1)
        dets = parse_detections(boxes, confs, classes, CLASS_NAMES, min_confidence=0.5)
        assert len(dets) == 1
        det = dets[0]
        assert det.class_name == "bottle"
        assert det.class_id == 0
        assert det.confidence == pytest.approx(0.9)
        assert det.bbox == (0, 0, 50, 80)
        assert det.track_id is None

    def test_filters_below_confidence_threshold(self):
        boxes, confs, classes = make_raw(3)
        dets = parse_detections(boxes, confs, classes, CLASS_NAMES, min_confidence=0.5)
        # The 0.3-confidence detection must be dropped.
        assert len(dets) == 2
        assert all(d.confidence >= 0.5 for d in dets)

    def test_sorted_by_descending_confidence(self):
        boxes, confs, classes = make_raw(3)
        dets = parse_detections(boxes, confs, classes, CLASS_NAMES, min_confidence=0.1)
        assert [d.confidence for d in dets] == sorted(confs, reverse=True)

    def test_track_ids_are_attached(self):
        boxes, confs, classes = make_raw(2)
        dets = parse_detections(
            boxes, confs, classes, CLASS_NAMES, min_confidence=0.1, track_ids=[7, None]
        )
        by_conf = {d.confidence: d.track_id for d in dets}
        assert by_conf[pytest.approx(0.9)] == 7
        assert by_conf[pytest.approx(0.6)] is None

    def test_unknown_class_id_gets_placeholder_name(self):
        dets = parse_detections([[0, 0, 10, 10]], [0.8], [99], CLASS_NAMES, 0.5)
        assert dets[0].class_name == "class_99"

    def test_mismatched_lengths_raise(self):
        with pytest.raises(DetectorError):
            parse_detections([[0, 0, 1, 1]], [0.9, 0.8], [0], CLASS_NAMES, 0.5)

    def test_accepts_numpy_arrays(self):
        boxes = np.array([[0.0, 0.0, 10.0, 10.0]])
        dets = parse_detections(boxes, np.array([0.8]), np.array([1]), CLASS_NAMES, 0.5)
        assert dets[0].class_name == "cup"


class TestDetectionProperties:
    def test_geometry_helpers(self):
        det = Detection(10, 20, 40, 100, 0.9, 0, "bottle")
        assert det.width == 30
        assert det.height == 80
        assert det.area == 2400
        assert det.center == (25.0, 60.0)

    def test_to_dict_is_json_friendly(self):
        det = Detection(1, 2, 3, 4, 0.87654, 0, "bottle", track_id=5)
        data = det.to_dict()
        assert data["class_name"] == "bottle"
        assert data["confidence"] == 0.8765
        assert data["track_id"] == 5
        assert data["bbox_xyxy"] == [1.0, 2.0, 3.0, 4.0]


class TestReadImage:
    def test_missing_file_raises(self, tmp_path):
        with pytest.raises(DetectorError, match="not found"):
            read_image(tmp_path / "nope.jpg")

    def test_unsupported_extension_raises(self, tmp_path):
        bad = tmp_path / "input.txt"
        bad.write_text("not an image")
        with pytest.raises(DetectorError, match="Unsupported image format"):
            read_image(bad)

    def test_corrupted_image_raises(self, tmp_path):
        bad = tmp_path / "broken.jpg"
        bad.write_bytes(b"\x00\x01\x02 definitely not a jpeg")
        with pytest.raises(DetectorError, match="decode"):
            read_image(bad)

    def test_valid_image_is_read(self, tmp_path):
        import cv2

        path = tmp_path / "ok.png"
        cv2.imwrite(str(path), np.full((20, 30, 3), 128, dtype=np.uint8))
        image = read_image(path)
        assert image.shape == (20, 30, 3)
