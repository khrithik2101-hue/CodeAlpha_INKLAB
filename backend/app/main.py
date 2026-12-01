from contextlib import asynccontextmanager
from typing import Any, Dict, Optional

from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from .dataset_manager import dataset_manager
from .ml_engine import ml_engine
from .preprocessing import decode_data_url, preprocess_digit_image
from .storage_store import storage_store


@asynccontextmanager
async def lifespan(app: FastAPI):
    dataset_manager.initialize_on_startup()
    yield


app = FastAPI(
    title="INKLAB · Handwritten Digit Recognition API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class DownloadRequest(BaseModel):
    force: bool = False


class TrainStartRequest(BaseModel):
    architecture: str = "cnn"
    epochs: int = 5
    batchSize: int = 64
    learningRate: float = 0.001
    optimizer: str = "Adam"
    validationSplit: float = 0.1


class SaveModelRequest(BaseModel):
    name: Optional[str] = None


class ImagePayloadRequest(BaseModel):
    imageDataUrl: str
    inputType: str = "canvas"
    innerSize: int = 20
    noiseThreshold: int = 22
    centerByMass: bool = True
    autoInvert: bool = True
    boostThinStrokes: bool = True
    saveToHistory: bool = False
    modelId: Optional[str] = None


class FeedbackRequest(BaseModel):
    feedback: str  # correct | incorrect | unmarked
    actualDigit: Optional[int] = None


class SaveHistoryRequest(BaseModel):
    predictedDigit: int
    confidence: float
    top3: list
    probabilities: list
    processingTimeMs: float
    inputType: str
    originalImage: str
    preprocessedImage: str
    modelId: Optional[str] = None
    modelName: Optional[str] = None
    uncertainty: Optional[Dict[str, Any]] = None


class BenchmarkTestRequest(BaseModel):
    imageDataUrl: str
    actualDigit: int
    styleTag: str = "standard"
    innerSize: int = 20
    noiseThreshold: int = 22
    centerByMass: bool = True
    autoInvert: bool = True
    boostThinStrokes: bool = True


# ---------------- Health & Overview ----------------
@app.get("/api/health")
def health_check():
    ds = dataset_manager.get_status()
    active_model = ml_engine.get_active_model_info()
    return {
        "status": "ok",
        "service": "INKLAB ML Backend",
        "datasetStatus": ds["status"],
        "datasetReady": ds["status"] == "ready",
        "activeModelLoaded": active_model is not None,
        "activeModelName": active_model["name"] if active_model else None,
    }


@app.get("/api/overview")
def get_overview():
    ds = dataset_manager.get_status()
    active_model = ml_engine.get_active_model_info()
    training = ml_engine.get_training_status()
    pred_stats = storage_store.get_prediction_stats()
    bench = storage_store.list_benchmark_entries()
    models = ml_engine.list_models()
    return {
        "dataset": ds,
        "activeModel": active_model,
        "modelsCount": len(models),
        "training": training,
        "predictions": pred_stats,
        "handwritingBenchmark": {
            "totalTests": bench["totalTests"],
            "handwritingAccuracy": bench["handwritingAccuracy"],
            "averageConfidence": bench["averageConfidence"],
        },
    }


# ---------------- Dataset Endpoints ----------------
@app.get("/api/dataset/status")
def get_dataset_status():
    return dataset_manager.get_status()


@app.post("/api/dataset/download")
def download_dataset(req: DownloadRequest = DownloadRequest()):
    started = dataset_manager.start_download_async(force=req.force)
    return {"started": started, "dataset": dataset_manager.get_status()}


@app.post("/api/dataset/reload")
def reload_dataset():
    return dataset_manager.reload_from_disk()


@app.post("/api/dataset/verify")
def verify_dataset():
    return dataset_manager.verify_integrity()


@app.get("/api/dataset/samples")
def get_dataset_samples(
    split: str = Query("train", pattern="^(train|test)$"),
    digit: Optional[int] = Query(None, ge=0, le=9),
    page: int = Query(1, ge=1),
    page_size: int = Query(24, ge=1, le=60),
    search_index: Optional[int] = Query(None, ge=0),
):
    try:
        return dataset_manager.get_samples(
            split=split,
            digit=digit,
            page=page,
            page_size=page_size,
            search_index=search_index,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.get("/api/dataset/random")
def get_random_dataset_samples(
    count: int = Query(24, ge=1, le=60),
    split: str = Query("train", pattern="^(train|test)$"),
    digit: Optional[int] = Query(None, ge=0, le=9),
):
    try:
        return dataset_manager.get_random_samples(count=count, split=split, digit=digit)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.get("/api/dataset/sample/{split}/{index}")
def get_dataset_sample_detail(split: str, index: int):
    if split not in ("train", "test"):
        raise HTTPException(status_code=400, detail="Split must be 'train' or 'test'.")
    try:
        return dataset_manager.get_sample_detail(split=split, index=index)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except IndexError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


# ---------------- Preprocessing Studio ----------------
@app.post("/api/preprocess/preview")
def preview_preprocessing(req: ImagePayloadRequest):
    try:
        raw_bytes = decode_data_url(req.imageDataUrl)
        result = preprocess_digit_image(
            raw_bytes=raw_bytes,
            inner_size=req.innerSize,
            noise_threshold=req.noiseThreshold,
            center_by_mass=req.centerByMass,
            auto_invert=req.autoInvert,
            boost_thin_strokes=req.boostThinStrokes,
        )
        result.pop("tensor", None)
        return result
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/preprocess/upload")
async def preview_preprocessing_upload(
    file: UploadFile = File(...),
    innerSize: int = Form(20),
    noiseThreshold: int = Form(22),
    centerByMass: bool = Form(True),
    autoInvert: bool = Form(True),
    boostThinStrokes: bool = Form(True),
):
    raw_bytes = await file.read()
    try:
        result = preprocess_digit_image(
            raw_bytes=raw_bytes,
            inner_size=innerSize,
            noise_threshold=noiseThreshold,
            center_by_mass=centerByMass,
            auto_invert=autoInvert,
            boost_thin_strokes=boostThinStrokes,
        )
        result.pop("tensor", None)
        return result
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


# ---------------- Model Training ----------------
@app.get("/api/training/status")
def get_training_status():
    return ml_engine.get_training_status()


@app.post("/api/training/start")
def start_training(req: TrainStartRequest):
    try:
        return ml_engine.start_training(
            architecture=req.architecture,
            epochs=req.epochs,
            batch_size=req.batchSize,
            learning_rate=req.learningRate,
            optimizer=req.optimizer,
            validation_split=req.validationSplit,
        )
    except (RuntimeError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/training/pause")
def pause_training():
    return ml_engine.pause_training()


@app.post("/api/training/resume")
def resume_training():
    return ml_engine.resume_training()


@app.post("/api/training/stop")
def stop_training():
    return ml_engine.stop_training()


@app.post("/api/training/save")
def save_active_model(req: SaveModelRequest = SaveModelRequest()):
    try:
        return ml_engine.save_active_snapshot(custom_name=req.name)
    except RuntimeError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


# ---------------- Evaluation & Comparison ----------------
@app.get("/api/evaluation")
def get_evaluation(model_id: Optional[str] = None, force: bool = False):
    try:
        return ml_engine.evaluate_model(model_id=model_id, force=force)
    except (RuntimeError, FileNotFoundError) as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/evaluation/confusion-cell")
def get_confusion_cell(
    actual: int = Query(..., ge=0, le=9),
    predicted: int = Query(..., ge=0, le=9),
    limit: int = Query(18, ge=1, le=36),
):
    try:
        return ml_engine.get_confusion_cell_examples(
            actual=actual, predicted=predicted, limit=limit
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/evaluation/compare")
def compare_models():
    return ml_engine.compare_models()


# ---------------- Prediction & Explainability ----------------
def _run_prediction_pipeline(
    raw_bytes: bytes,
    input_type: str,
    inner_size: int,
    noise_threshold: int,
    center_by_mass: bool,
    auto_invert: bool,
    boost_thin_strokes: bool,
    save_to_history: bool,
    model_id: Optional[str] = None,
) -> Dict[str, Any]:
    if model_id and (
        ml_engine.active_model_meta is None
        or ml_engine.active_model_meta.get("id") != model_id
    ):
        ml_engine.load_model(model_id)

    prep = preprocess_digit_image(
        raw_bytes=raw_bytes,
        inner_size=inner_size,
        noise_threshold=noise_threshold,
        center_by_mass=center_by_mass,
        auto_invert=auto_invert,
        boost_thin_strokes=boost_thin_strokes,
    )

    if not prep["valid"]:
        return {
            "valid": False,
            "error": prep["error"],
            "preprocessing": prep,
        }

    tensor = prep.pop("tensor")
    pred = ml_engine.predict_and_explain(tensor)

    original_img = prep["stages"][0]["image"]
    final_28_img = prep["stages"][-1]["image"]

    history_entry = None
    if save_to_history:
        history_entry = storage_store.add_prediction(
            {
                "predictedDigit": pred["predictedDigit"],
                "confidence": pred["confidence"],
                "top3": pred["top3"],
                "probabilities": pred["probabilities"],
                "processingTimeMs": pred["inferenceTimeMs"],
                "inputType": input_type,
                "originalImage": original_img,
                "preprocessedImage": final_28_img,
                "modelId": pred["explainability"]["modelId"],
                "modelName": pred["explainability"]["modelName"],
                "uncertainty": pred["uncertainty"],
            }
        )

    return {
        "valid": True,
        "error": None,
        "prediction": pred,
        "preprocessing": prep,
        "savedRecord": history_entry,
    }


@app.post("/api/predict")
def predict_from_data_url(req: ImagePayloadRequest):
    try:
        raw_bytes = decode_data_url(req.imageDataUrl)
        return _run_prediction_pipeline(
            raw_bytes=raw_bytes,
            input_type=req.inputType,
            inner_size=req.innerSize,
            noise_threshold=req.noiseThreshold,
            center_by_mass=req.centerByMass,
            auto_invert=req.autoInvert,
            boost_thin_strokes=req.boostThinStrokes,
            save_to_history=req.saveToHistory,
            model_id=req.modelId,
        )
    except (ValueError, RuntimeError, FileNotFoundError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/predict/upload")
async def predict_from_upload(
    file: UploadFile = File(...),
    innerSize: int = Form(20),
    noiseThreshold: int = Form(22),
    centerByMass: bool = Form(True),
    autoInvert: bool = Form(True),
    boostThinStrokes: bool = Form(True),
    saveToHistory: bool = Form(False),
):
    raw_bytes = await file.read()
    try:
        return _run_prediction_pipeline(
            raw_bytes=raw_bytes,
            input_type="upload",
            inner_size=innerSize,
            noise_threshold=noiseThreshold,
            center_by_mass=centerByMass,
            auto_invert=autoInvert,
            boost_thin_strokes=boostThinStrokes,
            save_to_history=saveToHistory,
        )
    except (ValueError, RuntimeError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


# ---------------- Prediction History ----------------
@app.get("/api/history")
def list_prediction_history(
    digit: Optional[int] = Query(None, ge=0, le=9),
    feedback: Optional[str] = None,
    input_type: Optional[str] = None,
    search: Optional[str] = None,
    sort_by: str = "newest",
):
    items = storage_store.list_predictions(
        digit=digit,
        feedback=feedback,
        input_type=input_type,
        search=search,
        sort_by=sort_by,
    )
    return {"items": items, "stats": storage_store.get_prediction_stats()}


@app.post("/api/history")
def save_prediction_history(req: SaveHistoryRequest):
    entry = storage_store.add_prediction(req.model_dump())
    return entry


@app.patch("/api/history/{prediction_id}/feedback")
def update_prediction_feedback(prediction_id: str, req: FeedbackRequest):
    if req.feedback not in ("correct", "incorrect", "unmarked"):
        raise HTTPException(status_code=400, detail="Invalid feedback value.")
    updated = storage_store.update_prediction_feedback(
        prediction_id=prediction_id,
        feedback=req.feedback,
        actual_digit=req.actualDigit,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Prediction record not found.")
    return updated


@app.delete("/api/history/{prediction_id}")
def delete_prediction_record(prediction_id: str):
    deleted = storage_store.delete_prediction(prediction_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Prediction record not found.")
    return {"deleted": True}


@app.delete("/api/history")
def clear_prediction_history():
    storage_store.clear_predictions()
    return {"cleared": True}


# ---------------- Handwriting Reliability Benchmark ----------------
@app.get("/api/benchmark")
def get_benchmark():
    return storage_store.list_benchmark_entries()


@app.post("/api/benchmark/test")
def add_benchmark_test(req: BenchmarkTestRequest):
    if req.actualDigit < 0 or req.actualDigit > 9:
        raise HTTPException(status_code=400, detail="actualDigit must be between 0 and 9.")
    try:
        raw_bytes = decode_data_url(req.imageDataUrl)
        result = _run_prediction_pipeline(
            raw_bytes=raw_bytes,
            input_type="handwriting_benchmark",
            inner_size=req.innerSize,
            noise_threshold=req.noiseThreshold,
            center_by_mass=req.centerByMass,
            auto_invert=req.autoInvert,
            boost_thin_strokes=req.boostThinStrokes,
            save_to_history=False,
        )
        if not result["valid"]:
            return result

        pred = result["prediction"]
        prep = result["preprocessing"]
        is_correct = int(pred["predictedDigit"]) == int(req.actualDigit)

        saved = storage_store.add_benchmark_entry(
            {
                "actualDigit": int(req.actualDigit),
                "predictedDigit": int(pred["predictedDigit"]),
                "correct": is_correct,
                "confidence": pred["confidence"],
                "inferenceTimeMs": pred["inferenceTimeMs"],
                "styleTag": req.styleTag,
                "originalImage": prep["stages"][0]["image"],
                "preprocessedImage": prep["stages"][-1]["image"],
                "modelId": pred["explainability"]["modelId"],
                "modelName": pred["explainability"]["modelName"],
            }
        )
        return {
            "valid": True,
            "entry": saved,
            "prediction": pred,
            "benchmark": storage_store.list_benchmark_entries(),
        }
    except (ValueError, RuntimeError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.delete("/api/benchmark/{entry_id}")
def delete_benchmark_entry(entry_id: str):
    deleted = storage_store.delete_benchmark_entry(entry_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Benchmark entry not found.")
    return {"deleted": True}


@app.delete("/api/benchmark")
def clear_benchmark():
    storage_store.clear_benchmark_entries()
    return {"cleared": True}


# ---------------- Model Management ----------------
@app.get("/api/models")
def list_saved_models():
    return {
        "activeModel": ml_engine.get_active_model_info(),
        "models": ml_engine.list_models(),
    }


@app.post("/api/models/{model_id}/load")
def load_saved_model(model_id: str):
    try:
        meta = ml_engine.load_model(model_id)
        return {"loaded": True, "activeModel": meta}
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.delete("/api/models/{model_id}")
def delete_saved_model(model_id: str):
    deleted = ml_engine.delete_model(model_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Model not found.")
    return {"deleted": True}
