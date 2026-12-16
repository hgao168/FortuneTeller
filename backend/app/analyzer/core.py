"""Shared building blocks for the palm analyzer modules.

Contains:
- The legal disclaimer string appended to every response.
- Image-bytes validation.
- Defensive JSON parsing helpers.
- A single multimodal OpenAI call helper used by both palm and match flows.
"""
from __future__ import annotations

import asyncio
import io
import json
import os
from typing import Any, Dict, List, Sequence

from PIL import Image, ImageOps


DISCLAIMER = (
    "This reading is for entertainment purposes only. It is not medical, "
    "financial, psychological, or legal advice."
)
DEFAULT_MODEL = "gpt-4o-mini"
TEMPERATURE = 0.8


class ProviderUnavailable(Exception):
    pass


def normalize_image(image_bytes: bytes) -> bytes:
    if not image_bytes:
        raise ValueError("Empty image payload")
    try:
        with Image.open(io.BytesIO(image_bytes), formats=("JPEG", "PNG")) as img:
            if img.width * img.height > 25_000_000 or getattr(img, "is_animated", False):
                raise ValueError
            img.thumbnail((1600, 1600))
            clean = ImageOps.exif_transpose(img).convert("RGB")
            clean.info.clear()
            output = io.BytesIO()
            clean.save(output, format="JPEG", quality=88)
            return output.getvalue()
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError) as exc:
        raise ValueError("Use a valid, still JPEG or PNG up to 25 megapixels.") from exc


async def prepare_photo(image_bytes: bytes) -> bytes:
    return await asyncio.to_thread(normalize_image, image_bytes)


def strip_json_fences(content: str) -> str:
    """Strip ```json ... ``` fences some models emit around JSON payloads."""
    cleaned = content.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.strip("`")
        if cleaned.lower().startswith("json"):
            cleaned = cleaned[4:].lstrip()
    return cleaned


def parse_json_payload(content: str) -> Dict[str, Any]:
    """Safe JSON load that always returns a dict (empty dict on any failure)."""
    try:
        data = json.loads(strip_json_fences(content))
        return data if isinstance(data, dict) else {}
    except Exception:  # noqa: BLE001
        return {}


async def call_openai_vision(prompt: str, images_b64: Sequence[str]) -> str:
    """Single entry point for multimodal OpenAI calls.

    Returns the raw string content from the model; callers parse it.
    """
    from openai import AsyncOpenAI

    content: List[Dict[str, Any]] = [{"type": "text", "text": prompt}]
    content.extend(
        {
            "type": "image_url",
            "image_url": {"url": f"data:image/jpeg;base64,{b64}"},
        }
        for b64 in images_b64
    )

    async with AsyncOpenAI(timeout=40, max_retries=0) as client:
        result = await asyncio.wait_for(client.chat.completions.create(
            model=os.getenv("FORTUNE_MODEL", DEFAULT_MODEL),
            messages=[{"role": "user", "content": content}],
            temperature=TEMPERATURE,
            store=False,
        ), timeout=45)
    return result.choices[0].message.content or ""
