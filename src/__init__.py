"""Smart Retail Shelf Monitoring System — core package.

Modules:
    detector          YOLO-based product detection
    tracker           Multi-object tracking for video input
    counter           Product counting utilities
    shelf_analyzer    Shelf occupancy / low-stock region analysis
    visualizer        Annotated image/video rendering
    report_generator  JSON / CSV report output
    evaluator         Optional precision/recall evaluation against labels
"""

__version__ = "1.0.0"
