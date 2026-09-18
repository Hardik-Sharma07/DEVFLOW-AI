# Project Statement — Smart Retail Shelf Monitoring System

## Problem

Retail stores need an efficient way to visually monitor shelf availability
and product placement. Manual shelf checks are slow, infrequent and
error-prone, so empty or poorly-stocked shelf sections often go unnoticed,
which directly costs sales.

## Proposed Solution

A Computer Vision system that analyzes shelf images and videos to:

- detect products with a YOLO object detector,
- count detected products (per class and in total),
- estimate visual shelf occupancy and empty area,
- highlight potentially empty / low-stock shelf regions on a spatial grid,
- track individual products across video frames (ByteTrack) so each
  physical product is counted once,
- produce annotated media and machine-readable JSON/CSV reports.

The system reports **visual shelf availability** — what is visible to the
camera — and explicitly does *not* claim to know actual inventory levels,
which would require stock data.

## Users

- Retail store managers
- Inventory staff
- Small businesses
- Retail analysts

## Input

- A shelf image (`.jpg`, `.png`, ...)
- A shelf video (`.mp4`, `.avi`, ...)

## Output

- Annotated image / video (bounding boxes, class, confidence, track IDs,
  low-stock region highlights, statistics panel)
- Product counts (total and per class)
- Shelf occupancy and empty-area percentages
- JSON report (`*_report.json`)
- CSV reports (`*_report.csv` summary, `*_detections.csv` per detection)
