"""Module 3: FastAPI Backend — Smart Drainage & Flood Early Warning System."""

from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
from pathlib import Path
import time
from typing import Any
import uuid

from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from backend.app.database import (
    UPLOADS_DIR,
    init_db,
    insert_complaint,
    list_complaints,
    seed_initial_complaints,
    update_complaint_status,
)
from backend.app.ml_service import (
    get_all_metrics,
    load_models,
    predict_drain_bytes,
    predict_ward_risk,
)
from backend.app.wards_data import CHENNAI_WARDS, get_wards_geojson
from backend.app.weather_service import fetch_ward_forecast


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    load_models()
    seed_initial_complaints(predict_drain_bytes)
    yield


app = FastAPI(
    title="Smart Drainage & Flood Early Warning API",
    description="Flood Risk Predictor (Module 1) + MobileNetV2 Drain Blockage Detector (Module 2) + Early-Warning Portal (Module 3)",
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

UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")


class ComplaintStatusUpdate(BaseModel):
    status: str


def _find_ward(ward_ref: str) -> dict[str, Any] | None:
    ref = ward_ref.strip().lower()
    for w in CHENNAI_WARDS:
        if w["ward_id"].lower() == ref or w["name"].lower() == ref:
            return w
    return None


@app.get("/api/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "city": "Chennai"}


@app.get("/api/risk")
async def get_risk_map(scenario: str = Query("live", pattern="^(live|moderate|monsoon)$")) -> dict[str, Any]:
    """Return ward-level flood risk scores, GeoJSON boundaries, and summary KPIs."""
    forecasts = await asyncio.gather(
        *(fetch_ward_forecast(w["lat"], w["lon"], scenario=scenario) for w in CHENNAI_WARDS)
    )

    complaints = list_complaints()
    active_by_ward: dict[str, dict[str, int]] = {}
    for c in complaints:
        wid = c["ward_id"]
        if wid not in active_by_ward:
            active_by_ward[wid] = {"open": 0, "blocked": 0, "partial": 0}
        if c["status"] != "Resolved":
            active_by_ward[wid]["open"] += 1
            cls_low = c["predicted_class"].lower()
            if "overflow" in cls_low or (cls_low.startswith("blocked")):
                active_by_ward[wid]["blocked"] += 1
            elif "partial" in cls_low:
                active_by_ward[wid]["partial"] += 1

    geojson = get_wards_geojson()
    wards_out = []

    for ward, fc, feature in zip(CHENNAI_WARDS, forecasts, geojson["features"]):
        pred = predict_ward_risk(ward, fc["rain_24h_mm"], fc["rain_72h_mm"])
        counts = active_by_ward.get(ward["ward_id"], {"open": 0, "blocked": 0, "partial": 0})
        is_priority = (pred["risk_class"] in ("High", "Medium")) and (counts["blocked"] > 0 or counts["partial"] > 0)

        ward_record = {
            **ward,
            "rain_24h_mm": fc["rain_24h_mm"],
            "rain_72h_mm": fc["rain_72h_mm"],
            "weather_source": fc["source"],
            "risk_class": pred["risk_class"],
            "risk_score": pred["risk_score"],
            "probabilities": pred["probabilities"],
            "model_name": pred["model_name"],
            "open_complaints": counts["open"],
            "blocked_drains": counts["blocked"],
            "partial_drains": counts["partial"],
            "priority_alert": is_priority,
        }
        wards_out.append(ward_record)
        feature["properties"].update(
            {
                "rain_24h_mm": fc["rain_24h_mm"],
                "rain_72h_mm": fc["rain_72h_mm"],
                "risk_class": pred["risk_class"],
                "risk_score": pred["risk_score"],
                "open_complaints": counts["open"],
                "blocked_drains": counts["blocked"],
                "priority_alert": is_priority,
            }
        )

    high_risk_count = sum(1 for w in wards_out if w["risk_class"] == "High")
    max_rain_24h = max((w["rain_24h_mm"] for w in wards_out), default=0.0)
    open_complaints = sum(1 for c in complaints if c["status"] != "Resolved")
    blocked_drains = sum(
        1
        for c in complaints
        if c["status"] != "Resolved" and ("blocked" in c["predicted_class"].lower())
    )

    return {
        "scenario": scenario,
        "summary": {
            "rain_next_24h_mm": round(max_rain_24h, 1),
            "high_risk_wards": high_risk_count,
            "open_complaints": open_complaints,
            "blocked_drains": blocked_drains,
        },
        "wards": wards_out,
        "geojson": geojson,
    }


@app.get("/api/forecast")
async def get_ward_forecast(
    ward: str = Query("W01", description="Ward ID (e.g. W01) or Ward Name (e.g. Velachery)"),
    scenario: str = Query("live", pattern="^(live|moderate|monsoon)$"),
) -> dict[str, Any]:
    """Return 24-72h hourly rainfall forecast from Open-Meteo for a ward."""
    w = _find_ward(ward)
    if not w:
        raise HTTPException(status_code=404, detail=f"Ward '{ward}' not found")
    fc = await fetch_ward_forecast(w["lat"], w["lon"], scenario=scenario)
    return {
        "ward_id": w["ward_id"],
        "ward_name": w["name"],
        **fc,
    }


@app.post("/predict-drain")
async def predict_drain_endpoint(photo: UploadFile = File(...)) -> dict[str, Any]:
    """Module 2 standalone endpoint: classify drain photo + return Grad-CAM heatmap."""
    raw = await photo.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Empty image file")
    t0 = time.perf_counter()
    result = predict_drain_bytes(raw)
    result["inference_ms"] = round((time.perf_counter() - t0) * 1000, 1)
    return result


@app.post("/api/complaints")
async def create_complaint(
    photo: UploadFile = File(...),
    ward_id: str = Form(...),
    location_desc: str = Form(...),
    lat: float = Form(...),
    lon: float = Form(...),
    notes: str = Form(""),
) -> dict[str, Any]:
    """Citizen portal: upload drain photo + GPS, run MobileNetV2 + Grad-CAM, and save to SQLite."""
    w = _find_ward(ward_id)
    if not w:
        raise HTTPException(status_code=404, detail=f"Ward '{ward_id}' not found")

    raw = await photo.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Empty image file")

    ext = Path(photo.filename or "drain.png").suffix.lower() or ".png"
    if ext not in (".png", ".jpg", ".jpeg", ".webp"):
        ext = ".png"
    filename = f"complaint_{uuid.uuid4().hex[:10]}{ext}"
    (UPLOADS_DIR / filename).write_bytes(raw)

    pred = predict_drain_bytes(raw)
    created = insert_complaint(
        ward_id=w["ward_id"],
        ward_name=w["name"],
        location_desc=location_desc,
        lat=lat,
        lon=lon,
        predicted_class=pred["predicted_class"],
        confidence=pred["confidence"],
        probabilities=pred["probabilities"],
        image_url=f"/uploads/{filename}",
        gradcam_base64=pred["gradcam_base64"],
        status="Open",
        notes=notes,
    )
    return created


@app.get("/api/complaints")
async def get_complaints(
    status: str | None = Query(None),
    severity: str | None = Query(None),
) -> list[dict[str, Any]]:
    """Admin view: list citizen complaints with optional status and severity filters."""
    return list_complaints(status=status, severity=severity)


@app.patch("/api/complaints/{complaint_id}")
async def patch_complaint(complaint_id: int, body: ComplaintStatusUpdate) -> dict[str, Any]:
    """Update complaint status (Open / Dispatched / Resolved)."""
    if body.status not in ("Open", "Dispatched", "Resolved"):
        raise HTTPException(status_code=400, detail="Invalid status")
    updated = update_complaint_status(complaint_id, body.status)
    if not updated:
        raise HTTPException(status_code=404, detail="Complaint not found")
    return updated


@app.get("/api/alerts")
async def get_priority_alerts(scenario: str = Query("live", pattern="^(live|moderate|monsoon)$")) -> list[dict[str, Any]]:
    """Priority Fusion: wards that have High/Medium flood risk AND active blocked/partial drains."""
    risk_data = await get_risk_map(scenario=scenario)
    complaints = list_complaints()

    alerts = []
    for w in risk_data["wards"]:
        ward_complaints = [
            c
            for c in complaints
            if c["ward_id"] == w["ward_id"]
            and c["status"] != "Resolved"
            and c["predicted_class"] != "Clean"
        ]
        if not ward_complaints:
            continue

        has_blocked = any("overflow" in c["predicted_class"].lower() or c["predicted_class"].lower().startswith("blocked") for c in ward_complaints)
        if w["risk_class"] == "High" and has_blocked:
            level = "CRITICAL"
            action = "Immediate desilting crew + mobile pump dispatch required before peak rainfall."
        elif w["risk_class"] in ("High", "Medium"):
            level = "HIGH"
            action = "Schedule priority drain clearance and pre-position flood barriers."
        else:
            level = "WATCH"
            action = "Clear reported drain obstruction during routine ward inspection."

        alerts.append(
            {
                "ward_id": w["ward_id"],
                "ward_name": w["name"],
                "level": level,
                "risk_class": w["risk_class"],
                "risk_score": w["risk_score"],
                "rain_24h_mm": w["rain_24h_mm"],
                "active_blocked_count": len(ward_complaints),
                "recommended_action": action,
                "complaints": ward_complaints[:3],
            }
        )

    order = {"CRITICAL": 0, "HIGH": 1, "WATCH": 2}
    alerts.sort(key=lambda a: (order.get(a["level"], 9), -a["risk_score"]))
    return alerts


@app.get("/api/metrics")
async def get_metrics() -> dict[str, Any]:
    """Return Module 1 (RF vs XGBoost) and Module 2 (MobileNetV2) evaluation metrics."""
    return get_all_metrics()
