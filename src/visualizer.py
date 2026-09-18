"""Visualization module.

What it does:
    Renders the analysis results onto images/frames: bounding boxes with
    class name, confidence and track id, translucent highlights over
    potentially low-stock shelf regions, and a statistics panel.

Why it is required:
    Numbers alone are hard to verify. Annotated output lets a human
    confirm at a glance what the system detected and where it believes
    the shelf looks empty.

Input:
    A BGR image/frame, its detections, and optionally a ``ShelfAnalysis``.

Output:
    Annotated BGR images (saved as files) and annotated videos.
"""

from __future__ import annotations

import logging
from pathlib import Path

import cv2
import numpy as np

from src.detector import Detection
from src.shelf_analyzer import ShelfAnalysis

logger = logging.getLogger(__name__)


class VisualizerError(Exception):
    """Raised when annotated output cannot be written."""


def _class_color(class_id: int) -> tuple[int, int, int]:
    """Deterministic, visually distinct BGR color for a class id."""
    rng = np.random.default_rng(seed=class_id * 7919 + 13)
    b, g, r = rng.integers(60, 256, size=3)
    return int(b), int(g), int(r)


class Visualizer:
    """Draws detections, low-stock regions and statistics onto frames."""

    def __init__(self, show_grid: bool = False) -> None:
        self.show_grid = show_grid

    def annotate(
        self,
        image: np.ndarray,
        detections: list[Detection],
        analysis: ShelfAnalysis | None = None,
        stats_lines: list[str] | None = None,
    ) -> np.ndarray:
        """Return an annotated copy of ``image`` (the input is not modified)."""
        canvas = image.copy()
        if analysis is not None:
            canvas = self._draw_low_stock_regions(canvas, analysis)
        self._draw_detections(canvas, detections)
        if stats_lines:
            self._draw_stats_panel(canvas, stats_lines)
        return canvas

    def _draw_detections(self, image: np.ndarray, detections: list[Detection]) -> None:
        """Draw one labeled bounding box per detection (in place)."""
        # Scale line thickness / font with image size so labels stay readable.
        scale = max(image.shape[0], image.shape[1]) / 1280.0
        thickness = max(1, round(2 * scale))
        font_scale = max(0.4, 0.5 * scale)

        for det in detections:
            x1, y1, x2, y2 = det.bbox
            color = _class_color(det.class_id)
            cv2.rectangle(image, (x1, y1), (x2, y2), color, thickness)

            label = f"{det.class_name} {det.confidence:.2f}"
            if det.track_id is not None:
                label += f" ID:{det.track_id}"
            (tw, th), baseline = cv2.getTextSize(
                label, cv2.FONT_HERSHEY_SIMPLEX, font_scale, thickness
            )
            ty = y1 - 4 if y1 - th - baseline - 4 >= 0 else y1 + th + baseline + 4
            cv2.rectangle(
                image,
                (x1, ty - th - baseline),
                (x1 + tw + 2, ty + baseline // 2),
                color,
                -1,
            )
            cv2.putText(
                image,
                label,
                (x1 + 1, ty),
                cv2.FONT_HERSHEY_SIMPLEX,
                font_scale,
                (0, 0, 0),
                thickness,
                cv2.LINE_AA,
            )

    def _draw_low_stock_regions(
        self, image: np.ndarray, analysis: ShelfAnalysis
    ) -> np.ndarray:
        """Highlight potentially empty/low-stock grid cells in translucent red."""
        overlay = image.copy()
        scale = max(image.shape[0], image.shape[1]) / 1280.0
        font_scale = max(0.45, 0.55 * scale)
        thickness = max(1, round(2 * scale))

        if self.show_grid:
            for cell in analysis.cells:
                x1, y1, x2, y2 = cell.bbox
                cv2.rectangle(overlay, (x1, y1), (x2, y2), (180, 180, 180), 1)

        for cell in analysis.low_stock_cells:
            x1, y1, x2, y2 = cell.bbox
            cv2.rectangle(overlay, (x1, y1), (x2, y2), (0, 0, 220), -1)
            cv2.rectangle(overlay, (x1, y1), (x2, y2), (0, 0, 255), thickness)

        blended = cv2.addWeighted(overlay, 0.25, image, 0.75, 0)

        # Labels are drawn after blending so they stay fully opaque.
        for cell in analysis.low_stock_cells:
            x1, y1, _, _ = cell.bbox
            cv2.putText(
                blended,
                f"LOW STOCK? ({cell.coverage * 100:.0f}%)",
                (x1 + 5, y1 + int(22 * max(1.0, scale))),
                cv2.FONT_HERSHEY_SIMPLEX,
                font_scale,
                (0, 0, 255),
                thickness,
                cv2.LINE_AA,
            )
        return blended

    @staticmethod
    def _draw_stats_panel(image: np.ndarray, lines: list[str]) -> None:
        """Draw a semi-transparent statistics panel in the top-left corner.

        The panel is drawn inside the frame (not appended) so image and
        video frames keep their original dimensions.
        """
        scale = max(image.shape[0], image.shape[1]) / 1280.0
        font_scale = max(0.45, 0.55 * scale)
        thickness = max(1, round(1.5 * scale))
        line_h = int(26 * max(1.0, scale))
        pad = int(10 * max(1.0, scale))

        widths = [
            cv2.getTextSize(t, cv2.FONT_HERSHEY_SIMPLEX, font_scale, thickness)[0][0]
            for t in lines
        ]
        panel_w = min(image.shape[1] - 2 * pad, max(widths) + 2 * pad)
        panel_h = line_h * len(lines) + pad

        overlay = image.copy()
        cv2.rectangle(overlay, (pad, pad), (pad + panel_w, pad + panel_h), (20, 20, 20), -1)
        cv2.addWeighted(overlay, 0.65, image, 0.35, 0, dst=image)

        y = pad + line_h
        for text in lines:
            cv2.putText(
                image,
                text,
                (2 * pad, y - int(6 * max(1.0, scale))),
                cv2.FONT_HERSHEY_SIMPLEX,
                font_scale,
                (255, 255, 255),
                thickness,
                cv2.LINE_AA,
            )
            y += line_h

    @staticmethod
    def save_image(image: np.ndarray, path: str | Path) -> Path:
        """Save an annotated image, creating the output directory if needed."""
        path = Path(path)
        path.parent.mkdir(parents=True, exist_ok=True)
        if not cv2.imwrite(str(path), image):
            raise VisualizerError(f"Failed to write image: {path}")
        logger.info("Saved annotated image: %s", path)
        return path

    @staticmethod
    def create_video_writer(
        path: str | Path, width: int, height: int, fps: float
    ) -> cv2.VideoWriter:
        """Create an MP4 video writer for annotated output frames."""
        path = Path(path)
        path.parent.mkdir(parents=True, exist_ok=True)
        writer = cv2.VideoWriter(
            str(path), cv2.VideoWriter_fourcc(*"mp4v"), fps, (width, height)
        )
        if not writer.isOpened():
            raise VisualizerError(f"Failed to open video writer for: {path}")
        return writer
