#!/usr/bin/env python3
"""Smart Retail Shelf Monitoring System — command-line entry point.

Analyzes retail shelf images and videos: detects products with YOLO,
counts them, estimates shelf occupancy, flags potentially low-stock
regions, and writes annotated media plus JSON/CSV reports.

Examples:
    python main.py --input data/sample_images/shelf_1.jpg
    python main.py --input data/sample_videos/shelf_pan.mp4 --mode video
    python main.py --input data/sample_images/shelf_1.jpg --confidence 0.4
    python main.py --input data/sample_images/shelf_1.jpg --model yolo11s.pt
"""

from __future__ import annotations

import argparse
import logging
import sys
import time
from pathlib import Path

from src.detector import (
    SUPPORTED_IMAGE_EXTENSIONS,
    DetectorError,
    ProductDetector,
    validate_confidence,
)
from src.counter import ProductCounter
from src.evaluator import EvaluationError, evaluate_detections, load_yolo_labels
from src.report_generator import ReportError, ReportGenerator
from src.shelf_analyzer import ShelfAnalysisError, ShelfAnalyzer
from src.tracker import SUPPORTED_VIDEO_EXTENSIONS, ProductTracker
from src.visualizer import Visualizer, VisualizerError

logger = logging.getLogger("shelf_monitor")

PROJECT_ROOT = Path(__file__).resolve().parent
DEFAULT_CONFIG_PATH = PROJECT_ROOT / "config" / "config.yaml"

DEFAULT_CONFIG: dict = {
    "model": {"path": "yolo11n.pt", "confidence": 0.5, "iou": 0.45, "device": "cpu"},
    "shelf": {"grid_rows": 3, "grid_cols": 4, "low_stock_threshold": 0.15},
    "video": {"tracker": "bytetrack.yaml", "frame_stride": 1},
    "output": {"dir": "results", "embed_detections_in_json": True},
    "logging": {"level": "INFO"},
}


class AppError(Exception):
    """Top-level user-facing error."""


def load_config(path: Path) -> dict:
    """Load YAML configuration, falling back to safe defaults.

    A missing config file is not fatal (defaults are used with a warning),
    but an unreadable/invalid one is reported clearly.
    """
    import copy

    config = copy.deepcopy(DEFAULT_CONFIG)
    if not path.exists():
        logger.warning("Config file not found (%s); using built-in defaults.", path)
        return config
    try:
        import yaml

        loaded = yaml.safe_load(path.read_text(encoding="utf-8"))
    except Exception as exc:
        raise AppError(f"Could not read config file {path}: {exc}") from exc
    if loaded is None:
        return config
    if not isinstance(loaded, dict):
        raise AppError(f"Config file {path} must contain a YAML mapping.")
    for section, values in loaded.items():
        if isinstance(values, dict) and isinstance(config.get(section), dict):
            config[section].update(values)
        else:
            config[section] = values
    return config


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="main.py",
        description="Smart Retail Shelf Monitoring System — "
        "detect, count and analyze products on retail shelves.",
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )
    parser.add_argument("--input", required=True, help="Path to input image or video.")
    parser.add_argument("--output", default=None, help="Output directory (default: from config).")
    parser.add_argument(
        "--mode",
        choices=["auto", "image", "video"],
        default="auto",
        help="Processing mode; 'auto' infers it from the file extension.",
    )
    parser.add_argument(
        "--confidence", type=float, default=None,
        help="Detection confidence threshold in (0, 1) (default: from config).",
    )
    parser.add_argument(
        "--model", default=None,
        help="YOLO model path or official name (default: from config).",
    )
    parser.add_argument(
        "--save-report", action=argparse.BooleanOptionalAction, default=True,
        help="Save JSON/CSV reports (use --no-save-report to disable).",
    )
    parser.add_argument(
        "--labels", default=None,
        help="Optional YOLO-format ground-truth label file (image mode) "
        "to compute precision/recall/F1.",
    )
    parser.add_argument(
        "--show-grid", action="store_true",
        help="Also draw the shelf analysis grid on the output.",
    )
    parser.add_argument(
        "--config", default=str(DEFAULT_CONFIG_PATH), help="Path to config.yaml.",
    )
    return parser


def resolve_mode(input_path: Path, mode: str) -> str:
    """Determine image/video mode, validating the file extension."""
    suffix = input_path.suffix.lower()
    if mode == "auto":
        if suffix in SUPPORTED_IMAGE_EXTENSIONS:
            return "image"
        if suffix in SUPPORTED_VIDEO_EXTENSIONS:
            return "video"
        raise AppError(
            f"Cannot infer mode for '{suffix}'. Supported images: "
            f"{', '.join(sorted(SUPPORTED_IMAGE_EXTENSIONS))}; videos: "
            f"{', '.join(sorted(SUPPORTED_VIDEO_EXTENSIONS))}"
        )
    return mode


def print_banner(input_path: Path, model: str, confidence: float, mode: str) -> None:
    print("=" * 44)
    print(" SMART RETAIL SHELF MONITORING SYSTEM")
    print("=" * 44)
    print(f"Input:      {input_path}")
    print(f"Mode:       {mode}")
    print(f"Model:      {model}")
    print(f"Confidence: {confidence:.2f}")
    print()


def process_image(
    args: argparse.Namespace,
    config: dict,
    detector: ProductDetector,
    analyzer: ShelfAnalyzer,
    output_dir: Path,
) -> list[Path]:
    """Run the full single-image pipeline. Returns the files written."""
    print("Processing image...")
    start = time.perf_counter()
    image, detections = detector.detect_image(args.input)
    detect_seconds = time.perf_counter() - start

    counts = ProductCounter.count(detections)
    analysis = analyzer.analyze(image.shape, detections)

    if not detections:
        print("\nNo products were detected at this confidence threshold.")
        print("Try lowering --confidence or using a different model.\n")

    evaluation = None
    if args.labels:
        ground_truth = load_yolo_labels(args.labels, image.shape)
        evaluation = evaluate_detections(detections, ground_truth)

    stats_lines = [
        f"Products: {counts['total']}",
        f"Occupancy: {analysis.occupancy_pct:.1f}%",
        f"Low-stock regions: {len(analysis.low_stock_cells)}",
    ]
    visualizer = Visualizer(show_grid=args.show_grid)
    annotated = visualizer.annotate(image, detections, analysis, stats_lines)

    stem = Path(args.input).stem
    written: list[Path] = [
        visualizer.save_image(annotated, output_dir / f"{stem}_annotated.jpg")
    ]

    if args.save_report:
        report = ReportGenerator.build_report(
            input_path=args.input,
            mode="image",
            model_name=detector.model_path,
            confidence=detector.confidence,
            counts=counts,
            analysis=analysis.to_dict(),
            processing={"detection_seconds": round(detect_seconds, 3)},
            detections=detections if config["output"].get("embed_detections_in_json", True) else None,
        )
        if evaluation is not None:
            report["evaluation"] = evaluation
        written.append(ReportGenerator.save_json(report, output_dir / f"{stem}_report.json"))
        written.append(ReportGenerator.save_csv_summary(report, output_dir / f"{stem}_report.csv"))
        written.append(
            ReportGenerator.save_detections_csv(detections, output_dir / f"{stem}_detections.csv")
        )

    print(ProductCounter.format_counts(counts))
    print(f"Shelf occupancy (visual): {analysis.occupancy_pct:.1f}%")
    print(f"Empty area (visual): {analysis.empty_area_pct:.1f}%")
    print(f"Potential low-stock regions: {len(analysis.low_stock_cells)}")
    print(f"Detection time: {detect_seconds:.2f}s")
    if evaluation is not None:
        print(
            f"Evaluation vs labels: precision={evaluation['precision']:.3f} "
            f"recall={evaluation['recall']:.3f} f1={evaluation['f1']:.3f}"
        )
    return written


def process_video(
    args: argparse.Namespace,
    config: dict,
    detector: ProductDetector,
    analyzer: ShelfAnalyzer,
    output_dir: Path,
) -> list[Path]:
    """Run the full video pipeline with tracking. Returns the files written."""
    tracker = ProductTracker(
        detector,
        tracker_config=config["video"].get("tracker", "bytetrack.yaml"),
        frame_stride=int(config["video"].get("frame_stride", 1)),
    )
    _, info = ProductTracker.open_video(args.input)

    stem = Path(args.input).stem
    visualizer = Visualizer(show_grid=args.show_grid)
    out_video_path = output_dir / f"{stem}_annotated.mp4"
    writer = visualizer.create_video_writer(out_video_path, info.width, info.height, info.fps)

    print(f"Processing video ({info.frame_count} frames @ {info.fps:.1f} FPS)...")
    occupancy_values: list[float] = []
    processed_frames = 0
    last_analysis = None
    start = time.perf_counter()
    try:
        for frame_result in tracker.track_video(args.input):
            analysis = analyzer.analyze(frame_result.frame.shape, frame_result.detections)
            occupancy_values.append(analysis.occupancy_pct)
            last_analysis = analysis

            unique = tracker.unique_object_summary()
            stats_lines = [
                f"Frame: {frame_result.frame_index}",
                f"Products in frame: {len(frame_result.detections)}",
                f"Unique products so far: {unique['total']}",
                f"Occupancy: {analysis.occupancy_pct:.1f}%",
            ]
            annotated = visualizer.annotate(
                frame_result.frame, frame_result.detections, analysis, stats_lines
            )
            writer.write(annotated)
            processed_frames += 1
            if processed_frames % 25 == 0:
                print(f"  processed {processed_frames} frames...")
    finally:
        writer.release()
    elapsed = time.perf_counter() - start

    unique = tracker.unique_object_summary()
    avg_occupancy = sum(occupancy_values) / len(occupancy_values) if occupancy_values else 0.0
    processing_fps = processed_frames / elapsed if elapsed > 0 else 0.0

    written: list[Path] = [out_video_path]
    if args.save_report:
        analysis_dict = last_analysis.to_dict() if last_analysis else None
        if analysis_dict is not None:
            analysis_dict["average_occupancy_pct"] = round(avg_occupancy, 1)
        report = ReportGenerator.build_report(
            input_path=args.input,
            mode="video",
            model_name=detector.model_path,
            confidence=detector.confidence,
            counts=unique,
            analysis=analysis_dict,
            processing={
                "frames_processed": processed_frames,
                "elapsed_seconds": round(elapsed, 2),
                "processing_fps": round(processing_fps, 2),
                "source_fps": round(info.fps, 2),
            },
        )
        written.append(ReportGenerator.save_json(report, output_dir / f"{stem}_report.json"))
        written.append(ReportGenerator.save_csv_summary(report, output_dir / f"{stem}_report.csv"))

    print()
    print(f"Frames processed: {processed_frames}")
    print(f"Unique products observed (tracked): {unique['total']}")
    if unique["by_class"]:
        for name, num in unique["by_class"].items():
            print(f"  {name}: {num}")
    print(f"Average shelf occupancy (visual): {avg_occupancy:.1f}%")
    print(f"Processing speed: {processing_fps:.2f} FPS ({elapsed:.1f}s total)")
    return written


def run(argv: list[str] | None = None) -> int:
    args = build_arg_parser().parse_args(argv)

    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    config = load_config(Path(args.config))
    logging.getLogger().setLevel(
        getattr(logging, str(config["logging"].get("level", "INFO")).upper(), logging.INFO)
    )

    input_path = Path(args.input)
    if not input_path.exists():
        raise AppError(f"Input file not found: {input_path}")
    mode = resolve_mode(input_path, args.mode)

    model_path = args.model or config["model"].get("path", "yolo11n.pt")
    confidence = validate_confidence(
        args.confidence if args.confidence is not None else config["model"].get("confidence", 0.5)
    )
    output_dir = Path(args.output or config["output"].get("dir", "results"))
    output_dir.mkdir(parents=True, exist_ok=True)

    print_banner(input_path, model_path, confidence, mode)

    detector = ProductDetector(
        model_path=model_path,
        confidence=confidence,
        device=config["model"].get("device", "cpu"),
        iou=float(config["model"].get("iou", 0.45)),
    )
    analyzer = ShelfAnalyzer(
        grid_rows=int(config["shelf"].get("grid_rows", 3)),
        grid_cols=int(config["shelf"].get("grid_cols", 4)),
        low_stock_threshold=float(config["shelf"].get("low_stock_threshold", 0.15)),
    )

    if mode == "image":
        written = process_image(args, config, detector, analyzer, output_dir)
    else:
        if args.labels:
            raise AppError("--labels evaluation is only supported in image mode.")
        written = process_video(args, config, detector, analyzer, output_dir)

    print("\nResults saved to:")
    for path in written:
        print(f"  {path}")
    return 0


def main() -> int:
    try:
        return run()
    except (
        AppError,
        DetectorError,
        ShelfAnalysisError,
        VisualizerError,
        ReportError,
        EvaluationError,
    ) as exc:
        sys.stdout.flush()  # keep message ordering sane when output is piped
        print(f"\nError: {exc}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("\nInterrupted by user.", file=sys.stderr)
        return 130


if __name__ == "__main__":
    sys.exit(main())
