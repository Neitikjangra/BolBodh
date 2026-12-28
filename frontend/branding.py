"""Shared BolBodh logo loading for the browser tab and app sidebar."""

from __future__ import annotations

import base64
from functools import lru_cache
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageChops

_LOGO_PATH = Path(__file__).parent / "assets" / "bolbodh_spoken.png"


def load_brand_image() -> Image.Image:
    """Load the supplied logo and trim its surrounding whitespace in memory."""
    with Image.open(_LOGO_PATH) as source:
        image = source.convert("RGBA")

    white = Image.new("RGB", image.size, (255, 255, 255))
    difference = ImageChops.difference(image.convert("RGB"), white).convert("L")
    bounds = difference.point(lambda value: 255 if value > 15 else 0).getbbox()
    return image.crop(bounds) if bounds else image


@lru_cache(maxsize=1)
def brand_image_data_uri() -> str:
    """Return the cropped logo as a self-contained image for accessible HTML."""
    buffer = BytesIO()
    load_brand_image().save(buffer, format="PNG")
    encoded = base64.b64encode(buffer.getvalue()).decode("ascii")
    return f"data:image/png;base64,{encoded}"
