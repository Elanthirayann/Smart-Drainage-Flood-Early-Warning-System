"""Chennai ward metadata and GeoJSON boundary definitions for Module 1 & Module 3."""

from typing import Any

# Realistic Chennai ward centers and static GIS features matching PDF Section 8:
# elevation_m, dist_water_km, drain_density, imperv_pct, past_floods
CHENNAI_WARDS: list[dict[str, Any]] = [
    {
        "ward_id": "W01",
        "name": "Velachery",
        "lat": 12.9815,
        "lon": 80.2180,
        "elevation_m": 4.0,
        "dist_water_km": 0.6,
        "drain_density": 0.8,
        "imperv_pct": 78.0,
        "past_floods": 6,
        "population": 315000,
    },
    {
        "ward_id": "W02",
        "name": "T. Nagar",
        "lat": 13.0418,
        "lon": 80.2341,
        "elevation_m": 8.0,
        "dist_water_km": 2.1,
        "drain_density": 1.4,
        "imperv_pct": 85.0,
        "past_floods": 3,
        "population": 280000,
    },
    {
        "ward_id": "W03",
        "name": "Anna Nagar",
        "lat": 13.0850,
        "lon": 80.2101,
        "elevation_m": 16.0,
        "dist_water_km": 3.8,
        "drain_density": 1.9,
        "imperv_pct": 70.0,
        "past_floods": 1,
        "population": 340000,
    },
    {
        "ward_id": "W04",
        "name": "Adyar",
        "lat": 13.0012,
        "lon": 80.2565,
        "elevation_m": 3.0,
        "dist_water_km": 0.3,
        "drain_density": 1.1,
        "imperv_pct": 72.0,
        "past_floods": 7,
        "population": 265000,
    },
    {
        "ward_id": "W05",
        "name": "Tambaram",
        "lat": 12.9249,
        "lon": 80.1000,
        "elevation_m": 30.0,
        "dist_water_km": 4.5,
        "drain_density": 1.0,
        "imperv_pct": 55.0,
        "past_floods": 2,
        "population": 295000,
    },
    {
        "ward_id": "W06",
        "name": "Perungudi",
        "lat": 12.9654,
        "lon": 80.2461,
        "elevation_m": 3.5,
        "dist_water_km": 0.5,
        "drain_density": 0.7,
        "imperv_pct": 76.0,
        "past_floods": 6,
        "population": 210000,
    },
    {
        "ward_id": "W07",
        "name": "Mylapore",
        "lat": 13.0368,
        "lon": 80.2676,
        "elevation_m": 6.5,
        "dist_water_km": 1.1,
        "drain_density": 1.3,
        "imperv_pct": 82.0,
        "past_floods": 4,
        "population": 240000,
    },
    {
        "ward_id": "W08",
        "name": "Guindy",
        "lat": 13.0067,
        "lon": 80.2206,
        "elevation_m": 11.0,
        "dist_water_km": 1.5,
        "drain_density": 1.5,
        "imperv_pct": 74.0,
        "past_floods": 2,
        "population": 195000,
    },
    {
        "ward_id": "W09",
        "name": "Kodambakkam",
        "lat": 13.0521,
        "lon": 80.2255,
        "elevation_m": 9.5,
        "dist_water_km": 2.4,
        "drain_density": 1.2,
        "imperv_pct": 84.0,
        "past_floods": 3,
        "population": 255000,
    },
    {
        "ward_id": "W10",
        "name": "Royapuram",
        "lat": 13.1137,
        "lon": 80.2954,
        "elevation_m": 5.0,
        "dist_water_km": 0.4,
        "drain_density": 1.0,
        "imperv_pct": 80.0,
        "past_floods": 5,
        "population": 230000,
    },
    {
        "ward_id": "W11",
        "name": "Sholinganallur",
        "lat": 12.9010,
        "lon": 80.2279,
        "elevation_m": 3.2,
        "dist_water_km": 0.7,
        "drain_density": 0.65,
        "imperv_pct": 71.0,
        "past_floods": 6,
        "population": 275000,
    },
    {
        "ward_id": "W12",
        "name": "Ambattur",
        "lat": 13.1143,
        "lon": 80.1548,
        "elevation_m": 19.0,
        "dist_water_km": 2.9,
        "drain_density": 1.35,
        "imperv_pct": 66.0,
        "past_floods": 2,
        "population": 310000,
    },
]


def _make_hexagon_polygon(lat: float, lon: float, radius_deg: float = 0.019) -> list[list[float]]:
    """Create a clean 6-sided polygon around a ward center for GeoJSON choropleth rendering."""
    import math

    coords = []
    for i in range(6):
        angle = math.radians(60 * i + 15)
        # Adjust longitude scaling at ~13 deg N latitude
        d_lon = (radius_deg * 1.05) * math.cos(angle)
        d_lat = (radius_deg * 0.88) * math.sin(angle)
        coords.append([round(lon + d_lon, 5), round(lat + d_lat, 5)])
    coords.append(coords[0])
    return coords


def get_wards_geojson() -> dict[str, Any]:
    """Return a GeoJSON FeatureCollection for all Chennai wards."""
    features = []
    for w in CHENNAI_WARDS:
        features.append(
            {
                "type": "Feature",
                "properties": {
                    "ward_id": w["ward_id"],
                    "name": w["name"],
                    "lat": w["lat"],
                    "lon": w["lon"],
                    "elevation_m": w["elevation_m"],
                    "dist_water_km": w["dist_water_km"],
                    "drain_density": w["drain_density"],
                    "imperv_pct": w["imperv_pct"],
                    "past_floods": w["past_floods"],
                    "population": w["population"],
                },
                "geometry": {
                    "type": "Polygon",
                    "coordinates": [_make_hexagon_polygon(w["lat"], w["lon"])],
                },
            }
        )
    return {"type": "FeatureCollection", "features": features}
