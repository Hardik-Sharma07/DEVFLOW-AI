# Smart Retail Shelf Monitoring System

A command-line Computer Vision system that analyzes retail shelf images
and videos: it detects products with YOLO, counts them, estimates visual
shelf occupancy, highlights potentially empty/low-stock shelf regions,
tracks products across video frames, and produces annotated media plus
JSON/CSV reports.

Developed as a university Computer Vision course project.

## Project Overview

Given a photo or video of a retail shelf, the system answers three
questions:

1. **What is on the shelf?** — object detection + per-class counting
2. **How full does the shelf look?** — occupancy and empty-area estimation
3. **Where does it look empty?** — grid-based low-stock region detection

For video, a multi-object tracker maintains product identities across
frames so each physical product is counted exactly once.

> **Important:** the system measures *visual shelf availability* (what the
> camera can see). It does **not** know actual inventory levels — a fully
> faced front row can hide an empty shelf behind it. Combining this output
> with stock data is future work.

## Problem Statement

Manual shelf checks are slow, infrequent and error-prone; empty shelf
sections go unnoticed and cost sales. An automated visual check from
ordinary photos/videos gives staff a fast, repeatable signal about shelf
state. See [statement.md](statement.md) for the full statement.

## Objectives

- Detect products in shelf images/videos with a YOLO detector.
- Count products in total and per class.
- Estimate shelf occupancy, empty area and product density.
- Flag potentially empty/low-stock regions spatially.
- Track products across video frames and count unique objects.
- Produce annotated media and machine-readable JSON/CSV reports.
- Remain fully operable from the terminal, with clear error messages.

## Features

- **Image and video modes** with automatic mode inference from extension.
- **Object detection** (Ultralytics YOLO11, configurable model/threshold).
- **Multi-object tracking** (ByteTrack) with persistent track IDs.
- **Unique-object counting** for video (each track counted once).
- **Shelf occupancy analysis** on a pixel occupancy mask (overlapping
  boxes are not double-counted).
- **Low-stock region detection** on a configurable grid.
- **Annotated output**: labeled boxes, track IDs, translucent low-stock
  highlights, in-frame statistics panel.
- **Reports**: JSON, CSV summary, per-detection CSV.
- **Optional evaluation**: precision/recall/F1 against YOLO-format labels.
- **Robust error handling** for missing/corrupted/unsupported inputs.

## Computer Vision Techniques

| Technique | Where |
| --- | --- |
| Object detection (CNN-based, YOLO11) | `src/detector.py` |
| Bounding boxes + confidence scores | `src/detector.py` (`Detection`) |
| Image preprocessing (decode/validate; letterbox + normalization inside YOLO) | `src/detector.py` |
| Non-maximum suppression (duplicate box removal) | YOLO inference (`iou` config) |
| Video frame processing | `src/tracker.py` |
| Multi-object tracking (ByteTrack: Kalman prediction + IoU matching) | `src/tracker.py` |
| Spatial/region analysis (occupancy mask, grid coverage) | `src/shelf_analyzer.py` |
| Visualization (drawing, alpha blending, text rendering) | `src/visualizer.py` |
| Detection evaluation (IoU matching, precision/recall/F1) | `src/evaluator.py` |

## Technology Stack

Python 3.10+, [Ultralytics](https://docs.ultralytics.com/) (YOLO11 +
ByteTrack), OpenCV, NumPy, Pandas, PyYAML, Matplotlib (diagram
generation), pytest. PyTorch is installed automatically as an Ultralytics
dependency.

## System Architecture

```
Input Image/Video
        ↓
Preprocessing (decode/validate; YOLO letterbox+normalize)
        ↓
YOLO Object Detection
        ↓
Tracking (video) ──┐
        ↓          │
Product Counting ←─┘  (unique track IDs for video)
        ↓
Shelf Analysis (occupancy, low-stock grid)
        ↓
Visualization (annotated media)
        ↓
Report Generation (JSON/CSV)
        ↓
Results
```

Rendered diagrams (architecture, workflow, use-case, sequence, component)
are in [`docs/`](docs/) and are generated from the actual implementation
by `python docs/generate_diagrams.py`.

## Project Structure

```
Smart-Retail-Shelf-Monitoring-System/
├── README.md
├── statement.md
├── requirements.txt
├── pytest.ini
├── main.py                  # CLI entry point
├── .gitignore
├── config/
│   └── config.yaml          # model, shelf grid, video, output settings
├── src/
│   ├── __init__.py
│   ├── detector.py          # YOLO detection, Detection dataclass
│   ├── tracker.py           # ByteTrack video tracking
│   ├── counter.py           # product counting (frame + unique tracks)
│   ├── shelf_analyzer.py    # occupancy / low-stock grid analysis
│   ├── visualizer.py        # annotated images/videos
│   ├── report_generator.py  # JSON / CSV reports
│   └── evaluator.py         # optional precision/recall vs labels
├── data/
│   ├── README.md            # dataset sources, licenses, limitations
│   ├── sample_images/       # two freely licensed shelf photos
│   └── sample_videos/       # synthetic pan video (generated)
├── models/
│   └── README.md            # model choice, limits, custom model swap
├── results/                 # outputs land here (gitignored)
├── scripts/
│   └── make_sample_video.py # regenerates the sample video
├── tests/
│   ├── test_detector.py
│   ├── test_counter.py
│   ├── test_shelf_analyzer.py
│   ├── test_evaluator.py
│   └── test_report_generator.py
└── docs/
    ├── generate_diagrams.py
    ├── architecture.png
    ├── workflow.png
    ├── use_case.png
    ├── sequence.png
    └── component_diagram.png
```

## Dataset

Two freely licensed beverage-shelf photos from Wikimedia Commons (CC0 /
public domain) ship in `data/sample_images/`; the sample video is
synthesized from one of them by a panning crop (see `data/README.md` for
sources, licenses and limitations).

**No training is performed in the base project.** It uses a COCO-
pretrained detector (transfer of pretrained knowledge to the shelf
domain); custom training on a retail dataset such as SKU110K is optional
and documented in `models/README.md`. Because no ground-truth annotations
ship with the samples, quantitative detection metrics are not reported for
them — see Evaluation Methodology.

## Model

Default: **YOLO11n** pretrained on COCO (80 classes), auto-downloaded on
first run. COCO includes shelf-relevant classes (`bottle`, `cup`, `bowl`,
fruit classes, ...) but **not** fine-grained retail categories; the README
in [`models/`](models/README.md) explains the choice, the limitations, and
how to substitute a custom-trained retail model via `config/config.yaml`
or `--model`.

## Installation

```bash
git clone https://github.com/Hardik-Sharma07/Smart-Retail-Shelf-Monitoring-System.git
cd Smart-Retail-Shelf-Monitoring-System

python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate

# Optional but recommended on CPU-only machines (much smaller download):
pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu

pip install -r requirements.txt
```

The YOLO11n weights (~5.5 MB) download automatically on the first run.

## Configuration

All defaults live in [`config/config.yaml`](config/config.yaml):

```yaml
model:
  path: "yolo11n.pt"     # or models/retail_products.pt
  confidence: 0.5
  iou: 0.45
  device: "cpu"          # or "cuda:0"
shelf:
  grid_rows: 3
  grid_cols: 4
  low_stock_threshold: 0.15
video:
  tracker: "bytetrack.yaml"
  frame_stride: 1
```

CLI flags override the config. If the config file is missing, safe
built-in defaults are used (with a warning).

## Running the Project

Image:

```bash
python main.py --input data/sample_images/shelf_1.jpg
```

Video (mode is inferred, `--mode video` makes it explicit):

```bash
python main.py --input data/sample_videos/shelf_pan.mp4 --mode video
```

If `data/sample_videos/` is empty, generate the sample video first:

```bash
python scripts/make_sample_video.py
```

### CLI Examples

```bash
python main.py --input data/sample_images/shelf_1.jpg --output results/
python main.py --input data/sample_images/shelf_1.jpg --confidence 0.4
python main.py --input data/sample_images/shelf_1.jpg --model yolo11s.pt
python main.py --input data/sample_images/shelf_1.jpg --show-grid
python main.py --input data/sample_images/shelf_1.jpg --no-save-report
python main.py --input data/sample_images/shelf_1.jpg --labels my_labels.txt
python main.py --help
```

## Output

For `shelf_1.jpg` the system writes to `results/`:

- `shelf_1_annotated.jpg` — boxes with class/confidence (and track IDs in
  video mode), red low-stock region highlights, statistics panel
- `shelf_1_report.json` — full machine-readable report
- `shelf_1_report.csv` — flat metric/value summary
- `shelf_1_detections.csv` — one row per detection

Example JSON (abridged):

```json
{
  "input": "data/sample_images/shelf_1.jpg",
  "mode": "image",
  "model": "yolo11n.pt",
  "confidence_threshold": 0.5,
  "total_products": 24,
  "classes": {"bottle": 24},
  "shelf_occupancy": 78.4,
  "shelf_analysis": {
    "note": "Values describe visual shelf availability, not actual inventory.",
    "empty_area_pct": 21.6,
    "low_stock_regions": [{"row": 2, "col": 3, "coverage_pct": 4.1}]
  }
}
```

## Testing

```bash
pytest
```

The suite (50+ tests) covers detection result parsing and confidence
filtering, input validation (missing/corrupted/unsupported files),
product counting, unique-track counting, occupancy math (including
overlapping and clipped boxes), low-stock flagging, evaluation matching,
and JSON/CSV report writing. Tests run offline — no model download is
needed — and every test is expected to pass.

## Evaluation Methodology

- **Detection quality:** computed only when ground truth exists. Pass a
  YOLO-format label file with `--labels` to get precision/recall/F1 at
  IoU 0.5 for that image. No labels ship with the samples, so no accuracy
  numbers are claimed for them. For dataset-wide mAP, use Ultralytics'
  `model.val()` on a labeled dataset.
- **Performance:** detection time (image) and processing FPS (video) are
  measured per run and written into the report — nothing is hard-coded.
- **Shelf occupancy** is a deterministic geometric measurement over the
  detected boxes; its correctness is unit-tested with synthetic cases.

## Limitations

- The COCO-pretrained model detects generic classes only; it cannot
  distinguish retail brands/categories it was never trained on.
- Occupancy is measured over the whole image; a photo with background
  around the shelf underestimates true shelf occupancy.
- Visual availability ≠ inventory: occlusion and shelf depth are invisible
  to a single camera.
- The synthetic sample video exercises tracking via camera motion only.
- CPU inference is a few frames per second — measured per run and
  reported, not claimed to be real-time.

## Future Scope

- Fine-tune on a retail dataset (e.g. SKU110K) for product-level classes.
- Shelf region segmentation to measure occupancy against actual shelf
  bounds instead of the full image.
- Planogram compliance checks (expected vs. observed product positions).
- Alerting integration (e-mail/webhook) when low-stock regions persist.

## References

- Jocher, G. et al., *Ultralytics YOLO11*, https://docs.ultralytics.com/
- Zhang, Y. et al., *ByteTrack: Multi-Object Tracking by Associating Every
  Detection Box*, ECCV 2022.
- Lin, T.-Y. et al., *Microsoft COCO: Common Objects in Context*, ECCV 2014.
- Goldman, E. et al., *Precise Detection in Densely Packed Scenes*
  (SKU110K dataset), CVPR 2019.
- OpenCV documentation, https://docs.opencv.org/
