import json
import threading
import time
import uuid
from typing import Any, Dict, List, Optional

from .config import BENCHMARK_FILE, HISTORY_FILE


class StorageStore:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._ensure_files()

    def _ensure_files(self) -> None:
        if not HISTORY_FILE.exists():
            HISTORY_FILE.write_text("[]", encoding="utf-8")
        if not BENCHMARK_FILE.exists():
            BENCHMARK_FILE.write_text("[]", encoding="utf-8")

    def _read_json(self, path) -> List[Dict[str, Any]]:
        try:
            text = path.read_text(encoding="utf-8").strip()
            data = json.loads(text) if text else []
            return data if isinstance(data, list) else []
        except Exception:
            return []

    def _write_json(self, path, data: List[Dict[str, Any]]) -> None:
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(data, indent=2), encoding="utf-8")
        tmp.replace(path)

    # ---------------- Prediction History ----------------
    def add_prediction(self, record: Dict[str, Any]) -> Dict[str, Any]:
        with self._lock:
            items = self._read_json(HISTORY_FILE)
            entry = {
                "id": f"pred-{uuid.uuid4().hex[:8]}",
                "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
                "feedback": "unmarked",  # unmarked | correct | incorrect
                **record,
            }
            items.insert(0, entry)
            # Cap at 500 entries to keep JSON fast
            items = items[:500]
            self._write_json(HISTORY_FILE, items)
            return entry

    def list_predictions(
        self,
        digit: Optional[int] = None,
        feedback: Optional[str] = None,
        input_type: Optional[str] = None,
        search: Optional[str] = None,
        sort_by: str = "newest",
    ) -> List[Dict[str, Any]]:
        with self._lock:
            items = self._read_json(HISTORY_FILE)

        if digit is not None:
            items = [x for x in items if x.get("predictedDigit") == digit]
        if feedback and feedback != "all":
            items = [x for x in items if x.get("feedback", "unmarked") == feedback]
        if input_type and input_type != "all":
            items = [x for x in items if x.get("inputType") == input_type]
        if search:
            q = search.lower().strip()
            items = [
                x
                for x in items
                if q in str(x.get("predictedDigit", "")).lower()
                or q in str(x.get("modelName", "")).lower()
                or q in str(x.get("id", "")).lower()
                or q in str(x.get("timestamp", "")).lower()
            ]

        if sort_by == "oldest":
            items.reverse()
        elif sort_by == "confidence_desc":
            items.sort(key=lambda x: x.get("confidence", 0), reverse=True)
        elif sort_by == "confidence_asc":
            items.sort(key=lambda x: x.get("confidence", 0))

        return items

    def update_prediction_feedback(
        self, prediction_id: str, feedback: str, actual_digit: Optional[int] = None
    ) -> Optional[Dict[str, Any]]:
        with self._lock:
            items = self._read_json(HISTORY_FILE)
            updated = None
            for item in items:
                if item.get("id") == prediction_id:
                    item["feedback"] = feedback
                    if actual_digit is not None:
                        item["actualDigit"] = actual_digit
                    updated = item
                    break
            if updated is not None:
                self._write_json(HISTORY_FILE, items)
            return updated

    def delete_prediction(self, prediction_id: str) -> bool:
        with self._lock:
            items = self._read_json(HISTORY_FILE)
            new_items = [x for x in items if x.get("id") != prediction_id]
            if len(new_items) == len(items):
                return False
            self._write_json(HISTORY_FILE, new_items)
            return True

    def clear_predictions(self) -> None:
        with self._lock:
            self._write_json(HISTORY_FILE, [])

    def get_prediction_stats(self) -> Dict[str, Any]:
        with self._lock:
            items = self._read_json(HISTORY_FILE)
        total = len(items)
        if total == 0:
            return {
                "totalPredictions": 0,
                "averageConfidence": None,
                "averageLatencyMs": None,
                "markedCorrect": 0,
                "markedIncorrect": 0,
                "recentActivity": [],
            }
        avg_conf = round(sum(x.get("confidence", 0.0) for x in items) / total, 2)
        avg_lat = round(sum(x.get("processingTimeMs", 0.0) for x in items) / total, 2)
        correct = sum(1 for x in items if x.get("feedback") == "correct")
        incorrect = sum(1 for x in items if x.get("feedback") == "incorrect")
        return {
            "totalPredictions": total,
            "averageConfidence": avg_conf,
            "averageLatencyMs": avg_lat,
            "markedCorrect": correct,
            "markedIncorrect": incorrect,
            "recentActivity": items[:12],
        }

    # ---------------- Handwriting Reliability Benchmark ----------------
    def add_benchmark_entry(self, entry: Dict[str, Any]) -> Dict[str, Any]:
        with self._lock:
            items = self._read_json(BENCHMARK_FILE)
            record = {
                "id": f"bench-{uuid.uuid4().hex[:8]}",
                "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
                **entry,
            }
            items.insert(0, record)
            items = items[:500]
            self._write_json(BENCHMARK_FILE, items)
            return record

    def list_benchmark_entries(self) -> Dict[str, Any]:
        with self._lock:
            items = self._read_json(BENCHMARK_FILE)

        total = len(items)
        correct_count = sum(1 for x in items if x.get("correct") is True)
        accuracy = round((correct_count / total) * 100, 2) if total > 0 else None
        avg_conf = (
            round(sum(x.get("confidence", 0.0) for x in items) / total, 2)
            if total > 0
            else None
        )

        # Breakdown by handwriting style tag
        style_map: Dict[str, Dict[str, int]] = {}
        for x in items:
            style = x.get("styleTag") or "standard"
            bucket = style_map.setdefault(style, {"total": 0, "correct": 0})
            bucket["total"] += 1
            if x.get("correct"):
                bucket["correct"] += 1

        style_breakdown = [
            {
                "style": style,
                "total": counts["total"],
                "correct": counts["correct"],
                "accuracy": round((counts["correct"] / counts["total"]) * 100, 1),
            }
            for style, counts in style_map.items()
        ]

        # Per-digit handwriting accuracy
        digit_map: Dict[int, Dict[str, int]] = {}
        for x in items:
            d = int(x.get("actualDigit", 0))
            bucket = digit_map.setdefault(d, {"total": 0, "correct": 0})
            bucket["total"] += 1
            if x.get("correct"):
                bucket["correct"] += 1

        per_digit = [
            {
                "digit": str(d),
                "total": digit_map.get(d, {}).get("total", 0),
                "correct": digit_map.get(d, {}).get("correct", 0),
                "accuracy": (
                    round(
                        (digit_map[d]["correct"] / digit_map[d]["total"]) * 100, 1
                    )
                    if digit_map.get(d, {}).get("total", 0) > 0
                    else None
                ),
            }
            for d in range(10)
        ]

        return {
            "totalTests": total,
            "correctCount": correct_count,
            "incorrectCount": total - correct_count,
            "handwritingAccuracy": accuracy,
            "averageConfidence": avg_conf,
            "styleBreakdown": style_breakdown,
            "perDigit": per_digit,
            "entries": items,
        }

    def delete_benchmark_entry(self, entry_id: str) -> bool:
        with self._lock:
            items = self._read_json(BENCHMARK_FILE)
            new_items = [x for x in items if x.get("id") != entry_id]
            if len(new_items) == len(items):
                return False
            self._write_json(BENCHMARK_FILE, new_items)
            return True

    def clear_benchmark_entries(self) -> None:
        with self._lock:
            self._write_json(BENCHMARK_FILE, [])


storage_store = StorageStore()
