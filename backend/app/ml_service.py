"""ML inference service loading Module 1 (Risk Predictor) and Module 2 (MobileNetV2 + Grad-CAM)."""

from __future__ import annotations

import io
import json
from pathlib import Path
from typing import Any

import joblib
import pandas as pd
from PIL import Image
import torch

from ml.drain_model.gradcam import predict_with_gradcam
from ml.drain_model.train_drain_model import build_mobilenetv2

ROOT_DIR = Path(__file__).resolve().parents[2]
MODELS_DIR = ROOT_DIR / "models"

_RISK_BUNDLE: dict[str, Any] | None = None
_DRAIN_MODEL: torch.nn.Module | None = None
_DRAIN_CLASSES: list[str] = ["Clean", "Partially Blocked", "Blocked / Overflowing"]


def load_models() -> None:
    """Load saved Module 1 and Module 2 models into memory."""
    global _RISK_BUNDLE, _DRAIN_MODEL, _DRAIN_CLASSES

    risk_path = MODELS_DIR / "risk_model.joblib"
    if risk_path.exists():
        _RISK_BUNDLE = joblib.load(risk_path)

    drain_path = MODELS_DIR / "drain_mobilenetv2.pt"
    if drain_path.exists():
        ckpt = torch.load(drain_path, map_location="cpu", weights_only=False)
        classes = ckpt.get("classes", _DRAIN_CLASSES)
        model = build_mobilenetv2(num_classes=len(classes))
        model.load_state_dict(ckpt["state_dict"])
        model.eval()
        _DRAIN_MODEL = model
        _DRAIN_CLASSES = classes


def predict_ward_risk(ward: dict[str, Any], rain_24h_mm: float, rain_72h_mm: float) -> dict[str, Any]:
    """Predict Low / Medium / High flood risk for a ward given live/simulated rainfall."""
    if _RISK_BUNDLE is None:
        # Fallback heuristic if model hasn't been trained yet
        score = min(1.0, max(0.05, (rain_24h_mm / 120.0) * 0.6 + (ward["past_floods"] / 10.0) * 0.4))
        risk = "High" if score >= 0.65 else ("Medium" if score >= 0.35 else "Low")
        return {
            "risk_class": risk,
            "risk_score": round(score, 3),
            "probabilities": {"Low": 0.2, "Medium": 0.3, "High": 0.5},
            "model_name": "Fallback",
        }

    features = _RISK_BUNDLE["features"]
    row = pd.DataFrame(
        [
            {
                "rain_24h_mm": rain_24h_mm,
                "rain_72h_mm": rain_72h_mm,
                "elevation_m": ward["elevation_m"],
                "dist_water_km": ward["dist_water_km"],
                "drain_density": ward["drain_density"],
                "imperv_pct": ward["imperv_pct"],
                "past_floods": ward["past_floods"],
            }
        ]
    )[features]

    model = _RISK_BUNDLE["model"]
    le = _RISK_BUNDLE["label_encoder"]
    probs = model.predict_proba(row)[0]
    classes = list(le.classes_)
    prob_map = {cls: round(float(probs[i]), 4) for i, cls in enumerate(classes)}
    pred_idx = int(probs.argmax())
    risk_class = classes[pred_idx]

    # Continuous 0-1 severity score combining Medium and High probability
    risk_score = round(float(prob_map.get("High", 0.0) + 0.5 * prob_map.get("Medium", 0.0)), 4)

    return {
        "risk_class": risk_class,
        "risk_score": risk_score,
        "probabilities": prob_map,
        "model_name": _RISK_BUNDLE.get("model_name", "XGBoost"),
    }


def predict_drain_bytes(image_bytes: bytes) -> dict[str, Any]:
    """Run MobileNetV2 + Grad-CAM on raw uploaded image bytes."""
    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    if _DRAIN_MODEL is None:
        raise RuntimeError("Drain MobileNetV2 model is not loaded. Run train_drain_model.py first.")
    return predict_with_gradcam(_DRAIN_MODEL, img, _DRAIN_CLASSES, device="cpu")


def get_all_metrics() -> dict[str, Any]:
    """Return saved Module 1 and Module 2 evaluation metrics for the dashboard."""
    risk_metrics = {}
    drain_metrics = {}
    rm_path = MODELS_DIR / "risk_metrics.json"
    dm_path = MODELS_DIR / "drain_metrics.json"
    if rm_path.exists():
        risk_metrics = json.loads(rm_path.read_text(encoding="utf-8"))
    if dm_path.exists():
        drain_metrics = json.loads(dm_path.read_text(encoding="utf-8"))
    return {"risk_model": risk_metrics, "drain_model": drain_metrics}
