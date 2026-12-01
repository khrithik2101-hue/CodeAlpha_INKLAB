import base64
import io
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


def _encode_gray_png(arr: np.ndarray, preview_size: int = 140) -> str:
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), mode="L")
    if preview_size and (img.width < preview_size or img.height < preview_size):
        scale_mode = (
            Image.Resampling.NEAREST if img.width <= 32 else Image.Resampling.BILINEAR
        )
        img = img.resize((preview_size, preview_size), scale_mode)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return f"data:image/png;base64,{base64.b64encode(buf.getvalue()).decode('ascii')}"


def _encode_rgb_png(img: Image.Image, max_dim: int = 220) -> str:
    copy = img.copy()
    copy.thumbnail((max_dim, max_dim), Image.Resampling.BILINEAR)
    buf = io.BytesIO()
    copy.save(buf, format="PNG")
    return f"data:image/png;base64,{base64.b64encode(buf.getvalue()).decode('ascii')}"


def decode_image_bytes(raw_bytes: bytes) -> Image.Image:
    """Decode uploaded image bytes safely."""
    try:
        img = Image.open(io.BytesIO(raw_bytes))
        img.load()
        return img
    except Exception as exc:
        raise ValueError(f"Invalid or corrupted image file: {exc}") from exc


def decode_data_url(data_url: str) -> bytes:
    if "," in data_url:
        _, b64 = data_url.split(",", 1)
    else:
        b64 = data_url
    try:
        return base64.b64decode(b64)
    except Exception as exc:
        raise ValueError(f"Invalid base64 image payload: {exc}") from exc


def _connected_components_8(mask: np.ndarray) -> List[Dict[str, int]]:
    """Fast pure-NumPy/Python 8-connected component finder on a downsampled mask."""
    h, w = mask.shape
    visited = np.zeros((h, w), dtype=bool)
    components: List[Dict[str, int]] = []

    ys, xs = np.where(mask)
    if len(ys) == 0:
        return components

    for start_y, start_x in zip(ys.tolist(), xs.tolist()):
        if visited[start_y, start_x]:
            continue
        stack = [(start_y, start_x)]
        visited[start_y, start_x] = True
        area = 0
        min_x = max_x = start_x
        min_y = max_y = start_y

        while stack:
            cy, cx = stack.pop()
            area += 1
            if cx < min_x:
                min_x = cx
            if cx > max_x:
                max_x = cx
            if cy < min_y:
                min_y = cy
            if cy > max_y:
                max_y = cy

            for ny in range(max(0, cy - 1), min(h, cy + 2)):
                for nx in range(max(0, cx - 1), min(w, cx + 2)):
                    if mask[ny, nx] and not visited[ny, nx]:
                        visited[ny, nx] = True
                        stack.append((ny, nx))

        components.append(
            {
                "area": area,
                "min_x": min_x,
                "min_y": min_y,
                "max_x": max_x,
                "max_y": max_y,
                "width": max_x - min_x + 1,
                "height": max_y - min_y + 1,
            }
        )
    return components


def _validate_foreground(fg_gray: np.ndarray) -> Tuple[bool, Optional[str], Dict[str, Any]]:
    """Validate that the normalized foreground image contains a single meaningful digit."""
    h, w = fg_gray.shape
    total_pixels = h * w

    # Binary foreground mask above noise floor
    fg_mask = fg_gray > 35
    fg_count = int(np.sum(fg_mask))
    fg_ratio = fg_count / float(total_pixels)
    max_intensity = float(fg_gray.max())

    if fg_count < 16 or max_intensity < 35:
        return (
            False,
            "No meaningful handwritten stroke detected. Please draw a clear digit (0–9) or upload a clearer image.",
            {"fgPixels": fg_count, "fgRatio": round(fg_ratio, 4), "components": 0},
        )

    if fg_ratio > 0.78:
        return (
            False,
            "Image contains excessive dense foreground or background clutter (>78% coverage). Provide a clean single digit.",
            {"fgPixels": fg_count, "fgRatio": round(fg_ratio, 4), "components": 0},
        )

    # Downsample to max 64x64 for fast component analysis to detect multi-digit / non-digit clutter
    small = Image.fromarray(fg_gray.astype(np.uint8), mode="L")
    small.thumbnail((64, 64), Image.Resampling.BILINEAR)
    small_arr = np.asarray(small, dtype=np.uint8)
    components = _connected_components_8(small_arr > 38)

    if not components:
        return (
            False,
            "Unable to isolate foreground digit strokes.",
            {"fgPixels": fg_count, "fgRatio": round(fg_ratio, 4), "components": 0},
        )

    max_area = max(c["area"] for c in components)
    # Significant components are those at least 18% of the largest component and >= 10 pixels
    major_components = [
        c for c in components if c["area"] >= max(10, int(max_area * 0.18))
    ]

    # Check if there are many scattered clutter objects (typical of non-digit photos)
    if len(major_components) >= 5:
        return (
            False,
            f"Detected {len(major_components)} separate foreground objects. Image looks like non-digit clutter or text rather than a single digit.",
            {
                "fgPixels": fg_count,
                "fgRatio": round(fg_ratio, 4),
                "components": len(major_components),
            },
        )

    # Check if there are multiple horizontally separated digits (e.g. "42" or "123")
    if len(major_components) >= 2:
        sorted_c = sorted(major_components, key=lambda c: c["min_x"])
        separate_digits = 1
        prev_max_x = sorted_c[0]["max_x"]
        for comp in sorted_c[1:]:
            gap = comp["min_x"] - prev_max_x
            # Allow multi-stroke digits like 4, 5, 7 where strokes overlap or stay close in X
            if gap > 4:
                separate_digits += 1
            prev_max_x = max(prev_max_x, comp["max_x"])

        if separate_digits >= 2:
            return (
                False,
                "Multiple horizontally separated digits detected. Please input a single digit (0–9).",
                {
                    "fgPixels": fg_count,
                    "fgRatio": round(fg_ratio, 4),
                    "components": separate_digits,
                },
            )

    return (
        True,
        None,
        {
            "fgPixels": fg_count,
            "fgRatio": round(fg_ratio, 4),
            "components": len(major_components),
        },
    )


def preprocess_digit_image(
    raw_bytes: bytes,
    inner_size: int = 20,
    noise_threshold: int = 22,
    center_by_mass: bool = True,
    auto_invert: bool = True,
    boost_thin_strokes: bool = True,
) -> Dict[str, Any]:
    """
    Full 10-stage MNIST-compatible preprocessing pipeline.
    Returns validation status, tensor shape (1, 28, 28, 1), 28x28 matrix, and all 10 stage previews.
    """
    inner_size = max(14, min(24, int(inner_size)))
    noise_threshold = max(0, min(80, int(noise_threshold)))

    pil_img = decode_image_bytes(raw_bytes)

    # Composite alpha cleanly onto warm paper white if image has transparency
    if pil_img.mode in ("RGBA", "LA") or ("transparency" in pil_img.info):
        rgba = pil_img.convert("RGBA")
        # Detect average RGB of non-transparent pixels to choose sensible backdrop
        arr_rgba = np.asarray(rgba)
        alpha = arr_rgba[:, :, 3]
        opaque = arr_rgba[alpha > 20][:, :3]
        bg_color = (0, 0, 0, 255) if (len(opaque) > 0 and opaque.mean() > 140) else (255, 255, 255, 255)
        backdrop = Image.new("RGBA", rgba.size, bg_color)
        original_rgb = Image.alpha_composite(backdrop, rgba).convert("RGB")
    else:
        original_rgb = pil_img.convert("RGB")

    # Constrain huge uploaded photos to max 512px while preserving aspect ratio
    if max(original_rgb.size) > 512:
        original_rgb.thumbnail((512, 512), Image.Resampling.LANCZOS)

    orig_w, orig_h = original_rgb.size
    stage_1_original = _encode_rgb_png(original_rgb)

    # Stage 2: Grayscale conversion
    gray_img = original_rgb.convert("L")
    gray_arr = np.asarray(gray_img, dtype=np.float32)
    stage_2_grayscale = _encode_gray_png(gray_arr, preview_size=160)

    # Detect polarity via border median
    border_pixels = np.concatenate(
        [
            gray_arr[:3, :].ravel(),
            gray_arr[-3:, :].ravel(),
            gray_arr[:, :3].ravel(),
            gray_arr[:, -3:].ravel(),
        ]
    )
    border_median = float(np.median(border_pixels))
    polarity_inverted = False

    working = gray_arr.copy()
    if auto_invert and border_median > 127.0:
        working = 255.0 - working
        polarity_inverted = True

    # Background floor subtraction & dynamic contrast normalization
    bg_floor = float(np.percentile(working, 15))
    working = np.clip(working - bg_floor, 0.0, 255.0)
    peak = float(working.max())
    if peak > 15.0:
        working = (working / peak) * 255.0

    # Suppress noise below threshold
    fg_arr = np.where(working > noise_threshold, working, 0.0).astype(np.float32)
    stage_3_foreground = _encode_gray_png(fg_arr, preview_size=160)

    # Validate meaningful single digit before cropping/predicting
    is_valid, error_msg, validation_stats = _validate_foreground(fg_arr)
    if not is_valid:
        return {
            "valid": False,
            "error": error_msg,
            "validationStats": validation_stats,
            "polarityInverted": polarity_inverted,
            "originalDimensions": f"{orig_w} × {orig_h}",
            "stages": [
                {
                    "step": 1,
                    "name": "Original Drawing",
                    "dimensions": f"{orig_w} × {orig_h}",
                    "description": "Decoded input image before grayscale conversion.",
                    "image": stage_1_original,
                },
                {
                    "step": 2,
                    "name": "Grayscale Image",
                    "dimensions": f"{orig_w} × {orig_h}",
                    "description": "Luminance conversion prior to polarity normalization.",
                    "image": stage_2_grayscale,
                },
                {
                    "step": 3,
                    "name": "Foreground Detection",
                    "dimensions": f"{orig_w} × {orig_h}",
                    "description": error_msg or "Foreground validation failed.",
                    "image": stage_3_foreground,
                },
            ],
        }

    # Stage 4: Bounding Box detection
    ys, xs = np.where(fg_arr > 25)
    x_min, x_max = int(xs.min()), int(xs.max())
    y_min, y_max = int(ys.min()), int(ys.max())
    crop_w = x_max - x_min + 1
    crop_h = y_max - y_min + 1

    bbox_vis = Image.fromarray(fg_arr.astype(np.uint8), mode="L").convert("RGB")
    draw = ImageDraw.Draw(bbox_vis)
    stroke_px = max(2, int(min(orig_w, orig_h) / 90))
    draw.rectangle([x_min, y_min, x_max, y_max], outline=(217, 119, 69), width=stroke_px)
    stage_4_bbox = _encode_rgb_png(bbox_vis)

    # Stage 5: Cropped image (tight crop preserving aspect ratio)
    cropped = fg_arr[y_min : y_max + 1, x_min : x_max + 1]
    stage_5_cropped = _encode_gray_png(cropped, preview_size=140)

    # Gentle stroke thickness normalization for very thin strokes relative to crop size
    crop_pil = Image.fromarray(cropped.astype(np.uint8), mode="L")
    fg_density = float(np.mean(cropped > 40))
    if boost_thin_strokes and max(crop_w, crop_h) > 48 and fg_density < 0.14:
        k = 5 if max(crop_w, crop_h) > 140 else 3
        crop_pil = crop_pil.filter(ImageFilter.MaxFilter(size=k))

    # Stage 6: Aspect-ratio preserved resize into inner_size x inner_size box
    scale = inner_size / float(max(crop_w, crop_h))
    new_w = max(1, int(round(crop_w * scale)))
    new_h = max(1, int(round(crop_h * scale)))
    resized_pil = crop_pil.resize((new_w, new_h), Image.Resampling.LANCZOS)
    resized_arr = np.asarray(resized_pil, dtype=np.float32)

    # Re-stretch peak contrast cleanly after resampling
    r_max = float(resized_arr.max())
    if r_max > 0:
        resized_arr = (resized_arr / r_max) * 255.0
    stage_6_resized = _encode_gray_png(resized_arr, preview_size=140)

    # Stage 7: Padded 28x28 (geometric padding)
    padded_arr = np.zeros((28, 28), dtype=np.float32)
    pad_x = (28 - new_w) // 2
    pad_y = (28 - new_h) // 2
    padded_arr[pad_y : pad_y + new_h, pad_x : pad_x + new_w] = resized_arr
    stage_7_padded = _encode_gray_png(padded_arr, preview_size=140)

    # Stage 8: Centered by center of mass (MNIST standard)
    mass_total = float(padded_arr.sum())
    if center_by_mass and mass_total > 0:
        yy, xx = np.indices((28, 28))
        cy = float((yy * padded_arr).sum() / mass_total)
        cx = float((xx * padded_arr).sum() / mass_total)
        shift_x = int(round(13.5 - cx))
        shift_y = int(round(13.5 - cy))

        centered_arr = np.zeros((28, 28), dtype=np.float32)
        src_x0 = max(0, -shift_x)
        src_x1 = min(28, 28 - shift_x)
        src_y0 = max(0, -shift_y)
        src_y1 = min(28, 28 - shift_y)

        dst_x0 = max(0, shift_x)
        dst_x1 = min(28, 28 + shift_x)
        dst_y0 = max(0, shift_y)
        dst_y1 = min(28, 28 + shift_y)

        if src_x1 > src_x0 and src_y1 > src_y0:
            centered_arr[dst_y0:dst_y1, dst_x0:dst_x1] = padded_arr[src_y0:src_y1, src_x0:src_x1]
    else:
        centered_arr = padded_arr.copy()

    # Compute final center of mass after shift
    final_mass = float(centered_arr.sum())
    if final_mass > 0:
        yy, xx = np.indices((28, 28))
        final_cy = round(float((yy * centered_arr).sum() / final_mass), 2)
        final_cx = round(float((xx * centered_arr).sum() / final_mass), 2)
    else:
        final_cx, final_cy = 13.5, 13.5

    stage_8_centered = _encode_gray_png(centered_arr, preview_size=140)

    # Stage 9: Normalized image [0.0, 1.0]
    normalized = np.clip(centered_arr / 255.0, 0.0, 1.0).astype(np.float32)
    stage_9_normalized = _encode_gray_png(normalized * 255.0, preview_size=140)

    # Stage 10: Final 28x28 model input tensor (1, 28, 28, 1)
    model_tensor = normalized.reshape(1, 28, 28, 1)
    assert model_tensor.shape == (1, 28, 28, 1), f"Invalid tensor shape {model_tensor.shape}"
    assert model_tensor.dtype == np.float32
    assert np.isfinite(model_tensor).all()

    stage_10_final = _encode_gray_png(normalized * 255.0, preview_size=168)

    stages = [
        {
            "step": 1,
            "name": "Original Drawing",
            "dimensions": f"{orig_w} × {orig_h}",
            "description": "Raw decoded canvas or uploaded image.",
            "image": stage_1_original,
        },
        {
            "step": 2,
            "name": "Grayscale Image",
            "dimensions": f"{orig_w} × {orig_h}",
            "description": "Converted to 8-bit single-channel luminance.",
            "image": stage_2_grayscale,
        },
        {
            "step": 3,
            "name": "Foreground Detection",
            "dimensions": f"{orig_w} × {orig_h}",
            "description": (
                "Background inverted to dark polarity & noise-filtered."
                if polarity_inverted
                else "Dark background preserved & noise floor removed."
            ),
            "image": stage_3_foreground,
        },
        {
            "step": 4,
            "name": "Bounding Box",
            "dimensions": f"{crop_w} × {crop_h} ROI",
            "description": f"Tight foreground region detected at ({x_min}, {y_min})–({x_max}, {y_max}).",
            "image": stage_4_bbox,
        },
        {
            "step": 5,
            "name": "Cropped Image",
            "dimensions": f"{crop_w} × {crop_h}",
            "description": "Excess whitespace removed around the digit.",
            "image": stage_5_cropped,
        },
        {
            "step": 6,
            "name": "Resized Image",
            "dimensions": f"{new_w} × {new_h}",
            "description": f"Aspect-ratio preserved scaling into {inner_size}×{inner_size} inner frame.",
            "image": stage_6_resized,
        },
        {
            "step": 7,
            "name": "Padded Image",
            "dimensions": "28 × 28",
            "description": "Zero-padded to standard 28×28 canvas dimensions.",
            "image": stage_7_padded,
        },
        {
            "step": 8,
            "name": "Centered Image",
            "dimensions": "28 × 28",
            "description": f"Shifted by intensity center-of-mass ({final_cx}, {final_cy}).",
            "image": stage_8_centered,
        },
        {
            "step": 9,
            "name": "Normalized Image",
            "dimensions": "28 × 28 [0.0–1.0]",
            "description": "Pixel intensities scaled to float32 [0.0, 1.0].",
            "image": stage_9_normalized,
        },
        {
            "step": 10,
            "name": "Final 28 × 28 Model Input",
            "dimensions": "(1, 28, 28, 1)",
            "description": "Verified float32 tensor ready for Neural Network / CNN inference.",
            "image": stage_10_final,
        },
    ]

    return {
        "valid": True,
        "error": None,
        "tensor": model_tensor,
        "pixelMatrix": np.round(centered_arr).astype(int).tolist(),
        "normalizedMatrix": np.round(normalized, 3).tolist(),
        "stages": stages,
        "metadata": {
            "originalDimensions": f"{orig_w} × {orig_h}",
            "croppedDimensions": f"{crop_w} × {crop_h}",
            "resizedDimensions": f"{new_w} × {new_h}",
            "finalShape": "(1, 28, 28, 1)",
            "dtype": "float32",
            "polarityInverted": polarity_inverted,
            "aspectRatio": round(crop_w / float(max(1, crop_h)), 2),
            "centerOfMass": {"x": final_cx, "y": final_cy},
            "activePixels28x28": int(np.sum(normalized > 0.05)),
            "meanIntensity": round(float(normalized.mean()), 4),
            "maxIntensity": round(float(normalized.max()), 4),
            "tensorVerified": True,
        },
        "validationStats": validation_stats,
    }
