# Smart Drainage & Flood Early Warning System

A CPU-friendly, laptop-ready final-year engineering project implementing all three connected modules:

1. **Module 1 — Flood Risk Predictor (`ml/risk_model/`)**: Random Forest & XGBoost classifiers trained on ward-level rainfall and terrain features (`rain_24h_mm`, `rain_72h_mm`, `elevation_m`, `dist_water_km`, `drain_density`, `imperv_pct`, `past_floods`).
2. **Module 2 — Drain Blockage Detector (`ml/drain_model/`)**: MobileNetV2 transfer learning (PyTorch CPU) classifying 224×224 drain photos into `Clean`, `Partially Blocked`, and `Blocked / Overflowing` with **Grad-CAM** visual heatmaps.
3. **Module 3 — Early-Warning Portal (`backend/` + `frontend/`)**: FastAPI + SQLite + Open-Meteo 72h rainfall API + React + Vite + Tailwind CSS + Leaflet GeoJSON Choropleth + Recharts + Framer Motion.

---

## Quick Start

### 1. Train ML Models (if not already trained)
```powershell
.\.venv\Scripts\python.exe -m ml.risk_model.train_risk_model
.\.venv\Scripts\python.exe -m ml.drain_model.train_drain_model
```
> **Optional:** To use your own Kaggle/Roboflow/phone drain photos, place them in `data/drain_images/clean/`, `data/drain_images/partial/`, and `data/drain_images/blocked/`, then re-run `train_drain_model`.

### 2. Start Backend (FastAPI)
```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --reload --port 8000
```
API docs available at `http://127.0.0.1:8000/docs`.

### 3. Start Frontend (React + Vite)
```powershell
cd frontend
pnpm dev
```
Open `http://localhost:5173`.

---

## Key API Endpoints
- `GET /api/risk?scenario=live|moderate|monsoon` — Ward flood risk scores + GeoJSON + summary KPIs
- `GET /api/forecast?ward=W01` — 72-hour hourly Open-Meteo rainfall forecast
- `POST /predict-drain` — Standalone MobileNetV2 + Grad-CAM inference
- `POST /api/complaints` — Upload citizen drain photo + GPS location
- `GET /api/complaints` — Admin queue with status/severity filters
- `PATCH /api/complaints/{id}` — Update status (`Open`, `Dispatched`, `Resolved`)
- `GET /api/alerts` — Priority Fusion alerts (High/Medium risk wards with active blocked drains)
- `GET /api/metrics` — Saved RF vs. XGBoost and MobileNetV2 evaluation metrics
