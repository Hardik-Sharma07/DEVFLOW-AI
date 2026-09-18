"""Shelf analysis module.

What it does:
    Performs spatial analysis of the shelf image based on the detected
    product bounding boxes:

    * shelf occupancy (percentage of the image area covered by products)
    * empty-area estimation (the complement of occupancy)
    * low-stock region detection on a configurable grid
    * product density estimation

Why it is required:
    Detection alone says "there are N boxes". Shelf analysis converts the
    boxes into actionable shelf-level information: how full the shelf
    looks and *where* it looks empty.

Input:
    The image shape and the list of ``Detection`` objects.

Output:
    A ``ShelfAnalysis`` object (JSON-compatible via ``to_dict``).

IMPORTANT — visual availability vs. actual inventory:
    Everything computed here describes what is VISIBLE in the image. A
    fully-faced front row can hide an empty shelf behind it, and camera
    angle/occlusion affect the numbers. This system therefore reports
    *visual shelf availability*, NOT actual stock levels. Real inventory
    counts require inventory data (e.g. a stock database), which this
    project does not claim to have.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field

import numpy as np

from src.detector import Detection

logger = logging.getLogger(__name__)


class ShelfAnalysisError(Exception):
    """Raised for invalid analysis inputs."""


@dataclass
class GridCell:
    """One cell of the analysis grid, with its product pixel coverage."""

    row: int
    col: int
    coverage: float          # fraction of the cell covered by products, 0..1
    bbox: tuple[int, int, int, int]  # cell pixel bounds (x1, y1, x2, y2)
    low_stock: bool

    def to_dict(self) -> dict:
        return {
            "row": self.row,
            "col": self.col,
            "coverage_pct": round(self.coverage * 100.0, 1),
            "bbox_xyxy": list(self.bbox),
            "low_stock": self.low_stock,
        }


@dataclass
class ShelfAnalysis:
    """Result of the spatial shelf analysis (all values are visual estimates)."""

    occupancy_pct: float          # % of image pixels covered by product boxes
    empty_area_pct: float         # 100 - occupancy_pct
    product_count: int
    density_per_megapixel: float  # products per 1,000,000 image pixels
    grid_rows: int
    grid_cols: int
    cells: list[GridCell] = field(default_factory=list)

    @property
    def low_stock_cells(self) -> list[GridCell]:
        return [c for c in self.cells if c.low_stock]

    def to_dict(self) -> dict:
        return {
            "note": "Values describe visual shelf availability, not actual inventory.",
            "shelf_occupancy_pct": round(self.occupancy_pct, 1),
            "empty_area_pct": round(self.empty_area_pct, 1),
            "product_count": self.product_count,
            "density_per_megapixel": round(self.density_per_megapixel, 2),
            "grid": {"rows": self.grid_rows, "cols": self.grid_cols},
            "low_stock_regions": [c.to_dict() for c in self.low_stock_cells],
        }


class ShelfAnalyzer:
    """Computes occupancy and low-stock regions from detections.

    The image is divided into a ``grid_rows x grid_cols`` grid. For each
    cell, the fraction of its pixels covered by product bounding boxes is
    measured on a binary occupancy mask; cells whose coverage falls below
    ``low_stock_threshold`` are flagged as potentially empty/low-stock.

    Using a mask (instead of summing box areas) means overlapping boxes
    are not double-counted, which keeps occupancy in the valid 0-100 range.
    """

    def __init__(
        self,
        grid_rows: int = 3,
        grid_cols: int = 4,
        low_stock_threshold: float = 0.15,
    ) -> None:
        if grid_rows < 1 or grid_cols < 1:
            raise ShelfAnalysisError("Grid must have at least 1 row and 1 column.")
        if not 0.0 <= low_stock_threshold <= 1.0:
            raise ShelfAnalysisError("low_stock_threshold must be in [0, 1].")
        self.grid_rows = int(grid_rows)
        self.grid_cols = int(grid_cols)
        self.low_stock_threshold = float(low_stock_threshold)

    def build_occupancy_mask(
        self, image_shape: tuple[int, ...], detections: list[Detection]
    ) -> np.ndarray:
        """Build a binary mask (H x W) where 1 = pixel covered by a product box."""
        height, width = self._validate_shape(image_shape)
        mask = np.zeros((height, width), dtype=np.uint8)
        for det in detections:
            x1, y1, x2, y2 = det.bbox
            x1, y1 = max(0, x1), max(0, y1)
            x2, y2 = min(width, x2), min(height, y2)
            if x2 > x1 and y2 > y1:
                mask[y1:y2, x1:x2] = 1
        return mask

    def analyze(
        self, image_shape: tuple[int, ...], detections: list[Detection]
    ) -> ShelfAnalysis:
        """Run the full spatial analysis for one image/frame.

        Args:
            image_shape: NumPy-style shape of the analyzed image
                (height, width[, channels]).
            detections: detections for this image. An empty list is valid
                and simply yields 0% occupancy.

        Returns:
            ``ShelfAnalysis`` with occupancy, density and per-cell coverage.
        """
        height, width = self._validate_shape(image_shape)
        mask = self.build_occupancy_mask(image_shape, detections)

        occupancy = float(mask.mean())  # fraction of covered pixels
        megapixels = (height * width) / 1_000_000.0
        density = len(detections) / megapixels if megapixels > 0 else 0.0

        # Per-cell coverage: rows/cols are split as evenly as integer
        # pixel boundaries allow.
        row_edges = np.linspace(0, height, self.grid_rows + 1, dtype=int)
        col_edges = np.linspace(0, width, self.grid_cols + 1, dtype=int)
        cells: list[GridCell] = []
        for r in range(self.grid_rows):
            for c in range(self.grid_cols):
                y1, y2 = row_edges[r], row_edges[r + 1]
                x1, x2 = col_edges[c], col_edges[c + 1]
                cell_mask = mask[y1:y2, x1:x2]
                coverage = float(cell_mask.mean()) if cell_mask.size else 0.0
                cells.append(
                    GridCell(
                        row=r,
                        col=c,
                        coverage=coverage,
                        bbox=(int(x1), int(y1), int(x2), int(y2)),
                        low_stock=coverage < self.low_stock_threshold,
                    )
                )

        analysis = ShelfAnalysis(
            occupancy_pct=occupancy * 100.0,
            empty_area_pct=(1.0 - occupancy) * 100.0,
            product_count=len(detections),
            density_per_megapixel=density,
            grid_rows=self.grid_rows,
            grid_cols=self.grid_cols,
            cells=cells,
        )
        logger.debug(
            "Shelf analysis: occupancy=%.1f%%, %d low-stock cells",
            analysis.occupancy_pct,
            len(analysis.low_stock_cells),
        )
        return analysis

    @staticmethod
    def _validate_shape(image_shape: tuple[int, ...]) -> tuple[int, int]:
        if image_shape is None or len(image_shape) < 2:
            raise ShelfAnalysisError(f"Invalid image shape: {image_shape!r}")
        height, width = int(image_shape[0]), int(image_shape[1])
        if height <= 0 or width <= 0:
            raise ShelfAnalysisError(f"Image dimensions must be positive: {image_shape!r}")
        return height, width
