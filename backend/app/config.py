from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
STORAGE_DIR = BASE_DIR / "storage"
MNIST_DIR = STORAGE_DIR / "mnist"
MNIST_FILE = MNIST_DIR / "mnist.npz"
MODELS_DIR = STORAGE_DIR / "models"
HISTORY_FILE = STORAGE_DIR / "prediction_history.json"
BENCHMARK_FILE = STORAGE_DIR / "handwriting_benchmark.json"

MNIST_URL = "https://storage.googleapis.com/tensorflow/tf-keras-datasets/mnist.npz"
MNIST_SOURCE_NAME = "TensorFlow / Keras Official MNIST Repository"

for directory in (STORAGE_DIR, MNIST_DIR, MODELS_DIR):
    directory.mkdir(parents=True, exist_ok=True)
