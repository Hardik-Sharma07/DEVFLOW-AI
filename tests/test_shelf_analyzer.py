"""Unit tests for shelf occupancy, empty-area and low-stock analysis."""

import pytest

from src.detector import Detection
from src.shelf_analyzer import ShelfAnalysisError, ShelfAnalyzer


def det(x1, y1, x2, y2, class_name="bottle"):
    return Detection(x1, y1, x2, y2, 0.9, 0, class_name)


class TestOccupancy:
    def test_empty_shelf_is_zero_percent(self):
        analysis = ShelfAnalyzer().analyze((100, 100, 3), [])
        assert analysis.occupancy_pct == 0.0
        assert analysis.empty_area_pct == 100.0
        assert analysis.product_count == 0

    def test_half_covered_shelf(self):
        # One box covering exactly the left half of a 100x100 image.
        analysis = ShelfAnalyzer().analyze((100, 100), [det(0, 0, 50, 100)])
        assert analysis.occupancy_pct == pytest.approx(50.0)
        assert analysis.empty_area_pct == pytest.approx(50.0)

    def test_overlapping_boxes_not_double_counted(self):
        # Two identical boxes must not produce 100% occupancy.
        boxes = [det(0, 0, 50, 100), det(0, 0, 50, 100)]
        analysis = ShelfAnalyzer().analyze((100, 100), boxes)
        assert analysis.occupancy_pct == pytest.approx(50.0)

    def test_boxes_outside_image_are_clipped(self):
        analysis = ShelfAnalyzer().analyze((100, 100), [det(-50, -50, 50, 50)])
        assert analysis.occupancy_pct == pytest.approx(25.0)

    def test_full_coverage(self):
        analysis = ShelfAnalyzer().analyze((100, 100), [det(0, 0, 100, 100)])
        assert analysis.occupancy_pct == pytest.approx(100.0)


class TestLowStockRegions:
    def test_empty_cells_are_flagged(self):
        # 1x2 grid; only the left cell contains a product.
        analyzer = ShelfAnalyzer(grid_rows=1, grid_cols=2, low_stock_threshold=0.15)
        analysis = analyzer.analyze((100, 200), [det(0, 0, 100, 100)])
        low = analysis.low_stock_cells
        assert len(low) == 1
        assert (low[0].row, low[0].col) == (0, 1)
        assert low[0].coverage == pytest.approx(0.0)

    def test_well_stocked_cells_not_flagged(self):
        analyzer = ShelfAnalyzer(grid_rows=1, grid_cols=1, low_stock_threshold=0.15)
        analysis = analyzer.analyze((100, 100), [det(0, 0, 100, 100)])
        assert analysis.low_stock_cells == []

    def test_threshold_boundary(self):
        # Coverage exactly at the threshold must NOT be flagged (strict <).
        analyzer = ShelfAnalyzer(grid_rows=1, grid_cols=1, low_stock_threshold=0.25)
        analysis = analyzer.analyze((100, 100), [det(0, 0, 50, 50)])  # 25% coverage
        assert analysis.low_stock_cells == []


class TestDensity:
    def test_products_per_megapixel(self):
        # 1000x1000 = 1 MP image with 4 products -> density 4.0
        boxes = [det(i * 10, 0, i * 10 + 5, 5) for i in range(4)]
        analysis = ShelfAnalyzer().analyze((1000, 1000), boxes)
        assert analysis.density_per_megapixel == pytest.approx(4.0)


class TestInvalidInput:
    @pytest.mark.parametrize("shape", [None, (), (100,), (0, 100), (100, -5)])
    def test_invalid_image_shape_raises(self, shape):
        with pytest.raises(ShelfAnalysisError):
            ShelfAnalyzer().analyze(shape, [])

    def test_invalid_grid_raises(self):
        with pytest.raises(ShelfAnalysisError):
            ShelfAnalyzer(grid_rows=0, grid_cols=4)

    def test_invalid_threshold_raises(self):
        with pytest.raises(ShelfAnalysisError):
            ShelfAnalyzer(low_stock_threshold=1.5)


class TestToDict:
    def test_json_compatible_output(self):
        import json

        analyzer = ShelfAnalyzer(grid_rows=2, grid_cols=2)
        analysis = analyzer.analyze((100, 100), [det(0, 0, 50, 50)])
        data = analysis.to_dict()
        json.dumps(data)  # must not raise
        assert data["shelf_occupancy_pct"] == 25.0
        assert data["grid"] == {"rows": 2, "cols": 2}
        assert "not actual inventory" in data["note"]
