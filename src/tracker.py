"""Video tracking module.

What it does:
    Processes a video frame by frame, detecting products and tracking each
    one across frames so it keeps a stable identity (track id).

Why it is required:
    In video, the same physical product appears in many consecutive
    frames. Without tracking, counting per-frame detections would count
    one product hundreds of times. Tracking assigns a persistent id to
    each object so it is counted only once.

Input:
    A path to a video file, processed with the ``ProductDetector``'s
    underlying YOLO model.

Output:
    A generator of ``FrameResult`` objects (one per processed frame) plus
    a final summary of unique objects observed.

Tracking method:
    Ultralytics' built-in ByteTrack tracker (``bytetrack.yaml``).
    ByteTrack associates detections between consecutive frames using
    motion prediction (a Kalman filter estimates where each existing
    track should be in the next frame) and IoU-based matching between
    predicted track boxes and new detections. It is a good academic
    choice: state of the art enough to work well, simple enough to
    explain (predict -> match -> update).
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Iterator, Optional

import cv2
import numpy as np

from src.counter import ProductCounter
from src.detector import Detection, DetectorError, ProductDetector

logger = logging.getLogger(__name__)

SUPPORTED_VIDEO_EXTENSIONS = {".mp4", ".avi", ".mov", ".mkv", ".webm", ".m4v"}


@dataclass
class FrameResult:
    """Detections for one processed video frame."""

    frame_index: int
    frame: np.ndarray
    detections: list[Detection]


@dataclass
class VideoInfo:
    """Basic properties of the opened video."""

    path: str
    width: int
    height: int
    fps: float
    frame_count: int


class ProductTracker:
    """Tracks products across video frames using YOLO + ByteTrack."""

    def __init__(
        self,
        detector: ProductDetector,
        tracker_config: str = "bytetrack.yaml",
        frame_stride: int = 1,
    ) -> None:
        """
        Args:
            detector: an initialized ``ProductDetector`` whose YOLO model
                (and confidence/IoU settings) will be reused for tracking.
            tracker_config: Ultralytics tracker configuration
                (``bytetrack.yaml`` or ``botsort.yaml``).
            frame_stride: process every N-th frame (1 = every frame).
                Skipping frames speeds up CPU processing but makes
                tracking harder because objects move further between
                processed frames.
        """
        if frame_stride < 1:
            raise DetectorError("frame_stride must be >= 1.")
        self.detector = detector
        self.tracker_config = tracker_config
        self.frame_stride = int(frame_stride)
        # All detections (with track ids) seen so far, used for the summary.
        self._all_tracked: list[Detection] = []

    @staticmethod
    def open_video(path: str | Path) -> tuple[cv2.VideoCapture, VideoInfo]:
        """Open and validate a video file.

        Raises:
            DetectorError: if the file is missing, has an unsupported
                extension, or cannot be opened/decoded.
        """
        path = Path(path)
        if not path.exists():
            raise DetectorError(f"Input file not found: {path}")
        if path.suffix.lower() not in SUPPORTED_VIDEO_EXTENSIONS:
            raise DetectorError(
                f"Unsupported video format '{path.suffix}'. "
                f"Supported: {', '.join(sorted(SUPPORTED_VIDEO_EXTENSIONS))}"
            )
        cap = cv2.VideoCapture(str(path))
        if not cap.isOpened():
            raise DetectorError(f"Could not open video (corrupted file?): {path}")
        info = VideoInfo(
            path=str(path),
            width=int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)),
            height=int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT)),
            fps=float(cap.get(cv2.CAP_PROP_FPS)) or 25.0,
            frame_count=int(cap.get(cv2.CAP_PROP_FRAME_COUNT)),
        )
        if info.width <= 0 or info.height <= 0:
            cap.release()
            raise DetectorError(f"Video reports invalid dimensions: {path}")
        return cap, info

    def track_video(self, path: str | Path) -> Iterator[FrameResult]:
        """Yield per-frame tracking results for the whole video.

        The generator reads frames with OpenCV and feeds each processed
        frame to ``model.track(..., persist=True)``. ``persist=True``
        tells Ultralytics to keep tracker state between calls, which is
        what maintains object identity from frame to frame.
        """
        cap, info = self.open_video(path)
        self._all_tracked = []
        frame_index = 0
        decoded_any = False
        try:
            while True:
                ok, frame = cap.read()
                if not ok:
                    break
                decoded_any = True
                if frame_index % self.frame_stride == 0:
                    detections = self._track_frame(frame)
                    self._all_tracked.extend(d for d in detections if d.track_id is not None)
                    yield FrameResult(frame_index=frame_index, frame=frame, detections=detections)
                frame_index += 1
        finally:
            cap.release()
        if not decoded_any:
            raise DetectorError(f"No frames could be decoded from video: {path}")

    def _track_frame(self, frame: np.ndarray) -> list[Detection]:
        """Run detection + tracking on a single frame."""
        results = self.detector.model.track(
            frame,
            conf=self.detector.confidence,
            iou=self.detector.iou,
            device=self.detector.device,
            tracker=self.tracker_config,
            persist=True,
            verbose=False,
        )
        return self.detector._parse_results(results[0])

    def unique_object_summary(self) -> dict:
        """Unique objects observed so far (each track id counted once)."""
        return ProductCounter.count_unique_tracks(self._all_tracked)
