#!/usr/bin/env python3
"""Generate the project documentation diagrams as PNG files.

Renders five diagrams that reflect the actual implementation in ``src/``:

    architecture.png       high-level processing pipeline
    workflow.png           runtime flow including the image/video decision
    use_case.png           actors and system use cases
    sequence.png           call sequence for one image analysis run
    component_diagram.png  modules, key classes and dependencies

Usage:
    python docs/generate_diagrams.py
"""

from __future__ import annotations

from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Ellipse, FancyArrowPatch, FancyBboxPatch

DOCS_DIR = Path(__file__).resolve().parent

BOX_FC = "#dbeafe"
BOX_EC = "#1e3a5f"
ALT_FC = "#dcfce7"
ALT_EC = "#14532d"
NOTE_FC = "#fef9c3"
NOTE_EC = "#854d0e"


def box(ax, x, y, w, h, text, fc=BOX_FC, ec=BOX_EC, fontsize=10, weight="normal"):
    ax.add_patch(
        FancyBboxPatch(
            (x - w / 2, y - h / 2), w, h,
            boxstyle="round,pad=0.02,rounding_size=0.06",
            facecolor=fc, edgecolor=ec, linewidth=1.4,
        )
    )
    ax.text(x, y, text, ha="center", va="center", fontsize=fontsize, weight=weight)


def arrow(ax, x1, y1, x2, y2, text=None, style="-|>", color="#334155", dashed=False):
    ax.add_patch(
        FancyArrowPatch(
            (x1, y1), (x2, y2),
            arrowstyle=style, mutation_scale=16,
            linewidth=1.4, color=color,
            linestyle="--" if dashed else "-",
        )
    )
    if text:
        ax.text((x1 + x2) / 2 + 0.25, (y1 + y2) / 2, text, fontsize=8.5,
                color="#475569", ha="left", va="center")


def new_axes(width, height, title, xmax=10):
    fig, ax = plt.subplots(figsize=(width, height))
    ax.set_xlim(0, xmax)
    ax.set_ylim(0, 10)
    ax.axis("off")
    ax.set_title(title, fontsize=13, weight="bold", pad=12)
    return fig, ax


def save(fig, name):
    path = DOCS_DIR / name
    fig.savefig(path, dpi=160, bbox_inches="tight")
    plt.close(fig)
    print(f"wrote {path}")


def architecture():
    fig, ax = new_axes(8.5, 10.5, "Smart Retail Shelf Monitoring — Architecture")
    xc = 4.4
    steps = [
        (9.5, "Input Image / Video", BOX_FC),
        (8.3, "Preprocessing\n(OpenCV decode/validate, YOLO letterbox + normalize)", BOX_FC),
        (7.1, "YOLO Object Detection\n(src/detector.py)", ALT_FC),
        (5.9, "Product Counting\n(src/counter.py)", BOX_FC),
        (4.7, "Shelf Analysis\n(src/shelf_analyzer.py)", BOX_FC),
        (3.5, "Visualization\n(src/visualizer.py)", BOX_FC),
        (2.3, "Report Generation\n(src/report_generator.py)", BOX_FC),
        (1.0, "Results\n(annotated media + JSON/CSV)", NOTE_FC),
    ]
    for y, text, fc in steps:
        box(ax, xc, y, 5.6, 0.85, text, fc=fc)
    for (y1, _, _), (y2, _, _) in zip(steps, steps[1:]):
        arrow(ax, xc, y1 - 0.45, xc, y2 + 0.45)

    # Video-only tracking branch feeding counting and analysis.
    box(ax, 8.6, 6.5, 2.4, 1.0, "Tracking\n(video only)\nByteTrack\n(src/tracker.py)", fc=ALT_FC, ec=ALT_EC, fontsize=9)
    arrow(ax, 6.6, 7.1, 7.6, 6.8)
    arrow(ax, 8.2, 5.95, 7.25, 5.9)
    ax.text(8.75, 5.55, "unique track IDs", fontsize=8.5, color="#475569", ha="center")
    save(fig, "architecture.png")


def workflow():
    fig, ax = new_axes(10.5, 10.5, "Workflow")
    box(ax, 5, 9.6, 3.6, 0.7, "CLI start: python main.py --input ...")
    box(ax, 5, 8.6, 4.2, 0.7, "Load config.yaml + validate arguments")
    box(ax, 5, 7.6, 3.4, 0.8, "Input file exists?\nFormat supported?", fc=NOTE_FC, ec=NOTE_EC)
    box(ax, 8.7, 7.6, 2.1, 0.7, "Print error,\nexit code 1", fc="#fee2e2", ec="#7f1d1d", fontsize=9)
    box(ax, 5, 6.5, 2.8, 0.8, "Mode?\n(image / video)", fc=NOTE_FC, ec=NOTE_EC)

    # Image branch (left)
    box(ax, 2.4, 5.3, 3.4, 0.7, "YOLO detection on image", fc=ALT_FC, ec=ALT_EC)
    box(ax, 2.4, 4.3, 3.4, 0.7, "Count products per class")
    # Video branch (right)
    box(ax, 7.6, 5.3, 3.6, 0.7, "YOLO + ByteTrack per frame", fc=ALT_FC, ec=ALT_EC)
    box(ax, 7.6, 4.3, 3.6, 0.7, "Count unique track IDs")

    box(ax, 5, 3.2, 4.6, 0.7, "Shelf analysis: occupancy, low-stock grid")
    box(ax, 5, 2.2, 4.6, 0.7, "Annotate output (boxes, IDs, stats panel)")
    box(ax, 5, 1.2, 4.6, 0.7, "Write results/: media + JSON + CSV")
    box(ax, 5, 0.3, 3.0, 0.5, "Print summary, exit 0", fc=NOTE_FC, ec=NOTE_EC, fontsize=9)

    arrow(ax, 5, 9.25, 5, 8.95)
    arrow(ax, 5, 8.25, 5, 8.0)
    arrow(ax, 6.7, 7.6, 7.6, 7.6, text="no")
    arrow(ax, 5, 7.2, 5, 6.9, text="yes")
    arrow(ax, 3.9, 6.4, 2.4, 5.65, text="image")
    arrow(ax, 6.1, 6.4, 7.6, 5.65, text="video")
    arrow(ax, 2.4, 4.95, 2.4, 4.65)
    arrow(ax, 7.6, 4.95, 7.6, 4.65)
    arrow(ax, 2.4, 3.95, 4.2, 3.55)
    arrow(ax, 7.6, 3.95, 5.8, 3.55)
    arrow(ax, 5, 2.85, 5, 2.55)
    arrow(ax, 5, 1.85, 5, 1.55)
    arrow(ax, 5, 0.85, 5, 0.55)
    save(fig, "workflow.png")


def use_case():
    fig, ax = new_axes(10.5, 8.5, "Use Case Diagram")
    # System boundary
    ax.add_patch(
        FancyBboxPatch((3.1, 0.6), 6.5, 8.6, boxstyle="round,pad=0.02",
                       facecolor="#f8fafc", edgecolor="#94a3b8", linewidth=1.2)
    )
    ax.text(6.35, 8.9, "Smart Retail Shelf Monitoring System",
            fontsize=10, weight="bold", ha="center")

    def actor(x, y, label):
        ax.add_patch(plt.Circle((x, y + 0.45), 0.18, fc="none", ec="#0f172a", lw=1.4))
        ax.plot([x, x], [y + 0.27, y - 0.15], color="#0f172a", lw=1.4)
        ax.plot([x - 0.25, x + 0.25], [y + 0.1, y + 0.1], color="#0f172a", lw=1.4)
        ax.plot([x, x - 0.2], [y - 0.15, y - 0.5], color="#0f172a", lw=1.4)
        ax.plot([x, x + 0.2], [y - 0.15, y - 0.5], color="#0f172a", lw=1.4)
        ax.text(x, y - 0.85, label, ha="center", fontsize=9.5, weight="bold")

    def usecase(x, y, text):
        ax.add_patch(Ellipse((x, y), 3.6, 0.95, facecolor=BOX_FC, edgecolor=BOX_EC, lw=1.3))
        ax.text(x, y, text, ha="center", va="center", fontsize=9)

    actor(1.3, 6.8, "Store Manager /\nInventory Staff")
    actor(1.3, 2.6, "Retail Analyst")

    cases = [
        (6.35, 7.9, "Analyze shelf image"),
        (6.35, 6.6, "Analyze shelf video\n(with tracking)"),
        (6.35, 5.3, "View annotated\nimage / video"),
        (6.35, 4.0, "Read JSON / CSV report\n(counts, occupancy)"),
        (6.35, 2.7, "Configure model &\nthresholds (config.yaml)"),
        (6.35, 1.4, "Evaluate accuracy\nvs. labels (--labels)"),
    ]
    for x, y, text in cases:
        usecase(x, y, text)

    for y in (7.9, 6.6, 5.3, 4.0):
        arrow(ax, 1.95, 6.8, 4.5, y, style="-")
    for y in (4.0, 2.7, 1.4):
        arrow(ax, 1.95, 2.6, 4.5, y, style="-")
    save(fig, "use_case.png")


def sequence():
    fig, ax = new_axes(12, 8.5, "Sequence Diagram — image analysis run", xmax=11.6)
    actors = [
        ("User (CLI)", 0.8),
        ("main.py", 2.5),
        ("ProductDetector", 4.3),
        ("ProductCounter", 6.0),
        ("ShelfAnalyzer", 7.6),
        ("Visualizer", 9.0),
        ("ReportGenerator", 10.6),
    ]
    for name, x in actors:
        box(ax, x, 9.5, 1.5, 0.55, name, fontsize=8.5, weight="bold")
        ax.plot([x, x], [0.4, 9.2], color="#94a3b8", lw=1, linestyle="--")

    def msg(y, x1, x2, text, dashed=False):
        arrow(ax, x1, y, x2, y, style="-|>", dashed=dashed)
        ax.text((x1 + x2) / 2, y + 0.13, text, fontsize=8, ha="center", color="#0f172a")

    msg(8.6, 0.8, 2.5, "python main.py --input shelf.jpg")
    msg(8.0, 2.5, 4.3, "detect_image(path)")
    msg(7.4, 4.3, 2.5, "image, detections[]", dashed=True)
    msg(6.8, 2.5, 6.0, "count(detections)")
    msg(6.2, 6.0, 2.5, "{total, by_class}", dashed=True)
    msg(5.6, 2.5, 7.6, "analyze(shape, detections)")
    msg(5.0, 7.6, 2.5, "ShelfAnalysis", dashed=True)
    msg(4.4, 2.5, 9.0, "annotate(image, detections, analysis)")
    msg(3.8, 9.0, 2.5, "annotated image", dashed=True)
    msg(3.2, 2.5, 9.0, "save_image(results/...)")
    msg(2.6, 2.5, 10.6, "build_report + save_json/save_csv")
    msg(2.0, 10.6, 2.5, "report paths", dashed=True)
    msg(1.2, 2.5, 0.8, "terminal summary + exit 0", dashed=True)
    ax.text(6.0, 0.55, "Video mode differs only in step 2: ProductTracker.track_video() "
                       "yields per-frame detections with track IDs.",
            fontsize=8.5, ha="center", style="italic", color="#475569")
    save(fig, "sequence.png")


def component_diagram():
    fig, ax = new_axes(11.5, 8.5, "Component / Class Diagram", xmax=10.4)

    comps = {
        "main": (5.4, 9.0, "main.py\n— argparse CLI\n— load_config()\n— process_image() / process_video()"),
        "detector": (2.2, 6.6, "src/detector.py\nProductDetector\nDetection (dataclass)\nparse_detections()\nread_image()"),
        "tracker": (5.4, 6.6, "src/tracker.py\nProductTracker\nFrameResult\nByteTrack via\nmodel.track(persist=True)"),
        "counter": (8.6, 6.6, "src/counter.py\nProductCounter\ncount()\ncount_unique_tracks()"),
        "analyzer": (2.2, 3.9, "src/shelf_analyzer.py\nShelfAnalyzer\nShelfAnalysis, GridCell\nbuild_occupancy_mask()"),
        "visualizer": (5.4, 3.9, "src/visualizer.py\nVisualizer\nannotate()\nsave_image()\ncreate_video_writer()"),
        "report": (8.6, 3.9, "src/report_generator.py\nReportGenerator\nsave_json()\nsave_csv_summary()\nsave_detections_csv()"),
        "evaluator": (2.2, 1.4, "src/evaluator.py\nevaluate_detections()\nload_yolo_labels()\niou()"),
        "config": (8.6, 1.4, "config/config.yaml\nmodel / shelf /\nvideo / output settings"),
    }
    for key, (x, y, text) in comps.items():
        fc = NOTE_FC if key == "config" else (ALT_FC if key in ("detector", "tracker") else BOX_FC)
        ec = NOTE_EC if key == "config" else (ALT_EC if key in ("detector", "tracker") else BOX_EC)
        box(ax, x, y, 2.9, 1.7 if key != "main" else 1.3, text, fc=fc, ec=ec, fontsize=8.2)

    deps = [
        ("main", "detector"), ("main", "tracker"), ("main", "counter"),
        ("main", "analyzer"), ("main", "visualizer"), ("main", "report"),
        ("main", "evaluator"), ("main", "config"),
        ("tracker", "detector"), ("tracker", "counter"),
    ]
    for a, b in deps:
        xa, ya, _ = comps[a]
        xb, yb, _ = comps[b]
        # Shorten arrows so they start/end at box borders, approximately.
        dx, dy = xb - xa, yb - ya
        dist = max(0.001, (dx ** 2 + dy ** 2) ** 0.5)
        pad_a = 0.9 if a == "main" else 1.0
        pad_b = 1.0
        arrow(
            ax,
            xa + dx / dist * pad_a, ya + dy / dist * pad_a,
            xb - dx / dist * pad_b, yb - dy / dist * pad_b,
            style="-|>",
        )
    ax.text(5.4, 0.25, "Arrows mean 'uses/imports'.", fontsize=9,
            ha="center", style="italic", color="#475569")
    save(fig, "component_diagram.png")


if __name__ == "__main__":
    architecture()
    workflow()
    use_case()
    sequence()
    component_diagram()
    print("All diagrams generated in", DOCS_DIR)
