# Sample Data

## Sample images (`data/sample_images/`)

Both images come from Wikimedia Commons under licenses that permit reuse:

| File | Source | Author | License |
| --- | --- | --- | --- |
| `shelf_1.jpg` | [Bottles and cans on a shelf.jpg](https://commons.wikimedia.org/wiki/File:Bottles_and_cans_on_a_shelf.jpg) | www.Pixel.la Free Stock Photos | CC0 (public domain dedication) |
| `shelf_2.jpg` | [Soft drink shelf.JPG](https://commons.wikimedia.org/wiki/File:Soft_drink_shelf.JPG) | SMC (English Wikipedia) | Public domain |

Both photos show beverage shelves. They were chosen deliberately: the
default COCO-pretrained model recognizes the `bottle` class, so these
images demonstrate real detections without any custom training.

## Sample videos (`data/sample_videos/`)

Freely-licensed retail shelf *videos* are hard to find, so the sample
video `shelf_pan.mp4` is generated from `shelf_1.jpg` by panning a crop
window across the photo (see `scripts/make_sample_video.py`). Products
enter and leave the frame during the pan, which exercises the ByteTrack
multi-object tracking and unique-object counting.

Regenerate it (or create variants) with:

```bash
python scripts/make_sample_video.py --image data/sample_images/shelf_1.jpg \
    --output data/sample_videos/shelf_pan.mp4
```

## Using your own data

Place your own shelf photos in `data/sample_images/` and videos in
`data/sample_videos/`, then run, for example:

```bash
python main.py --input data/sample_images/my_shelf.jpg
python main.py --input data/sample_videos/my_shelf.mp4 --mode video
```

## Data limitations

- Two sample images is a demonstration set, not an evaluation dataset.
- No ground-truth annotations ship with the samples, so quantitative
  detection metrics (precision/recall/mAP) cannot be computed on them
  unless you annotate them yourself (see `--labels` in the main README).
- The synthetic pan video contains camera motion but no object motion
  (products do not move relative to each other).
- The COCO-pretrained model only detects generic classes (see
  `models/README.md`); shelves without COCO-class products will yield few
  or no detections until a custom retail model is plugged in.
