import base64
import binascii
import hashlib
import io
from dataclasses import dataclass, field
from urllib.parse import urlsplit

import httpx
from PIL import Image, ImageOps

from app.errors import ApiError

MAX_BYTES = 10 * 1024 * 1024
MAX_PIXELS = 40_000_000
FORMATS = ("PNG", "JPEG", "WEBP")
PREVIEW_SIDE = 1200


@dataclass(frozen=True)
class LoadedImage:
    data: bytes = field(repr=False)
    sha256: str


def check_image(data: bytes) -> LoadedImage:
    """Accepts only a readable PNG, JPEG or WebP within the size limits."""
    if len(data) > MAX_BYTES:
        raise ApiError("image_unavailable")
    try:
        with Image.open(io.BytesIO(data), formats=FORMATS) as image:
            if image.width * image.height > MAX_PIXELS:
                raise ApiError("image_unavailable")
            image.verify()
    except (OSError, SyntaxError, ValueError, Image.DecompressionBombError):
        raise ApiError("image_unavailable") from None
    return LoadedImage(data, hashlib.sha256(data).hexdigest())


def make_preview(data: bytes) -> bytes:
    """A smaller JPEG without metadata, for the public page."""
    check_image(data)
    try:
        with Image.open(io.BytesIO(data), formats=FORMATS) as source:
            image = ImageOps.exif_transpose(source)
            image.thumbnail((PREVIEW_SIDE, PREVIEW_SIDE))
            rgba = image.convert("RGBA")
            flat = Image.new("RGB", rgba.size, "white")
            flat.paste(rgba, mask=rgba.getchannel("A"))
    except (OSError, ValueError):
        raise ApiError("image_unavailable") from None
    out = io.BytesIO()
    flat.save(out, "JPEG", quality=82)
    return out.getvalue()


def is_own_image_url(url: str, supabase_url: str, image_path: str) -> bool:
    """True only for a signed link to this artwork's file on our own Supabase project."""
    try:
        got, own = urlsplit(url), urlsplit(supabase_url)
    except ValueError:
        return False
    return (
        got.scheme == "https"
        and got.netloc == own.netloc
        and got.path == f"/storage/v1/object/sign/artworks/{image_path}"
    )


async def download(
    http: httpx.AsyncClient, url: str, headers: dict[str, str] | None = None
) -> bytes:
    """Reads at most MAX_BYTES and never follows a redirect."""
    try:
        async with http.stream("GET", url, headers=headers, follow_redirects=False) as response:
            if response.status_code != 200:
                raise ApiError("image_unavailable")
            data = bytearray()
            async for chunk in response.aiter_bytes():
                data += chunk
                if len(data) > MAX_BYTES:
                    raise ApiError("image_unavailable")
            return bytes(data)
    except httpx.HTTPError:
        raise ApiError("image_unavailable") from None


def read_data_url(url: str) -> bytes:
    head, _, body = url.partition(",")
    if not head.startswith("data:image/") or not head.endswith(";base64"):
        raise ApiError("image_unavailable")
    try:
        return base64.b64decode(body, validate=True)
    except binascii.Error:
        raise ApiError("image_unavailable") from None
