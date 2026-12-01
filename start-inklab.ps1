$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $Root "backend"
$VenvPython = Join-Path $BackendDir ".venv\Scripts\python.exe"

if (-not (Test-Path $VenvPython)) {
    Write-Host "Backend virtual environment not found at $VenvPython" -ForegroundColor Red
    Write-Host "Create it first with: cd backend; python -m venv .venv; .\.venv\Scripts\pip install -r requirements.txt"
    exit 1
}

Write-Host "Starting INKLAB Backend (FastAPI on http://127.0.0.1:8000)..." -ForegroundColor Green
Start-Process -FilePath $VenvPython -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000" -WorkingDirectory $BackendDir

Write-Host "Starting INKLAB Frontend (Vite on http://localhost:5173)..." -ForegroundColor Green
Set-Location $Root
npm run dev -- --port 5173 --strictPort
