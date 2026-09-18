"""Unit tests for product counting (single image and unique-track video counts)."""

from src.counter import ProductCounter
from src.detector import Detection


def det(class_name="bottle", class_id=0, conf=0.9, track_id=None):
    return Detection(0, 0, 10, 10, conf, class_id, class_name, track_id=track_id)


class TestCount:
    def test_empty_list(self):
        counts = ProductCounter.count([])
        assert counts == {"total": 0, "by_class": {}}

    def test_total_and_by_class(self):
        detections = [det("bottle"), det("bottle"), det("cup", class_id=1)]
        counts = ProductCounter.count(detections)
        assert counts["total"] == 3
        assert counts["by_class"] == {"bottle": 2, "cup": 1}

    def test_by_class_sorted_by_count_desc(self):
        detections = [det("cup", 1), det("cup", 1), det("cup", 1), det("bottle", 0)]
        counts = ProductCounter.count(detections)
        assert list(counts["by_class"]) == ["cup", "bottle"]


class TestCountUniqueTracks:
    def test_same_track_id_counted_once(self):
        # The same physical bottle (track 1) seen in 50 frames must count as 1.
        detections = [det(track_id=1) for _ in range(50)] + [det(track_id=2)]
        counts = ProductCounter.count_unique_tracks(detections)
        assert counts["total"] == 2
        assert counts["by_class"] == {"bottle": 2}
        assert counts["track_ids"] == [1, 2]

    def test_untracked_detections_are_skipped(self):
        detections = [det(track_id=None), det(track_id=3)]
        counts = ProductCounter.count_unique_tracks(detections)
        assert counts["total"] == 1

    def test_class_assigned_from_first_observation(self):
        # Track 5 flickers from bottle to cup; it stays a bottle.
        detections = [det("bottle", 0, track_id=5), det("cup", 1, track_id=5)]
        counts = ProductCounter.count_unique_tracks(detections)
        assert counts["by_class"] == {"bottle": 1}

    def test_empty_input(self):
        counts = ProductCounter.count_unique_tracks([])
        assert counts["total"] == 0


class TestFormatCounts:
    def test_readable_output(self):
        text = ProductCounter.format_counts({"total": 2, "by_class": {"bottle": 2}})
        assert "Total products: 2" in text
        assert "bottle: 2" in text
