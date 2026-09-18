"""Unit tests for JSON/CSV report generation."""

import json

import pandas as pd

from src.detector import Detection
from src.report_generator import ReportGenerator


def sample_report():
    return ReportGenerator.build_report(
        input_path="data/sample_images/shelf_1.jpg",
        mode="image",
        model_name="yolo11n.pt",
        confidence=0.5,
        counts={"total": 3, "by_class": {"bottle": 2, "cup": 1}},
        analysis={
            "shelf_occupancy_pct": 61.3,
            "empty_area_pct": 38.7,
            "density_per_megapixel": 4.2,
            "low_stock_regions": [],
        },
        processing={"detection_seconds": 0.42},
        detections=[Detection(0, 0, 10, 10, 0.9, 0, "bottle")],
    )


class TestBuildReport:
    def test_required_fields_present(self):
        report = sample_report()
        assert report["total_products"] == 3
        assert report["classes"] == {"bottle": 2, "cup": 1}
        assert report["shelf_occupancy"] == 61.3
        assert report["mode"] == "image"
        assert len(report["detections"]) == 1


class TestSaveJson:
    def test_written_file_is_valid_json(self, tmp_path):
        path = ReportGenerator.save_json(sample_report(), tmp_path / "report.json")
        loaded = json.loads(path.read_text())
        assert loaded["total_products"] == 3

    def test_creates_missing_directories(self, tmp_path):
        path = ReportGenerator.save_json(sample_report(), tmp_path / "a" / "b" / "r.json")
        assert path.exists()


class TestSaveCsv:
    def test_summary_contains_key_metrics(self, tmp_path):
        path = ReportGenerator.save_csv_summary(sample_report(), tmp_path / "report.csv")
        df = pd.read_csv(path)
        metrics = dict(zip(df["metric"], df["value"]))
        assert float(metrics["total_products"]) == 3
        assert float(metrics["shelf_occupancy_pct"]) == 61.3
        assert float(metrics["count_bottle"]) == 2

    def test_detections_csv(self, tmp_path):
        dets = [
            Detection(0, 0, 10, 10, 0.9, 0, "bottle", track_id=4),
            Detection(5, 5, 20, 20, 0.7, 1, "cup"),
        ]
        path = ReportGenerator.save_detections_csv(dets, tmp_path / "det.csv")
        df = pd.read_csv(path)
        assert len(df) == 2
        assert set(df["class_name"]) == {"bottle", "cup"}
        assert df.iloc[0]["track_id"] == 4
