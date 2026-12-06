"""Module 1: Flood Risk Predictor — Dataset Generator & RF/XGBoost Trainer."""

from __future__ import annotations

import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import LabelEncoder
from xgboost import XGBClassifier

ROOT_DIR = Path(__file__).resolve().parents[2]
DATA_PATH = ROOT_DIR / "data" / "flood_risk_dataset.csv"
MODELS_DIR = ROOT_DIR / "models"

FEATURE_COLS = [
    "rain_24h_mm",
    "rain_72h_mm",
    "elevation_m",
    "dist_water_km",
    "drain_density",
    "imperv_pct",
    "past_floods",
]
CLASS_NAMES = ["Low", "Medium", "High"]


def generate_flood_dataset(n_samples: int = 3000, seed: int = 42) -> pd.DataFrame:
    """Generate a physically grounded Chennai-like urban flood risk dataset."""
    rng = np.random.default_rng(seed)

    rain_24h = rng.gamma(shape=2.2, scale=28.0, size=n_samples).clip(0.0, 260.0)
    rain_72h = (rain_24h * rng.uniform(1.4, 2.5, size=n_samples) + rng.normal(10, 8, size=n_samples)).clip(
        rain_24h, 500.0
    )
    elevation = rng.gamma(shape=2.0, scale=6.5, size=n_samples).clip(1.0, 45.0)
    dist_water = rng.exponential(scale=1.8, size=n_samples).clip(0.1, 8.0)
    drain_density = rng.uniform(0.45, 2.3, size=n_samples)
    imperv_pct = rng.uniform(40.0, 95.0, size=n_samples)
    past_floods = rng.poisson(lam=3.0, size=n_samples).clip(0, 12)

    # Physical flood susceptibility score
    score = (
        0.024 * rain_24h
        + 0.011 * rain_72h
        - 0.11 * elevation
        - 0.38 * dist_water
        - 0.85 * drain_density
        + 0.025 * imperv_pct
        + 0.24 * past_floods
        + rng.normal(0.0, 0.35, size=n_samples)
    )

    q_low, q_high = np.quantile(score, [0.36, 0.72])
    risk = np.where(score >= q_high, "High", np.where(score >= q_low, "Medium", "Low"))

    df = pd.DataFrame(
        {
            "rain_24h_mm": np.round(rain_24h, 2),
            "rain_72h_mm": np.round(rain_72h, 2),
            "elevation_m": np.round(elevation, 2),
            "dist_water_km": np.round(dist_water, 2),
            "drain_density": np.round(drain_density, 2),
            "imperv_pct": np.round(imperv_pct, 1),
            "past_floods": past_floods.astype(int),
            "risk": risk,
        }
    )
    return df


def train_and_evaluate() -> dict:
    """Train Random Forest & XGBoost, compare metrics, and save the best model."""
    DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
    MODELS_DIR.mkdir(parents=True, exist_ok=True)

    if DATA_PATH.exists():
        df = pd.read_csv(DATA_PATH)
    else:
        df = generate_flood_dataset()
        df.to_csv(DATA_PATH, index=False)

    X = df[FEATURE_COLS]
    le = LabelEncoder()
    le.fit(CLASS_NAMES)
    y = le.transform(df["risk"])

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    rf = RandomForestClassifier(
        n_estimators=200, max_depth=12, min_samples_split=4, random_state=42, n_jobs=-1
    )
    rf.fit(X_train, y_train)
    rf_pred = rf.predict(X_test)

    xgb = XGBClassifier(
        n_estimators=220,
        max_depth=5,
        learning_rate=0.08,
        subsample=0.9,
        colsample_bytree=0.9,
        eval_metric="mlogloss",
        random_state=42,
        n_jobs=-1,
    )
    xgb.fit(X_train, y_train)
    xgb_pred = xgb.predict(X_test)

    rf_acc = float(accuracy_score(y_test, rf_pred))
    rf_f1 = float(f1_score(y_test, rf_pred, average="macro"))
    rf_cm = confusion_matrix(y_test, rf_pred, labels=[0, 1, 2]).tolist()

    xgb_acc = float(accuracy_score(y_test, xgb_pred))
    xgb_f1 = float(f1_score(y_test, xgb_pred, average="macro"))
    xgb_cm = confusion_matrix(y_test, xgb_pred, labels=[0, 1, 2]).tolist()

    best_name = "XGBoost" if xgb_f1 >= rf_f1 else "Random Forest"
    best_model = xgb if xgb_f1 >= rf_f1 else rf

    joblib.dump(
        {"model": best_model, "label_encoder": le, "features": FEATURE_COLS, "model_name": best_name},
        MODELS_DIR / "risk_model.joblib",
    )

    importances = best_model.feature_importances_
    feature_importance = [
        {"feature": col, "importance": round(float(imp), 4)}
        for col, imp in sorted(zip(FEATURE_COLS, importances), key=lambda x: x[1], reverse=True)
    ]

    metrics = {
        "best_model": best_name,
        "dataset_rows": int(len(df)),
        "train_rows": int(len(X_train)),
        "test_rows": int(len(X_test)),
        "classes": CLASS_NAMES,
        "models": {
            "Random Forest": {
                "accuracy": round(rf_acc, 4),
                "f1_macro": round(rf_f1, 4),
                "confusion_matrix": rf_cm,
            },
            "XGBoost": {
                "accuracy": round(xgb_acc, 4),
                "f1_macro": round(xgb_f1, 4),
                "confusion_matrix": xgb_cm,
            },
        },
        "feature_importance": feature_importance,
    }

    with open(MODELS_DIR / "risk_metrics.json", "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)

    print(f"[Module 1] Best model: {best_name} | RF F1={rf_f1:.4f} | XGB F1={xgb_f1:.4f}")
    return metrics


if __name__ == "__main__":
    train_and_evaluate()
