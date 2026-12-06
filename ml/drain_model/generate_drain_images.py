"""Module 2: Synthetic Urban Storm-Drain Image Dataset Generator.

Generates 224x224 images across 3 classes matching PDF Figure 3:
  0: clean
  1: partial (Partially Blocked)
  2: blocked (Blocked / Overflowing)

If you have real Kaggle/Roboflow/phone photos, place them in:
  data/drain_images/clean/
  data/drain_images/partial/
  data/drain_images/blocked/
"""

from __future__ import annotations

import argparse
from pathlib import Path
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT_DIR = Path(__file__).resolve().parents[2]
IMG_DIR = ROOT_DIR / "data" / "drain_images"
CLASSES = ["clean", "partial", "blocked"]


def _base_road_and_grate(rng: random.Random, np_rng: np.random.Generator, size: int = 224) -> tuple[Image.Image, tuple[int, int, int, int]]:
    """Render asphalt/concrete background with a perspective/top-down storm drain grate."""
    base_tone = rng.randint(105, 145)
    noise = np_rng.normal(0, 12, (size, size, 3))
    arr = np.clip(base_tone + noise, 40, 210).astype(np.uint8)
    img = Image.fromarray(arr, mode="RGB")
    draw = ImageDraw.Draw(img, "RGBA")

    # Curb line
    curb_y = rng.randint(24, 52)
    draw.rectangle([0, 0, size, curb_y], fill=(base_tone + 25, base_tone + 22, base_tone + 18, 255))
    draw.line([0, curb_y, size, curb_y], fill=(60, 60, 65, 255), width=3)

    # Drain pit & metal frame
    gx1 = rng.randint(36, 54)
    gy1 = rng.randint(curb_y + 18, curb_y + 34)
    gx2 = size - rng.randint(36, 54)
    gy2 = size - rng.randint(28, 46)

    draw.rectangle([gx1 - 6, gy1 - 6, gx2 + 6, gy2 + 6], fill=(70, 72, 75, 255))
    draw.rectangle([gx1, gy1, gx2, gy2], fill=(22, 24, 28, 255))

    # Metal grate bars
    n_bars = rng.randint(6, 9)
    bar_color = (95, 98, 105, 255)
    for i in range(n_bars):
        bx = gx1 + int((gx2 - gx1) * (i + 0.5) / n_bars)
        draw.rectangle([bx - 3, gy1, bx + 3, gy2], fill=bar_color)

    # Cross bar
    mid_y = (gy1 + gy2) // 2
    draw.rectangle([gx1, mid_y - 4, gx2, mid_y + 4], fill=(85, 88, 95, 255))

    return img, (gx1, gy1, gx2, gy2)


def _draw_debris_item(draw: ImageDraw.ImageDraw, rng: random.Random, cx: int, cy: int, scale: float = 1.0) -> None:
    """Draw a leaf, plastic wrapper, or silt clump."""
    kind = rng.choice(["leaf", "plastic", "silt", "twig"])
    r = int(rng.randint(8, 18) * scale)
    if kind == "leaf":
        color = rng.choice([(130, 105, 42, 235), (85, 115, 45, 235), (155, 110, 48, 235)])
        draw.ellipse([cx - r, cy - r // 2, cx + r, cy + r // 2], fill=color)
    elif kind == "plastic":
        color = rng.choice([(225, 228, 235, 230), (65, 135, 210, 220), (210, 75, 65, 220), (235, 200, 60, 220)])
        pts = [
            (cx - r, cy - r // 2),
            (cx + r // 2, cy - r),
            (cx + r, cy + r // 3),
            (cx - r // 3, cy + r),
        ]
        draw.polygon(pts, fill=color)
    elif kind == "silt":
        color = (115, 92, 62, 235)
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=color)
    else:
        draw.line([cx - r, cy - r // 2, cx + r, cy + r // 2], fill=(92, 68, 42, 240), width=3)


def generate_image(cls: str, seed: int) -> Image.Image:
    rng = random.Random(seed)
    np_rng = np.random.default_rng(seed)
    img, (gx1, gy1, gx2, gy2) = _base_road_and_grate(rng, np_rng)
    draw = ImageDraw.Draw(img, "RGBA")

    if cls == "clean":
        # Maybe 0-2 tiny specks far from grate
        for _ in range(rng.randint(0, 2)):
            _draw_debris_item(draw, rng, rng.randint(20, 200), rng.randint(15, 210), scale=0.45)

    elif cls == "partial":
        # Moderate debris over 30-55% of the grate + small shallow puddle
        for _ in range(rng.randint(8, 15)):
            cx = rng.randint(gx1, gx2)
            cy = rng.randint(gy1, gy2)
            _draw_debris_item(draw, rng, cx, cy, scale=rng.uniform(0.75, 1.15))
        # Small puddle edge
        px = rng.randint(gx1 - 15, gx1 + 30)
        py = rng.randint(gy1, gy2)
        draw.ellipse([px - 28, py - 18, px + 34, py + 22], fill=(55, 85, 110, 120))

    elif cls == "blocked":
        # Standing murky floodwater covering grate and surrounding road
        draw.ellipse([gx1 - 35, gy1 - 22, gx2 + 35, gy2 + 32], fill=(48, 72, 92, 165))
        draw.ellipse([gx1 - 18, gy1 - 10, gx2 + 22, gy2 + 18], fill=(65, 82, 74, 150))
        # Heavy garbage & silt accumulation
        for _ in range(rng.randint(22, 34)):
            cx = rng.randint(gx1 - 10, gx2 + 10)
            cy = rng.randint(gy1 - 6, gy2 + 10)
            _draw_debris_item(draw, rng, cx, cy, scale=rng.uniform(0.9, 1.45))
        # Water ripple highlights
        for _ in range(rng.randint(4, 7)):
            rx = rng.randint(gx1, gx2)
            ry = rng.randint(gy1, gy2)
            rw = rng.randint(14, 30)
            draw.arc([rx - rw, ry - 6, rx + rw, ry + 6], 0, 180, fill=(175, 205, 225, 140), width=2)

    # Slight camera blur / lighting variation
    if rng.random() < 0.35:
        img = img.filter(ImageFilter.GaussianBlur(radius=rng.uniform(0.4, 0.9)))
    return img


def generate_dataset(per_class: int = 90) -> None:
    IMG_DIR.mkdir(parents=True, exist_ok=True)
    seed_counter = 1000
    for cls in CLASSES:
        cls_dir = IMG_DIR / cls
        cls_dir.mkdir(parents=True, exist_ok=True)
        existing = list(cls_dir.glob("*.png")) + list(cls_dir.glob("*.jpg"))
        if len(existing) >= per_class:
            print(f"[Dataset] {cls}: already has {len(existing)} images, skipping generation.")
            continue
        for i in range(per_class):
            img = generate_image(cls, seed_counter)
            seed_counter += 1
            img.save(cls_dir / f"{cls}_{i:04d}.png")
        print(f"[Dataset] Generated {per_class} images for '{cls}' in {cls_dir}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--per-class", type=int, default=90, help="Images per class (default 90)")
    args = parser.parse_args()
    generate_dataset(per_class=args.per_class)
