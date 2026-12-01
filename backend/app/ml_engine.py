import base64
import io
import json
import math
import threading
import time
import uuid
from typing import Any, Dict, List, Optional

import numpy as np
import tensorflow as tf
from PIL import Image
from sklearn.metrics import accuracy_score, confusion_matrix, precision_recall_fscore_support

from .config import MODELS_DIR
from .dataset_manager import array_to_base64_png, dataset_manager


def _encode_heatmap_png(arr_2d: np.ndarray, size: int = 168) -> str:
    """Render a normalized [0,1] 2D matrix into a warm forest-green/burnt-orange scientific heatmap."""
    norm = np.clip(arr_2d, 0.0, 1.0)
    # Warm ivory background -> forest green mid -> burnt orange peak
    rgb = np.zeros((norm.shape[0], norm.shape[1], 3), dtype=np.uint8)
    # R: 245 -> 23 -> 217, G: 241 -> 63 -> 119, B: 232 -> 53 -> 69
    low = norm < 0.5
    t1 = norm * 2.0
    t2 = (norm - 0.5) * 2.0

    rgb[low, 0] = (245 * (1 - t1[low]) + 23 * t1[low]).astype(np.uint8)
    rgb[low, 1] = (241 * (1 - t1[low]) + 63 * t1[low]).astype(np.uint8)
    rgb[low, 2] = (232 * (1 - t1[low]) + 53 * t1[low]).astype(np.uint8)

    high = ~low
    rgb[high, 0] = (23 * (1 - t2[high]) + 217 * t2[high]).astype(np.uint8)
    rgb[high, 1] = (63 * (1 - t2[high]) + 119 * t2[high]).astype(np.uint8)
    rgb[high, 2] = (53 * (1 - t2[high]) + 69 * t2[high]).astype(np.uint8)

    img = Image.fromarray(rgb, mode="RGB").resize((size, size), Image.Resampling.NEAREST)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return f"data:image/png;base64,{base64.b64encode(buf.getvalue()).decode('ascii')}"


def build_model(architecture: str, learning_rate: float, optimizer_name: str) -> tf.keras.Model:
    inputs = tf.keras.Input(shape=(28, 28, 1), name="digit_input")

    if architecture == "mlp":
        x = tf.keras.layers.Flatten(name="flatten")(inputs)
        x = tf.keras.layers.Dense(256, activation="relu", name="dense_1")(x)
        x = tf.keras.layers.Dropout(0.25, name="dropout_1")(x)
        x = tf.keras.layers.Dense(128, activation="relu", name="dense_2")(x)
        x = tf.keras.layers.Dropout(0.2, name="dropout_2")(x)
        outputs = tf.keras.layers.Dense(10, activation="softmax", name="predictions")(x)
    elif architecture == "cnn":
        x = tf.keras.layers.Conv2D(
            32, (3, 3), activation="relu", padding="same", name="conv_1"
        )(inputs)
        x = tf.keras.layers.MaxPooling2D((2, 2), name="pool_1")(x)
        x = tf.keras.layers.Conv2D(
            64, (3, 3), activation="relu", padding="same", name="conv_2"
        )(x)
        x = tf.keras.layers.MaxPooling2D((2, 2), name="pool_2")(x)
        x = tf.keras.layers.Dropout(0.25, name="dropout_conv")(x)
        x = tf.keras.layers.Flatten(name="flatten")(x)
        x = tf.keras.layers.Dense(128, activation="relu", name="dense_1")(x)
        x = tf.keras.layers.Dropout(0.3, name="dropout_dense")(x)
        outputs = tf.keras.layers.Dense(10, activation="softmax", name="predictions")(x)
    else:
        raise ValueError(f"Unsupported architecture '{architecture}'. Expected 'mlp' or 'cnn'.")

    model = tf.keras.Model(inputs=inputs, outputs=outputs, name=f"inklab_{architecture}")

    if optimizer_name.lower() == "sgd":
        opt = tf.keras.optimizers.SGD(learning_rate=learning_rate, momentum=0.9)
    else:
        opt = tf.keras.optimizers.Adam(learning_rate=learning_rate)

    model.compile(
        optimizer=opt,
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
    )
    return model


class _LiveTrainingCallback(tf.keras.callbacks.Callback):
    def __init__(self, engine: "MLEngine", total_epochs: int, total_batches: int, checkpoint_path):
        super().__init__()
        self.engine = engine
        self.total_epochs = total_epochs
        self.total_batches = total_batches
        self.checkpoint_path = checkpoint_path
        self.best_val_acc = -1.0
        self.start_time = time.perf_counter()

    def on_epoch_begin(self, epoch, logs=None):
        self.engine._wait_if_paused()
        if self.engine._stop_requested:
            self.model.stop_training = True
            return
        with self.engine._lock:
            self.engine.train_state["currentEpoch"] = epoch + 1
            self.engine.train_state["currentBatch"] = 0
            self.engine.train_state["logs"].append(
                f"[EPOCH {epoch + 1:02d}/{self.total_epochs:02d}] Starting epoch..."
            )

    def on_train_batch_end(self, batch, logs=None):
        self.engine._wait_if_paused()
        if self.engine._stop_requested:
            self.model.stop_training = True
            return
        logs = logs or {}
        if batch % 20 == 0 or batch + 1 == self.total_batches:
            with self.engine._lock:
                epoch_idx = self.engine.train_state["currentEpoch"] - 1
                batch_frac = (batch + 1) / max(1, self.total_batches)
                overall = ((epoch_idx + batch_frac) / max(1, self.total_epochs)) * 100.0
                elapsed = time.perf_counter() - self.start_time
                eta = (
                    (elapsed / max(0.01, overall / 100.0)) - elapsed
                    if overall > 1.5
                    else None
                )
                self.engine.train_state["currentBatch"] = batch + 1
                self.engine.train_state["progress"] = round(min(99.5, overall), 1)
                self.engine.train_state["elapsedSeconds"] = round(elapsed, 1)
                self.engine.train_state["estimatedRemainingSeconds"] = (
                    round(max(0.0, eta), 1) if eta is not None else None
                )
                if "loss" in logs:
                    self.engine.train_state["liveLoss"] = round(float(logs["loss"]), 4)
                if "accuracy" in logs:
                    self.engine.train_state["liveAccuracy"] = round(
                        float(logs["accuracy"]) * 100.0, 2
                    )

    def on_epoch_end(self, epoch, logs=None):
        logs = logs or {}
        train_loss = round(float(logs.get("loss", 0.0)), 4)
        train_acc = round(float(logs.get("accuracy", 0.0)) * 100.0, 2)
        val_loss = round(float(logs.get("val_loss", 0.0)), 4)
        val_acc = round(float(logs.get("val_accuracy", 0.0)) * 100.0, 2)

        saved_best = False
        if val_acc > self.best_val_acc:
            self.best_val_acc = val_acc
            self.model.save(self.checkpoint_path)
            saved_best = True

        elapsed = round(time.perf_counter() - self.start_time, 1)
        epochs_done = epoch + 1
        avg_per_epoch = elapsed / epochs_done
        eta = round(avg_per_epoch * (self.total_epochs - epochs_done), 1)

        record = {
            "epoch": epochs_done,
            "trainLoss": train_loss,
            "valLoss": val_loss,
            "trainAccuracy": train_acc,
            "valAccuracy": val_acc,
        }

        with self.engine._lock:
            self.engine.train_state["history"].append(record)
            self.engine.train_state["bestValAccuracy"] = self.best_val_acc
            self.engine.train_state["elapsedSeconds"] = elapsed
            self.engine.train_state["estimatedRemainingSeconds"] = eta
            self.engine.train_state["progress"] = round(
                (epochs_done / max(1, self.total_epochs)) * 100.0, 1
            )
            ckpt_note = " ★ best checkpoint saved" if saved_best else ""
            self.engine.train_state["logs"].append(
                f"[EPOCH {epochs_done:02d}/{self.total_epochs:02d}] "
                f"loss={train_loss:.4f} acc={train_acc:.2f}% | "
                f"val_loss={val_loss:.4f} val_acc={val_acc:.2f}%{ckpt_note}"
            )


class MLEngine:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._pause_event = threading.Event()
        self._pause_event.set()
        self._stop_requested = False

        self.active_model: Optional[tf.keras.Model] = None
        self.active_model_meta: Optional[Dict[str, Any]] = None
        self._active_eval_predictions: Optional[Dict[str, Any]] = None

        self.train_state: Dict[str, Any] = self._initial_train_state()
        self._load_latest_saved_model()

    def _initial_train_state(self) -> Dict[str, Any]:
        return {
            "status": "idle",  # idle | running | paused | stopped | completed | error
            "architecture": "cnn",
            "currentEpoch": 0,
            "totalEpochs": 0,
            "currentBatch": 0,
            "totalBatches": 0,
            "progress": 0.0,
            "elapsedSeconds": 0.0,
            "estimatedRemainingSeconds": None,
            "bestValAccuracy": None,
            "liveLoss": None,
            "liveAccuracy": None,
            "history": [],
            "logs": [
                "[READY] Training engine initialized. Waiting for dataset readiness and user run."
            ],
            "config": None,
            "savedModelId": None,
            "error": None,
        }

    def _meta_path(self, model_id: str):
        return MODELS_DIR / f"{model_id}.json"

    def _keras_path(self, model_id: str):
        return MODELS_DIR / f"{model_id}.keras"

    def _load_latest_saved_model(self) -> None:
        models = self.list_models()
        if not models:
            return
        latest = models[0]
        try:
            self.load_model(latest["id"])
        except Exception:
            pass

    def list_models(self) -> List[Dict[str, Any]]:
        records: List[Dict[str, Any]] = []
        for meta_file in MODELS_DIR.glob("*.json"):
            try:
                data = json.loads(meta_file.read_text(encoding="utf-8"))
                keras_file = self._keras_path(data["id"])
                if keras_file.exists():
                    data["fileSizeKB"] = round(keras_file.stat().st_size / 1024.0, 1)
                    data["isActive"] = (
                        self.active_model_meta is not None
                        and self.active_model_meta.get("id") == data["id"]
                    )
                    records.append(data)
            except Exception:
                continue
        records.sort(key=lambda r: r.get("createdAt", ""), reverse=True)
        return records

    def load_model(self, model_id: str) -> Dict[str, Any]:
        keras_file = self._keras_path(model_id)
        meta_file = self._meta_path(model_id)
        if not keras_file.exists() or not meta_file.exists():
            raise FileNotFoundError(f"Saved model '{model_id}' not found.")

        model = tf.keras.models.load_model(keras_file)
        meta = json.loads(meta_file.read_text(encoding="utf-8"))
        meta["fileSizeKB"] = round(keras_file.stat().st_size / 1024.0, 1)

        with self._lock:
            self.active_model = model
            self.active_model_meta = meta
            self._active_eval_predictions = None
        return meta

    def delete_model(self, model_id: str) -> bool:
        keras_file = self._keras_path(model_id)
        meta_file = self._meta_path(model_id)
        existed = keras_file.exists() or meta_file.exists()
        if keras_file.exists():
            keras_file.unlink()
        if meta_file.exists():
            meta_file.unlink()
        with self._lock:
            if self.active_model_meta and self.active_model_meta.get("id") == model_id:
                self.active_model = None
                self.active_model_meta = None
                self._active_eval_predictions = None
        return existed

    def get_active_model_info(self) -> Optional[Dict[str, Any]]:
        with self._lock:
            if not self.active_model_meta:
                return None
            info = dict(self.active_model_meta)
            info["isLoaded"] = self.active_model is not None
            return info

    def _wait_if_paused(self) -> None:
        self._pause_event.wait()

    def start_training(
        self,
        architecture: str = "cnn",
        epochs: int = 5,
        batch_size: int = 64,
        learning_rate: float = 0.001,
        optimizer: str = "Adam",
        validation_split: float = 0.1,
    ) -> Dict[str, Any]:
        if dataset_manager.status != "ready":
            raise RuntimeError("MNIST dataset is not loaded yet. Wait for dataset readiness first.")

        with self._lock:
            if self.train_state["status"] in ("running", "paused"):
                raise RuntimeError("A training job is already in progress.")

            self._stop_requested = False
            self._pause_event.set()

            epochs = max(1, min(30, int(epochs)))
            batch_size = max(16, min(256, int(batch_size)))
            validation_split = max(0.05, min(0.3, float(validation_split)))

            train_count = int(60000 * (1.0 - validation_split))
            total_batches = max(1, math.ceil(train_count / batch_size))

            config = {
                "architecture": architecture,
                "epochs": epochs,
                "batchSize": batch_size,
                "learningRate": learning_rate,
                "optimizer": optimizer,
                "validationSplit": validation_split,
            }
            self.train_state = {
                "status": "running",
                "architecture": architecture,
                "currentEpoch": 0,
                "totalEpochs": epochs,
                "currentBatch": 0,
                "totalBatches": total_batches,
                "progress": 0.0,
                "elapsedSeconds": 0.0,
                "estimatedRemainingSeconds": None,
                "bestValAccuracy": None,
                "liveLoss": None,
                "liveAccuracy": None,
                "history": [],
                "logs": [
                    f"[INIT] Preparing {architecture.upper()} model...",
                    f"[DATA] Loaded 60,000 train samples (val_split={validation_split:.2f}, batches/epoch={total_batches})",
                    f"[CONF] epochs={epochs}, batch_size={batch_size}, lr={learning_rate}, optimizer={optimizer}",
                ],
                "config": config,
                "savedModelId": None,
                "error": None,
            }

        thread = threading.Thread(target=self._training_worker, args=(config,), daemon=True)
        thread.start()
        return self.get_training_status()

    def _training_worker(self, config: Dict[str, Any]) -> None:
        model_id = f"inklab-{config['architecture']}-{time.strftime('%Y%m%d-%H%M%S')}-{uuid.uuid4().hex[:4]}"
        checkpoint_path = self._keras_path(model_id)
        try:
            x_train = dataset_manager.x_train.astype(np.float32) / 255.0
            x_train = x_train.reshape(-1, 28, 28, 1)
            y_train = dataset_manager.y_train.astype(np.int32)

            model = build_model(
                architecture=config["architecture"],
                learning_rate=config["learningRate"],
                optimizer_name=config["optimizer"],
            )
            param_count = int(model.count_params())

            with self._lock:
                self.train_state["logs"].append(
                    f"[MODEL] Built {model.name} ({param_count:,} trainable parameters)"
                )

            callback = _LiveTrainingCallback(
                engine=self,
                total_epochs=config["epochs"],
                total_batches=self.train_state["totalBatches"],
                checkpoint_path=checkpoint_path,
            )

            t0 = time.perf_counter()
            model.fit(
                x_train,
                y_train,
                epochs=config["epochs"],
                batch_size=config["batchSize"],
                validation_split=config["validationSplit"],
                callbacks=[callback],
                verbose=0,
            )
            duration = round(time.perf_counter() - t0, 2)

            was_stopped = self._stop_requested
            if checkpoint_path.exists():
                best_model = tf.keras.models.load_model(checkpoint_path)
            else:
                model.save(checkpoint_path)
                best_model = model

            # Run immediate real test-set evaluation on the saved checkpoint
            with self._lock:
                self.train_state["logs"].append(
                    "[EVAL] Evaluating best checkpoint on 10,000 MNIST test images..."
                )

            eval_result = self._evaluate_keras_model(best_model)
            version_num = len(self.list_models()) + 1
            arch_label = (
                "Convolutional Neural Network (CNN)"
                if config["architecture"] == "cnn"
                else "Neural Network (MLP)"
            )

            meta = {
                "id": model_id,
                "version": f"v{version_num}.0",
                "name": f"{arch_label} · v{version_num}.0",
                "architecture": config["architecture"],
                "architectureLabel": arch_label,
                "createdAt": time.strftime("%Y-%m-%d %H:%M:%S"),
                "dataset": "MNIST (60,000 train / 10,000 test, 28×28)",
                "parameterCount": param_count,
                "trainingDurationSeconds": duration,
                "config": config,
                "history": list(self.train_state["history"]),
                "evaluation": eval_result,
                "filePath": str(checkpoint_path),
                "fileSizeKB": round(checkpoint_path.stat().st_size / 1024.0, 1),
            }
            self._meta_path(model_id).write_text(json.dumps(meta, indent=2), encoding="utf-8")

            with self._lock:
                self.active_model = best_model
                self.active_model_meta = meta
                self._active_eval_predictions = None
                self.train_state["status"] = "stopped" if was_stopped else "completed"
                self.train_state["progress"] = (
                    self.train_state["progress"] if was_stopped else 100.0
                )
                self.train_state["estimatedRemainingSeconds"] = 0.0
                self.train_state["savedModelId"] = model_id
                self.train_state["logs"].append(
                    f"[DONE] Saved {meta['name']} | Test Acc: {eval_result['accuracy']}% | "
                    f"Inference: {eval_result['inferenceLatencyMs']} ms/sample"
                )
        except Exception as exc:
            with self._lock:
                self.train_state["status"] = "error"
                self.train_state["error"] = str(exc)
                self.train_state["logs"].append(f"[ERROR] {exc}")

    def pause_training(self) -> Dict[str, Any]:
        with self._lock:
            if self.train_state["status"] == "running":
                self._pause_event.clear()
                self.train_state["status"] = "paused"
                self.train_state["logs"].append("[PAUSE] Training paused after current batch.")
        return self.get_training_status()

    def resume_training(self) -> Dict[str, Any]:
        with self._lock:
            if self.train_state["status"] == "paused":
                self._pause_event.set()
                self.train_state["status"] = "running"
                self.train_state["logs"].append("[RESUME] Resuming training...")
        return self.get_training_status()

    def stop_training(self) -> Dict[str, Any]:
        with self._lock:
            if self.train_state["status"] in ("running", "paused"):
                self._stop_requested = True
                self._pause_event.set()
                self.train_state["logs"].append(
                    "[STOP] Stop requested. Saving best checkpoint after current batch..."
                )
        return self.get_training_status()

    def save_active_snapshot(self, custom_name: Optional[str] = None) -> Dict[str, Any]:
        with self._lock:
            if self.active_model is None or self.active_model_meta is None:
                raise RuntimeError("No trained model is currently loaded.")
            src_meta = dict(self.active_model_meta)
            model = self.active_model

        new_id = f"inklab-{src_meta['architecture']}-saved-{uuid.uuid4().hex[:6]}"
        keras_path = self._keras_path(new_id)
        model.save(keras_path)
        version_num = len(self.list_models()) + 1
        new_meta = {
            **src_meta,
            "id": new_id,
            "version": f"v{version_num}.0",
            "name": custom_name or f"{src_meta['architectureLabel']} · Snapshot v{version_num}.0",
            "createdAt": time.strftime("%Y-%m-%d %H:%M:%S"),
            "filePath": str(keras_path),
            "fileSizeKB": round(keras_path.stat().st_size / 1024.0, 1),
        }
        self._meta_path(new_id).write_text(json.dumps(new_meta, indent=2), encoding="utf-8")
        return new_meta

    def get_training_status(self) -> Dict[str, Any]:
        with self._lock:
            return {
                **self.train_state,
                "history": list(self.train_state["history"]),
                "logs": list(self.train_state["logs"][-120:]),
            }

    def _evaluate_keras_model(self, model: tf.keras.Model) -> Dict[str, Any]:
        if dataset_manager.status != "ready":
            raise RuntimeError("MNIST dataset is not ready.")

        x_test = dataset_manager.x_test.astype(np.float32) / 255.0
        x_test = x_test.reshape(-1, 28, 28, 1)
        y_true = dataset_manager.y_test.astype(np.int32)

        t0 = time.perf_counter()
        probs = model.predict(x_test, batch_size=256, verbose=0)
        batch_ms = (time.perf_counter() - t0) * 1000.0

        # Measure single-image inference latency (averaged over 25 single inferences after warmup)
        _ = model(x_test[:1], training=False)
        t_single = time.perf_counter()
        for idx in range(25):
            _ = model(x_test[idx : idx + 1], training=False)
        single_latency_ms = round(((time.perf_counter() - t_single) * 1000.0) / 25.0, 3)

        y_pred = np.argmax(probs, axis=1)
        confidences = np.max(probs, axis=1) * 100.0

        acc = round(float(accuracy_score(y_true, y_pred)) * 100.0, 2)
        prec, rec, f1, support = precision_recall_fscore_support(
            y_true, y_pred, labels=list(range(10)), zero_division=0
        )
        cm = confusion_matrix(y_true, y_pred, labels=list(range(10)))

        per_class = []
        for d in range(10):
            row_sum = int(cm[d].sum())
            per_class_acc = round((int(cm[d, d]) / row_sum) * 100.0, 2) if row_sum > 0 else 0.0
            per_class.append(
                {
                    "digit": d,
                    "precision": round(float(prec[d]) * 100.0, 2),
                    "recall": round(float(rec[d]) * 100.0, 2),
                    "f1Score": round(float(f1[d]) * 100.0, 2),
                    "accuracy": per_class_acc,
                    "support": int(support[d]),
                    "errors": int(row_sum - cm[d, d]),
                }
            )

        # Error analysis: top confused pairs (actual != predicted)
        confused_pairs = []
        for actual in range(10):
            for pred in range(10):
                if actual != pred and cm[actual, pred] > 0:
                    confused_pairs.append(
                        {
                            "actual": actual,
                            "predicted": pred,
                            "count": int(cm[actual, pred]),
                            "ratePct": round((int(cm[actual, pred]) / int(cm[actual].sum())) * 100.0, 2),
                        }
                    )
        confused_pairs.sort(key=lambda x: x["count"], reverse=True)

        # Sample misclassified indices (top 24 highest-confidence errors)
        mis_indices = np.where(y_pred != y_true)[0]
        sorted_mis = mis_indices[np.argsort(-confidences[mis_indices])][:24]
        misclassified_samples = [
            {
                "index": int(idx),
                "trueDigit": int(y_true[idx]),
                "predictedDigit": int(y_pred[idx]),
                "confidence": round(float(confidences[idx]), 2),
                "image": array_to_base64_png(dataset_manager.x_test[idx], scale=4),
            }
            for idx in sorted_mis
        ]

        # Confidence distribution across 10,000 test predictions
        buckets = [
            ("0–50%", 0, 50),
            ("50–70%", 50, 70),
            ("70–85%", 70, 85),
            ("85–95%", 85, 95),
            ("95–99%", 95, 99),
            ("99–100%", 99, 100.01),
        ]
        conf_hist = [
            {
                "range": label,
                "count": int(np.sum((confidences >= low) & (confidences < high))),
            }
            for label, low, high in buckets
        ]

        return {
            "testSamples": int(len(y_true)),
            "correctCount": int(np.sum(y_pred == y_true)),
            "errorCount": int(np.sum(y_pred != y_true)),
            "accuracy": acc,
            "precision": round(float(np.mean(prec)) * 100.0, 2),
            "recall": round(float(np.mean(rec)) * 100.0, 2),
            "f1Score": round(float(np.mean(f1)) * 100.0, 2),
            "inferenceLatencyMs": single_latency_ms,
            "batchEvalMs": round(batch_ms, 1),
            "confusionMatrix": cm.tolist(),
            "perClass": per_class,
            "topConfusedPairs": confused_pairs[:8],
            "misclassifiedSamples": misclassified_samples,
            "confidenceDistribution": conf_hist,
            "evaluatedAt": time.strftime("%Y-%m-%d %H:%M:%S"),
        }

    def evaluate_model(self, model_id: Optional[str] = None, force: bool = False) -> Dict[str, Any]:
        if model_id and (
            self.active_model_meta is None or self.active_model_meta.get("id") != model_id
        ):
            self.load_model(model_id)

        if self.active_model is None or self.active_model_meta is None:
            raise RuntimeError("No trained model available to evaluate. Train a model first.")

        if not force and self.active_model_meta.get("evaluation"):
            return {
                "model": self.active_model_meta,
                "evaluation": self.active_model_meta["evaluation"],
            }

        eval_result = self._evaluate_keras_model(self.active_model)
        with self._lock:
            self.active_model_meta["evaluation"] = eval_result
            self._meta_path(self.active_model_meta["id"]).write_text(
                json.dumps(self.active_model_meta, indent=2), encoding="utf-8"
            )
            return {
                "model": self.active_model_meta,
                "evaluation": eval_result,
            }

    def get_confusion_cell_examples(
        self, actual: int, predicted: int, limit: int = 18
    ) -> Dict[str, Any]:
        if self.active_model is None or dataset_manager.status != "ready":
            raise RuntimeError("Active trained model and MNIST test dataset are required.")

        if self._active_eval_predictions is None:
            x_test = dataset_manager.x_test.astype(np.float32) / 255.0
            x_test = x_test.reshape(-1, 28, 28, 1)
            probs = self.active_model.predict(x_test, batch_size=256, verbose=0)
            self._active_eval_predictions = {
                "y_pred": np.argmax(probs, axis=1),
                "conf": np.max(probs, axis=1) * 100.0,
            }

        y_true = dataset_manager.y_test
        y_pred = self._active_eval_predictions["y_pred"]
        conf = self._active_eval_predictions["conf"]

        matching = np.where((y_true == actual) & (y_pred == predicted))[0]
        total_matching = int(len(matching))
        chosen = matching[:limit]

        examples = [
            {
                "index": int(idx),
                "trueDigit": int(y_true[idx]),
                "predictedDigit": int(y_pred[idx]),
                "confidence": round(float(conf[idx]), 2),
                "image": array_to_base64_png(dataset_manager.x_test[idx], scale=4),
            }
            for idx in chosen
        ]
        return {
            "actual": actual,
            "predicted": predicted,
            "totalCount": total_matching,
            "examples": examples,
        }

    def compare_models(self) -> Dict[str, Any]:
        models = self.list_models()
        latest_mlp = next((m for m in models if m.get("architecture") == "mlp"), None)
        latest_cnn = next((m for m in models if m.get("architecture") == "cnn"), None)

        summary = None
        if latest_mlp and latest_cnn:
            mlp_acc = latest_mlp.get("evaluation", {}).get("accuracy", 0.0)
            cnn_acc = latest_cnn.get("evaluation", {}).get("accuracy", 0.0)
            diff = round(cnn_acc - mlp_acc, 2)
            better = "CNN" if cnn_acc >= mlp_acc else "Neural Network (MLP)"
            summary = (
                f"Based on measured MNIST test evaluation, {better} achieved higher accuracy "
                f"({cnn_acc}% vs {mlp_acc}%, delta {diff:+.2f}%). CNN captures spatial stroke and "
                f"curve patterns via 2D convolutions, whereas MLP flattens spatial structure."
            )

        return {
            "mlp": latest_mlp,
            "cnn": latest_cnn,
            "allModels": models,
            "comparisonSummary": summary,
        }

    def predict_and_explain(self, tensor: np.ndarray) -> Dict[str, Any]:
        if self.active_model is None or self.active_model_meta is None:
            raise RuntimeError(
                "No trained model is currently loaded. Train a Neural Network or CNN model first."
            )

        tf_input = tf.convert_to_tensor(tensor, dtype=tf.float32)

        t0 = time.perf_counter()
        probs_tensor = self.active_model(tf_input, training=False)
        inference_ms = round((time.perf_counter() - t0) * 1000.0, 2)

        probs = probs_tensor.numpy()[0]
        probs_pct = [round(float(p) * 100.0, 2) for p in probs]
        ranked = sorted(range(10), key=lambda d: probs[d], reverse=True)

        predicted_digit = int(ranked[0])
        confidence = probs_pct[predicted_digit]
        second_conf = probs_pct[int(ranked[1])]
        margin = round(confidence - second_conf, 2)

        # Normalized Shannon entropy in [0, 1]
        entropy = -sum(float(p) * math.log(max(float(p), 1e-12)) for p in probs)
        norm_entropy = round(entropy / math.log(10.0), 3)

        # Uncertainty assessment (explicitly separates confidence from certainty)
        uncertainty_reasons = []
        if confidence < 75.0:
            uncertainty_reasons.append(f"low top-class confidence ({confidence:.1f}%)")
        if margin < 20.0:
            uncertainty_reasons.append(
                f"narrow margin ({margin:.1f}%) over digit {ranked[1]} ({second_conf:.1f}%)"
            )
        if norm_entropy > 0.35:
            uncertainty_reasons.append(f"high probability entropy ({norm_entropy:.2f})")

        is_uncertain = len(uncertainty_reasons) > 0
        uncertainty_level = (
            "high"
            if confidence < 60.0 or margin < 12.0
            else "moderate"
            if is_uncertain
            else "low"
        )

        # Genuine Gradient Saliency Map via tf.GradientTape
        with tf.GradientTape() as tape:
            tape.watch(tf_input)
            preds = self.active_model(tf_input, training=False)
            target_score = preds[0, predicted_digit]
        grads = tape.gradient(target_score, tf_input)
        saliency_raw = np.abs(grads.numpy()[0, :, :, 0])
        sal_max = float(saliency_raw.max())
        saliency_norm = saliency_raw / sal_max if sal_max > 0 else saliency_raw
        saliency_png = _encode_heatmap_png(saliency_norm, size=168)

        # Genuine CNN intermediate feature maps if conv layers exist
        feature_maps: List[Dict[str, Any]] = []
        conv_layers = [
            layer
            for layer in self.active_model.layers
            if isinstance(layer, tf.keras.layers.Conv2D)
        ]
        if conv_layers:
            extractor = tf.keras.Model(
                inputs=self.active_model.inputs,
                outputs=[layer.output for layer in conv_layers],
            )
            activations = extractor(tf_input, training=False)
            if not isinstance(activations, list):
                activations = [activations]

            for layer, act in zip(conv_layers, activations):
                act_np = act.numpy()[0]  # (H, W, C)
                channel_means = act_np.mean(axis=(0, 1))
                top_channels = np.argsort(-channel_means)[:6]
                filters = []
                for ch in top_channels:
                    f_map = act_np[:, :, int(ch)]
                    f_max = float(f_map.max())
                    f_norm = f_map / f_max if f_max > 0 else f_map
                    filters.append(
                        {
                            "filterIndex": int(ch),
                            "meanActivation": round(float(channel_means[ch]), 4),
                            "image": _encode_heatmap_png(f_norm, size=96),
                        }
                    )
                feature_maps.append(
                    {
                        "layerName": layer.name,
                        "shape": list(act_np.shape),
                        "filters": filters,
                    }
                )

        return {
            "predictedDigit": predicted_digit,
            "confidence": confidence,
            "top3": [
                {"digit": int(d), "confidence": probs_pct[int(d)]} for d in ranked[:3]
            ],
            "probabilities": [
                {"digit": str(d), "probability": probs_pct[d]} for d in range(10)
            ],
            "inferenceTimeMs": inference_ms,
            "uncertainty": {
                "isUncertain": is_uncertain,
                "level": uncertainty_level,
                "marginOverSecond": margin,
                "normalizedEntropy": norm_entropy,
                "message": (
                    f"Model uncertainty detected ({'; '.join(uncertainty_reasons)}). "
                    "Review alternative predictions and the 28×28 preprocessed input."
                    if is_uncertain
                    else "High relative margin over competing classes; still verify visual stroke alignment."
                ),
            },
            "explainability": {
                "saliencyImage": saliency_png,
                "saliencyMatrix": np.round(saliency_norm, 3).tolist(),
                "saliencyMethod": "Input Gradient Saliency |∂score/∂pixel| (TensorFlow GradientTape)",
                "featureMapsAvailable": len(feature_maps) > 0,
                "featureMaps": feature_maps,
                "modelId": self.active_model_meta["id"],
                "modelName": self.active_model_meta["name"],
                "architecture": self.active_model_meta["architecture"],
            },
        }


ml_engine = MLEngine()
