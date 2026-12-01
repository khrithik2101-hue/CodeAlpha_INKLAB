import base64
import hashlib
import io
import threading
import time
from typing import Any, Dict, List, Optional

import numpy as np
import requests
from PIL import Image

from .config import MNIST_FILE, MNIST_SOURCE_NAME, MNIST_URL


def array_to_base64_png(arr: np.ndarray, scale: int = 1) -> str:
    """Convert a 2D uint8 grayscale array into a base64-encoded PNG data URL."""
    img = Image.fromarray(arr.astype(np.uint8), mode="L")
    if scale > 1:
        img = img.resize((img.width * scale, img.height * scale), Image.Resampling.NEAREST)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    encoded = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{encoded}"


class DatasetManager:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.status: str = "not_downloaded"  # not_downloaded | downloading | validating | ready | error
        self.progress: float = 0.0
        self.downloaded_bytes: int = 0
        self.total_bytes: int = 0
        self.error_message: Optional[str] = None
        self.integrity_valid: bool = False
        self.validation_details: Dict[str, Any] = {}
        self.sha256: Optional[str] = None
        self.loaded_from_cache: bool = False
        self.last_checked_at: Optional[str] = None

        self.x_train: Optional[np.ndarray] = None
        self.y_train: Optional[np.ndarray] = None
        self.x_test: Optional[np.ndarray] = None
        self.y_test: Optional[np.ndarray] = None
        self._distribution_cache: Optional[Dict[str, Any]] = None

    def initialize_on_startup(self) -> None:
        """Load from local cache if available; otherwise start automatic download in background."""
        if MNIST_FILE.exists():
            try:
                self._load_and_validate_file(from_cache=True)
                return
            except Exception:
                # Corrupted cache file: re-download automatically
                pass

        self.start_download_async(force=False)

    def start_download_async(self, force: bool = False) -> bool:
        with self._lock:
            if self.status in ("downloading", "validating"):
                return False
            if self.status == "ready" and not force and MNIST_FILE.exists():
                return False
            self.status = "downloading"
            self.progress = 0.0
            self.downloaded_bytes = 0
            self.total_bytes = 0
            self.error_message = None
            self.integrity_valid = False

        thread = threading.Thread(target=self._download_worker, args=(force,), daemon=True)
        thread.start()
        return True

    def _download_worker(self, force: bool) -> None:
        temp_file = MNIST_FILE.with_suffix(".npz.part")
        try:
            if MNIST_FILE.exists() and not force:
                self._load_and_validate_file(from_cache=True)
                return

            response = requests.get(MNIST_URL, stream=True, timeout=30)
            response.raise_for_status()
            total = int(response.headers.get("content-length", 0))

            with self._lock:
                self.total_bytes = total

            downloaded = 0
            with open(temp_file, "wb") as f:
                for chunk in response.iter_content(chunk_size=65536):
                    if not chunk:
                        continue
                    f.write(chunk)
                    downloaded += len(chunk)
                    with self._lock:
                        self.downloaded_bytes = downloaded
                        if total > 0:
                            self.progress = min(99.0, round((downloaded / total) * 100, 1))

            temp_file.replace(MNIST_FILE)
            self._load_and_validate_file(from_cache=False)
        except Exception as exc:
            if temp_file.exists():
                try:
                    temp_file.unlink()
                except OSError:
                    pass
            with self._lock:
                self.status = "error"
                self.error_message = f"Failed to download/load MNIST dataset: {exc}"
                self.integrity_valid = False

    def _compute_sha256(self) -> str:
        h = hashlib.sha256()
        with open(MNIST_FILE, "rb") as f:
            for block in iter(lambda: f.read(65536), b""):
                h.update(block)
        return h.hexdigest()

    def _load_and_validate_file(self, from_cache: bool) -> None:
        with self._lock:
            self.status = "validating"
            self.error_message = None

        if not MNIST_FILE.exists():
            raise FileNotFoundError(f"MNIST cache file not found at {MNIST_FILE}")

        with np.load(MNIST_FILE, allow_pickle=False) as data:
            required_keys = {"x_train", "y_train", "x_test", "y_test"}
            if not required_keys.issubset(set(data.files)):
                raise ValueError(f"Invalid MNIST archive keys: {data.files}")

            x_train = data["x_train"]
            y_train = data["y_train"]
            x_test = data["x_test"]
            y_test = data["y_test"]

        if x_train.shape != (60000, 28, 28) or y_train.shape != (60000,):
            raise ValueError(f"Unexpected train shapes: {x_train.shape}, {y_train.shape}")
        if x_test.shape != (10000, 28, 28) or y_test.shape != (10000,):
            raise ValueError(f"Unexpected test shapes: {x_test.shape}, {y_test.shape}")
        if np.isnan(x_train).any() or np.isnan(x_test).any():
            raise ValueError("Dataset contains NaN values")

        unique_labels = sorted(set(np.unique(y_train).tolist()) | set(np.unique(y_test).tolist()))
        if unique_labels != list(range(10)):
            raise ValueError(f"Expected labels 0-9, got {unique_labels}")

        sha256 = self._compute_sha256()
        file_size = MNIST_FILE.stat().st_size

        # Compute real class distribution
        train_counts = np.bincount(y_train, minlength=10).tolist()
        test_counts = np.bincount(y_test, minlength=10).tolist()
        total_counts = [train_counts[i] + test_counts[i] for i in range(10)]
        min_count = min(total_counts)
        max_count = max(total_counts)
        imbalance_ratio = round(max_count / min_count, 3) if min_count > 0 else 0.0

        dist_rows = [
            {
                "digit": str(i),
                "trainCount": int(train_counts[i]),
                "testCount": int(test_counts[i]),
                "totalCount": int(total_counts[i]),
                "sharePct": round((total_counts[i] / 70000.0) * 100, 2),
            }
            for i in range(10)
        ]

        distribution_summary = {
            "perClass": dist_rows,
            "minClassDigit": int(np.argmin(total_counts)),
            "minClassCount": int(min_count),
            "maxClassDigit": int(np.argmax(total_counts)),
            "maxClassCount": int(max_count),
            "imbalanceRatio": imbalance_ratio,
            "stdDev": round(float(np.std(total_counts)), 1),
        }

        with self._lock:
            self.x_train = x_train
            self.y_train = y_train
            self.x_test = x_test
            self.y_test = y_test
            self._distribution_cache = distribution_summary
            self.sha256 = sha256
            self.total_bytes = file_size
            self.downloaded_bytes = file_size
            self.progress = 100.0
            self.integrity_valid = True
            self.loaded_from_cache = from_cache
            self.last_checked_at = time.strftime("%Y-%m-%d %H:%M:%S")
            self.validation_details = {
                "trainShape": list(x_train.shape),
                "testShape": list(x_test.shape),
                "dtype": str(x_train.dtype),
                "pixelMin": int(x_train.min()),
                "pixelMax": int(x_train.max()),
                "classes": unique_labels,
                "sha256": sha256,
            }
            self.status = "ready"

    def reload_from_disk(self) -> Dict[str, Any]:
        if not MNIST_FILE.exists():
            self.start_download_async(force=False)
            return self.get_status()
        try:
            self._load_and_validate_file(from_cache=True)
        except Exception as exc:
            with self._lock:
                self.status = "error"
                self.error_message = str(exc)
                self.integrity_valid = False
        return self.get_status()

    def verify_integrity(self) -> Dict[str, Any]:
        if not MNIST_FILE.exists():
            with self._lock:
                self.status = "not_downloaded"
                self.integrity_valid = False
                self.error_message = "Dataset file is not cached locally yet."
            return self.get_status()
        return self.reload_from_disk()

    def get_status(self) -> Dict[str, Any]:
        with self._lock:
            file_exists = MNIST_FILE.exists()
            size_bytes = MNIST_FILE.stat().st_size if file_exists else self.downloaded_bytes
            return {
                "datasetName": "MNIST Handwritten Digits",
                "source": MNIST_SOURCE_NAME,
                "sourceUrl": MNIST_URL,
                "status": self.status,
                "progress": self.progress,
                "storagePath": str(MNIST_FILE),
                "fileExists": file_exists,
                "downloadedBytes": self.downloaded_bytes,
                "totalBytes": self.total_bytes,
                "sizeMB": round(size_bytes / (1024 * 1024), 2) if size_bytes else 0.0,
                "totalSamples": 70000 if self.status == "ready" else 0,
                "trainSamples": 60000 if self.status == "ready" else 0,
                "testSamples": 10000 if self.status == "ready" else 0,
                "imageDimensions": "28 × 28",
                "colorMode": "Grayscale (1 channel)",
                "classCount": 10,
                "integrityValid": self.integrity_valid,
                "loadedFromCache": self.loaded_from_cache,
                "lastCheckedAt": self.last_checked_at,
                "validationDetails": self.validation_details,
                "distribution": self._distribution_cache,
                "error": self.error_message,
            }

    def _get_split_arrays(self, split: str):
        if self.status != "ready" or self.x_train is None or self.x_test is None:
            raise RuntimeError("MNIST dataset is not ready yet.")
        if split == "test":
            return self.x_test, self.y_test
        return self.x_train, self.y_train

    def get_samples(
        self,
        split: str = "train",
        digit: Optional[int] = None,
        page: int = 1,
        page_size: int = 24,
        search_index: Optional[int] = None,
    ) -> Dict[str, Any]:
        images, labels = self._get_split_arrays(split)
        indices = np.arange(len(labels))
        if digit is not None:
            indices = indices[labels == digit]
        if search_index is not None:
            indices = indices[indices == search_index]

        total_matching = int(len(indices))
        page = max(1, page)
        page_size = max(1, min(60, page_size))
        start = (page - 1) * page_size
        end = start + page_size
        selected = indices[start:end]

        items: List[Dict[str, Any]] = []
        for idx in selected:
            img = images[idx]
            items.append(
                {
                    "id": f"{split.upper()}-{int(idx):05d}",
                    "index": int(idx),
                    "split": split,
                    "label": int(labels[idx]),
                    "dimensions": "28 × 28",
                    "meanIntensity": round(float(img.mean()), 1),
                    "maxIntensity": int(img.max()),
                    "image": array_to_base64_png(img, scale=4),
                }
            )

        return {
            "split": split,
            "digit": digit,
            "page": page,
            "pageSize": page_size,
            "totalMatching": total_matching,
            "totalPages": max(1, (total_matching + page_size - 1) // page_size),
            "items": items,
        }

    def get_random_samples(
        self, count: int = 24, split: str = "train", digit: Optional[int] = None
    ) -> Dict[str, Any]:
        images, labels = self._get_split_arrays(split)
        indices = np.arange(len(labels))
        if digit is not None:
            indices = indices[labels == digit]
        count = max(1, min(60, count, len(indices)))
        chosen = np.random.choice(indices, size=count, replace=False)

        items = [
            {
                "id": f"{split.upper()}-{int(idx):05d}",
                "index": int(idx),
                "split": split,
                "label": int(labels[idx]),
                "dimensions": "28 × 28",
                "meanIntensity": round(float(images[idx].mean()), 1),
                "maxIntensity": int(images[idx].max()),
                "image": array_to_base64_png(images[idx], scale=4),
            }
            for idx in chosen
        ]
        return {"split": split, "digit": digit, "items": items}

    def get_sample_detail(self, split: str, index: int) -> Dict[str, Any]:
        images, labels = self._get_split_arrays(split)
        if index < 0 or index >= len(labels):
            raise IndexError(f"Sample index {index} out of range for split '{split}'")
        img = images[index]
        active_pixels = int(np.sum(img > 0))
        return {
            "id": f"{split.upper()}-{index:05d}",
            "index": index,
            "split": split,
            "label": int(labels[index]),
            "dimensions": "28 × 28",
            "width": 28,
            "height": 28,
            "image": array_to_base64_png(img, scale=6),
            "pixelMatrix": img.astype(int).tolist(),
            "stats": {
                "min": int(img.min()),
                "max": int(img.max()),
                "mean": round(float(img.mean()), 2),
                "std": round(float(img.std()), 2),
                "activePixels": active_pixels,
                "sparsityPct": round((1 - active_pixels / 784.0) * 100, 1),
            },
        }


dataset_manager = DatasetManager()
