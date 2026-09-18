# Models

Model weights are **not** committed to the repository (see `.gitignore`).

## Default model

The project uses **YOLO11n** (`yolo11n.pt`), the nano variant of
Ultralytics YOLO11, pretrained on the **COCO** dataset (80 everyday object
classes). It is downloaded automatically by Ultralytics on first run and
cached locally, so no manual download step is needed.

Why this model:

- small (~5.5 MB) and fast enough to run on a CPU-only laptop,
- pretrained weights are freely available,
- supports both detection and the built-in ByteTrack tracking pipeline.

## What it can and cannot detect

COCO includes shelf-relevant classes such as `bottle`, `cup`, `bowl`,
`banana`, `apple`, `orange`, `wine glass`, `book`, and `vase`, so beverage
and produce shelves work reasonably well out of the box.

COCO does **not** include fine-grained retail categories (chips packets,
biscuit boxes, specific brands, ...). A generic pretrained model has NOT
learned those categories, and this project does not pretend otherwise.

## Plugging in a custom-trained retail model

Any Ultralytics-format detection model is a drop-in replacement:

1. Train (or obtain) a model on a retail product dataset, e.g. SKU110K:

   ```bash
   yolo detect train data=SKU-110K.yaml model=yolo11n.pt epochs=50 imgsz=640
   ```

2. Place the weights here, e.g. `models/retail_products.pt`.
3. Point the config at it (`config/config.yaml`):

   ```yaml
   model:
     path: "models/retail_products.pt"
   ```

   or pass it per run: `python main.py --input ... --model models/retail_products.pt`

The rest of the pipeline (counting, tracking, shelf analysis, reports)
works unchanged with the new class names.
