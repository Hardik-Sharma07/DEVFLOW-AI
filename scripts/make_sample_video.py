#!/usr/bin/env python3
"""Generate a sample shelf video by panning across a shelf image.

Why: freely-licensed retail shelf *videos* are hard to find, so the demo
video is synthesized from the licensed sample image. A sliding crop
window pans horizontally across the photo, which makes products enter,
cross and leave the frame — exactly the situation multi-object tracking
is designed for.

Usage:
    python scripts/make_sample_video.py \
        --image data/sample_images/shelf_1.jpg \
        --output data/sample_videos/shelf_pan.mp4
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import cv2
import numpy as np


def make_pan_video(
    image_path: Path,
    output_path: Path,
    width: int = 960,
    height: int = 540,
    seconds: float = 6.0,
    fps: int = 24,
) -> Path:
    """Render a horizontal pan across ``image_path`` into an MP4 file."""
    image = cv2.imread(str(image_path))
    if image is None:
        raise SystemExit(f"Could not read image: {image_path}")

    # Scale the source so the crop window fits with room to pan.
    img_h, img_w = image.shape[:2]
    scale = max(width * 1.6 / img_w, height * 1.05 / img_h)
    if scale > 1.0:
        image = cv2.resize(image, (int(img_w * scale), int(img_h * scale)))
        img_h, img_w = image.shape[:2]

    y0 = max(0, (img_h - height) // 2)
    max_x = img_w - width
    frames = int(seconds * fps)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    writer = cv2.VideoWriter(
        str(output_path), cv2.VideoWriter_fourcc(*"mp4v"), fps, (width, height)
    )
    if not writer.isOpened():
        raise SystemExit(f"Could not open video writer: {output_path}")

    # Ease-in/ease-out pan: smooth motion is friendlier to the tracker
    # and looks like a handheld camera sweep.
    for i in range(frames):
        t = i / max(1, frames - 1)
        eased = 0.5 - 0.5 * np.cos(np.pi * t)
        x0 = int(eased * max_x)
        writer.write(image[y0 : y0 + height, x0 : x0 + width])
    writer.release()
    print(f"Wrote {frames} frames ({seconds:.1f}s @ {fps} FPS) to {output_path}")
    return output_path


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--image", default="data/sample_images/shelf_1.jpg")
    parser.add_argument("--output", default="data/sample_videos/shelf_pan.mp4")
    parser.add_argument("--seconds", type=float, default=6.0)
    parser.add_argument("--fps", type=int, default=24)
    args = parser.parse_args()
    make_pan_video(Path(args.image), Path(args.output), seconds=args.seconds, fps=args.fps)
    return 0


if __name__ == "__main__":
    sys.exit(main())
