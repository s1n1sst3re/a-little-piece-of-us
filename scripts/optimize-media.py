#!/usr/bin/env python3
"""Generate responsive WebP derivatives while preserving every original photo."""

from __future__ import annotations

import json
from pathlib import Path
from urllib.parse import quote

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
PHOTO_DIR = ROOT / "assets" / "photos"
OUTPUT_DIR = PHOTO_DIR / "optimized"
TARGET_WIDTHS = (480, 960)
SUPPORTED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff"}

def webp_path(source: Path, width: int) -> Path:
    return OUTPUT_DIR / f"{source.stem}-{width}.webp"

def main() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    manifest: dict[str, dict[str, str]] = {}
    created = 0

    sources = sorted(
        path for path in PHOTO_DIR.iterdir()
        if path.is_file() and path.suffix.lower() in SUPPORTED_EXTENSIONS
    )

    for source in sources:
        try:
            with Image.open(source) as opened:
                image = ImageOps.exif_transpose(opened)
                has_alpha = image.mode in ("RGBA", "LA") or "transparency" in image.info
                image = image.convert("RGBA" if has_alpha else "RGB")
                original_width, original_height = image.size
                variants: list[str] = []

                for target_width in TARGET_WIDTHS:
                    if original_width < target_width:
                        continue
                    target_height = max(1, round(original_height * target_width / original_width))
                    resized = image.resize(
                        (target_width, target_height),
                        Image.Resampling.LANCZOS,
                    )
                    destination = webp_path(source, target_width)
                    resized.save(
                        destination,
                        "WEBP",
                        quality=80,
                        method=6,
                        exact=has_alpha,
                    )
                    encoded_path = quote(
                        destination.relative_to(ROOT).as_posix(),
                        safe="/-_.",
                    )
                    variants.append(f"./{encoded_path} {target_width}w")
                    created += 1

                if variants:
                    manifest[source.name] = {
                        "srcset": ", ".join(variants),
                        "sizes": "(max-width: 760px) 82vw, (max-width: 1080px) 42vw, 420px",
                    }
        except Exception as error:  # Keep a bad/unreadable source out of the manifest.
            print(f"Skipping {source.name}: {error}")

    manifest_path = OUTPUT_DIR / "manifest.json"
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Created {created} WebP variants for {len(manifest)} source images.")

if __name__ == "__main__":
    main()
