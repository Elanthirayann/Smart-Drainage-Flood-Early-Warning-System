"""Open-Meteo live 24-72h rainfall forecast service with caching and scenario simulation."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import time
from typing import Any

import httpx

# Simple in-memory cache: {(lat, lon): (timestamp, data)}
_FORECAST_CACHE: dict[tuple[float, float], tuple[float, dict[str, Any]]] = {}
CACHE_TTL_SECONDS = 1800  # 30 minutes


def _fallback_hourly_forecast(lat: float, lon: float, scenario: str = "live") -> dict[str, Any]:
    """Deterministic fallback forecast if Open-Meteo is unreachable."""
    now = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
    hours = []
    # Scale rainfall by scenario
    base_peak = 2.0 if scenario == "live" else (11.5 if scenario == "moderate" else 22.0)
    spatial_factor = 1.0 + ((lat - 13.0) * -2.2 + (lon - 80.2) * 1.5) * 0.25
    spatial_factor = max(0.65, min(1.45, spatial_factor))

    for h in range(72):
        ts = (now + timedelta(hours=h)).isoformat()
        # Two storm pulses over 72h
        import math

        wave = max(0.0, math.sin(h / 7.5)) * 0.7 + max(0.0, math.cos((h - 14) / 11.0)) * 0.3
        mm = round(base_peak * spatial_factor * wave * 0.45, 2)
        hours.append({"time": ts, "rain_mm": mm})

    rain_24h = round(sum(x["rain_mm"] for x in hours[:24]), 2)
    rain_72h = round(sum(x["rain_mm"] for x in hours[:72]), 2)
    return {
        "source": "Fallback Simulation" if scenario == "live" else f"Simulated ({scenario.title()} Monsoon)",
        "rain_24h_mm": rain_24h,
        "rain_72h_mm": rain_72h,
        "hourly": hours,
    }


async def fetch_ward_forecast(lat: float, lon: float, scenario: str = "live") -> dict[str, Any]:
    """Fetch 72h rainfall forecast from Open-Meteo or apply storm simulation scenario."""
    if scenario in ("moderate", "monsoon"):
        return _fallback_hourly_forecast(lat, lon, scenario=scenario)

    key = (round(lat, 3), round(lon, 3))
    now_ts = time.time()
    cached = _FORECAST_CACHE.get(key)
    if cached and (now_ts - cached[0]) < CACHE_TTL_SECONDS:
        return cached[1]

    url = "https://api.open-meteo.com/v1/forecast"
    params = {
        "latitude": lat,
        "longitude": lon,
        "hourly": "precipitation,rain",
        "forecast_days": 3,
        "timezone": "Asia/Kolkata",
    }

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(url, params=params)
            resp.raise_for_status()
            data = resp.json()

        times = data.get("hourly", {}).get("time", [])[:72]
        precips = data.get("hourly", {}).get("precipitation", [])[:72]
        hourly = [
            {"time": t, "rain_mm": round(float(p or 0.0), 2)}
            for t, p in zip(times, precips)
        ]
        rain_24h = round(sum(x["rain_mm"] for x in hourly[:24]), 2)
        rain_72h = round(sum(x["rain_mm"] for x in hourly[:72]), 2)
        result = {
            "source": "Open-Meteo Live API",
            "rain_24h_mm": rain_24h,
            "rain_72h_mm": rain_72h,
            "hourly": hourly,
        }
        _FORECAST_CACHE[key] = (now_ts, result)
        return result
    except Exception:
        return _fallback_hourly_forecast(lat, lon, scenario="live")
