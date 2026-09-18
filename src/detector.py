"""Object detection module.

What it does:
    Loads an Ultralytics YOLO model and runs object detection on images
    (or single video frames), returning structured, JSON-friendly results.

Why it is required:
    Detection is the foundation of the whole pipeline. Every downstream
    module (counting, tracking, shelf analysis, visualization, reporting)
    consumes the ``Detection`` objects produced here.

Input:
    A path to an image file, or an already-decoded BGR image (NumPy array).

Output:
    A list of ``Detection`` dataclass instances, each holding the bounding
    box, confidence score, class id and class name.

Note on preprocessing:
    Ultralytics performs the standard YOLO preprocessing internally
    (letterbox resize to the model input size, BGR->RGB conversion and
    pixel normalization to [0, 1]), so this module feeds it raw BGR frames
    as decoded by OpenCV.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional, Sequence

import cv2
import numpy as np

logger = logging.getLogger(__name__)

# Official Ultralytics model names are auto-downloaded on first use,
# so a missing local file is only an error for non-official paths.
_OFFICIAL_MODEL_PREFIXES = ("yolov8", "yolov9", "yolov10", "yolo11", "yolo12")

SUPPORTED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".bmp", ".webp", ".tif", ".tiff"}


class DetectorError(Exception):
    """Raised for any user-facing detection failure (bad model, bad input...)."""


@dataclass
class Detection:
    """One detected object.

    Coordinates are absolute pixels in the original image,
    in ``(x1, y1)`` top-left / ``(x2, y2)`` bottom-right form.
    """

    x1: float
    y1: float
    x2: float
    y2: float
    confidence: float
    class_id: int
    class_name: str
    track_id: Optional[int] = field(default=None)

    @property
    def bbox(self) -> tuple[int, int, int, int]:
        """Bounding box as integer pixels (x1, y1, x2, y2)."""
        return int(self.x1), int(self.y1), int(self.x2), int(self.y2)

    @property
    def width(self) -> float:
        return max(0.0, self.x2 - self.x1)

    @property
    def height(self) -> float:
        return max(0.0, self.y2 - self.y1)

    @property
    def area(self) -> float:
        return self.width * self.height

    @property
    def center(self) -> tuple[float, float]:
        return (self.x1 + self.x2) / 2.0, (self.y1 + self.y2) / 2.0

    def to_dict(self) -> dict:
        """JSON-serializable representation used by the report generator."""
        data = {
            "class_id": self.class_id,
            "class_name": self.class_name,
            "confidence": round(float(self.confidence), 4),
            "bbox_xyxy": [round(float(v), 1) for v in (self.x1, self.y1, self.x2, self.y2)],
        }
        if self.track_id is not None:
            data["track_id"] = int(self.track_id)
        return data


def validate_confidence(value: float) -> float:
    """Validate a confidence threshold; must lie in (0, 1)."""
    try:
        value = float(value)
    except (TypeError, ValueError) as exc:
        raise DetectorError(f"Confidence must be a number, got: {value!r}") from exc
    if not 0.0 < value < 1.0:
        raise DetectorError(
            f"Confidence must be between 0 and 1 (exclusive), got: {value}"
        )
    return value


def parse_detections(
    boxes_xyxy: Sequence[Sequence[float]],
    confidences: Sequence[float],
    class_ids: Sequence[int],
    class_names: dict[int, str],
    min_confidence: float,
    track_ids: Optional[Sequence[Optional[int]]] = None,
) -> list[Detection]:
    """Convert raw detector output arrays into ``Detection`` objects.

    Kept as a pure function (no model required) so it can be unit-tested
    with synthetic arrays.

    Args:
        boxes_xyxy: N x 4 array-like of pixel boxes.
        confidences: N confidence scores in [0, 1].
        class_ids: N integer class ids.
        class_names: mapping of class id -> readable name.
        min_confidence: detections below this score are discarded.
        track_ids: optional N tracker ids (may contain None).

    Returns:
        Detections sorted by descending confidence.
    """
    min_confidence = validate_confidence(min_confidence)
    n = len(confidences)
    if not (len(boxes_xyxy) == n == len(class_ids)):
        raise DetectorError("Detection arrays have mismatched lengths.")
    if track_ids is not None and len(track_ids) != n:
        raise DetectorError("track_ids length does not match detections.")

    detections: list[Detection] = []
    for i in range(n):
        conf = float(confidences[i])
        if conf < min_confidence:
            continue
        cls_id = int(class_ids[i])
        x1, y1, x2, y2 = (float(v) for v in boxes_xyxy[i])
        detections.append(
            Detection(
                x1=x1,
                y1=y1,
                x2=x2,
                y2=y2,
                confidence=conf,
                class_id=cls_id,
                class_name=class_names.get(cls_id, f"class_{cls_id}"),
                track_id=None if track_ids is None or track_ids[i] is None else int(track_ids[i]),
            )
        )
    detections.sort(key=lambda d: d.confidence, reverse=True)
    return detections


def read_image(path: str | Path) -> np.ndarray:
    """Read an image from disk with validation.

    Raises:
        DetectorError: if the file is missing, has an unsupported extension,
            cannot be decoded, or is empty.
    """
    path = Path(path)
    if not path.exists():
        raise DetectorError(f"Input file not found: {path}")
    if path.suffix.lower() not in SUPPORTED_IMAGE_EXTENSIONS:
        raise DetectorError(
            f"Unsupported image format '{path.suffix}'. "
            f"Supported: {', '.join(sorted(SUPPORTED_IMAGE_EXTENSIONS))}"
        )
    image = cv2.imread(str(path))
    if image is None:
        raise DetectorError(f"Could not decode image (corrupted file?): {path}")
    if image.size == 0 or image.shape[0] == 0 or image.shape[1] == 0:
        raise DetectorError(f"Image is empty: {path}")
    return image


class ProductDetector:
    """Wrapper around an Ultralytics YOLO model for product detection."""

    def __init__(
        self,
        model_path: str | Path = "yolo11n.pt",
        confidence: float = 0.5,
        device: str = "cpu",
        iou: float = 0.45,
    ) -> None:
        """Load the model.

        Args:
            model_path: local ``.pt`` file or an official Ultralytics model
                name (e.g. ``yolo11n.pt``) which is downloaded on first use.
            confidence: minimum confidence threshold, in (0, 1).
            device: inference device, e.g. ``cpu`` or ``cuda:0``.
            iou: IoU threshold used by non-maximum suppression (NMS), which
                removes duplicate overlapping boxes for the same object.
        """
        self.confidence = validate_confidence(confidence)
        self.iou = float(iou)
        self.device = device
        self.model_path = str(model_path)

        path = Path(self.model_path)
        is_official_name = path.name.lower().startswith(_OFFICIAL_MODEL_PREFIXES) and not path.parent.parts
        if not path.exists() and not is_official_name:
            raise DetectorError(
                f"Model file not found: {path}. Provide a valid .pt file or an "
                "official Ultralytics model name such as 'yolo11n.pt'."
            )

        try:
            from ultralytics import YOLO  # imported lazily so unit tests don't need it

            logger.info("Loading YOLO model: %s", self.model_path)
            self.model = YOLO(self.model_path)
        except DetectorError:
            raise
        except Exception as exc:  # ultralytics raises various exception types
            raise DetectorError(f"Failed to load YOLO model '{self.model_path}': {exc}") from exc

    @property
    def class_names(self) -> dict[int, str]:
        """Mapping of class id -> class name supported by the loaded model."""
        return dict(self.model.names)

    def detect_array(self, image: np.ndarray) -> list[Detection]:
        """Run detection on a decoded BGR image and return structured results."""
        if image is None or image.size == 0:
            raise DetectorError("Cannot run detection on an empty image.")
        results = self.model.predict(
            image,
            conf=self.confidence,
            iou=self.iou,
            device=self.device,
            verbose=False,
        )
        return self._parse_results(results[0])

    def detect_image(self, path: str | Path) -> tuple[np.ndarray, list[Detection]]:
        """Read an image from disk and detect products in it.

        Returns:
            (image, detections) — the decoded BGR image and the detections.
        """
        image = read_image(path)
        return image, self.detect_array(image)

    def _parse_results(self, result) -> list[Detection]:
        """Convert one Ultralytics ``Results`` object into ``Detection`` objects."""
        boxes = result.boxes
        if boxes is None or len(boxes) == 0:
            return []
        track_ids = None
        if boxes.id is not None:
            track_ids = boxes.id.cpu().numpy().astype(int).tolist()
        return parse_detections(
            boxes_xyxy=boxes.xyxy.cpu().numpy(),
            confidences=boxes.conf.cpu().numpy(),
            class_ids=boxes.cls.cpu().numpy().astype(int),
            class_names=self.class_names,
            min_confidence=self.confidence,
            track_ids=track_ids,
        )
