# INKLAB — Handwritten Digit Recognition Research Laboratory

INKLAB is a full-stack handwritten digit recognition research application built with **React + TypeScript + Tailwind CSS + Recharts** on the frontend and **FastAPI + TensorFlow/Keras + Pillow + scikit-learn** on the backend.

## Key Capabilities

- **Automatic MNIST Dataset Integration**: Checks local cache (`backend/storage/mnist/mnist.npz`) on startup, downloads automatically from the official TensorFlow/Keras repository if missing, validates shapes (`60,000` train / `10,000` test, `28×28`, classes `0–9`) and SHA-256 checksums, and avoids duplicate downloads.
- **Real MNIST Dataset Explorer**: Browse train/test samples, filter by digit or index, generate random samples, inspect class imbalance, and view full `28×28` grayscale pixel intensity matrices.
- **10-Stage Handwriting Preprocessing & Studio**: Validates meaningful single-digit input (rejecting blank, cluttered, or multi-digit inputs), corrects polarity, crops to bounding box preserving aspect ratio, scales into an inner box, pads to `28×28`, centers by intensity center-of-mass, normalizes to `[0, 1]`, and verifies `(1, 28, 28, 1)` float32 tensor format.
- **Real Model Training & Persistence**: Train **Model A (Neural Network / MLP)** and **Model B (Convolutional Neural Network / CNN)** on the 60,000 MNIST training samples with Pause, Resume, Stop, best checkpointing, live epoch logs, and `.keras` model version persistence.
- **Evaluation & Model Comparison**: Evaluate on all 10,000 test images with interactive confusion matrix cell inspection, automated error analysis, per-class metrics, inference latency, and side-by-side MLP vs CNN comparison.
- **Reliable Inference & Explainability ("How the AI Sees")**: Returns real model predictions, top-3 candidates, uncertainty detection, TensorFlow `GradientTape` saliency maps, and real `Conv2D` filter activations.
- **Handwriting Reliability Benchmark & Persistent History**: Separately measure real-world manual handwriting accuracy across style variations and persist/filter/export prediction history.

## Setup & Running

### 1. Backend Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### 2. Frontend Setup

```powershell
npm install
npm run dev -- --port 5173 --strictPort
```

Or run both together on Windows using:

```powershell
.\start-inklab.ps1
```
