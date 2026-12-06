"""SQLite persistence for citizen drain complaints and admin status tracking."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import sqlite3
from typing import Any

ROOT_DIR = Path(__file__).resolve().parents[2]
DB_PATH = ROOT_DIR / "data" / "drainage.db"
UPLOADS_DIR = ROOT_DIR / "data" / "uploads"


def get_connection() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    with get_connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS complaints (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                ward_id TEXT NOT NULL,
                ward_name TEXT NOT NULL,
                location_desc TEXT NOT NULL,
                lat REAL NOT NULL,
                lon REAL NOT NULL,
                predicted_class TEXT NOT NULL,
                confidence REAL NOT NULL,
                probabilities_json TEXT NOT NULL,
                image_url TEXT NOT NULL,
                gradcam_base64 TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'Open',
                notes TEXT DEFAULT '',
                created_at TEXT NOT NULL
            )
            """
        )
        conn.commit()


def seed_initial_complaints(predict_fn) -> None:
    """Seed realistic initial complaints matching PDF Figure 4 if the DB is empty."""
    with get_connection() as conn:
        count = conn.execute("SELECT COUNT(*) FROM complaints").fetchone()[0]
        if count > 0:
            return

    from ml.drain_model.generate_drain_images import generate_image
    import io

    samples = [
        ("W01", "Velachery", "Velachery - Main Rd", 12.9802, 80.2194, "blocked", 201, "Open", "Waterlogging near Vijayanagar bus stand"),
        ("W02", "T. Nagar", "T. Nagar - 4th St", 13.0405, 80.2330, "partial", 202, "Open", "Plastic wrappers & dry leaves on grate"),
        ("W04", "Adyar", "Adyar - Bridge Rd", 13.0028, 80.2552, "blocked", 203, "Dispatched", "Overflowing storm drain near canal"),
        ("W05", "Tambaram", "Tambaram - Station Rd", 12.9255, 80.1021, "clean", 204, "Resolved", "Cleared during morning inspection"),
        ("W06", "Perungudi", "Perungudi - OMR", 12.9648, 80.2449, "partial", 205, "Open", "Silt buildup along service lane"),
    ]

    now = datetime.now(timezone.utc)
    for idx, (ward_id, ward_name, loc, lat, lon, cls, seed, status, notes) in enumerate(samples):
        img = generate_image(cls, seed)
        filename = f"seed_{ward_id.lower()}_{cls}.png"
        save_path = UPLOADS_DIR / filename
        img.save(save_path)

        buf = io.BytesIO()
        img.save(buf, format="PNG")
        pred = predict_fn(buf.getvalue())

        created_at = (now - timedelta(hours=idx * 2 + 1)).isoformat()
        insert_complaint(
            ward_id=ward_id,
            ward_name=ward_name,
            location_desc=loc,
            lat=lat,
            lon=lon,
            predicted_class=pred["predicted_class"],
            confidence=pred["confidence"],
            probabilities=pred["probabilities"],
            image_url=f"/uploads/{filename}",
            gradcam_base64=pred["gradcam_base64"],
            status=status,
            notes=notes,
            created_at=created_at,
        )


def insert_complaint(
    *,
    ward_id: str,
    ward_name: str,
    location_desc: str,
    lat: float,
    lon: float,
    predicted_class: str,
    confidence: float,
    probabilities: dict[str, float],
    image_url: str,
    gradcam_base64: str,
    status: str = "Open",
    notes: str = "",
    created_at: str | None = None,
) -> dict[str, Any]:
    ts = created_at or datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO complaints (
                ward_id, ward_name, location_desc, lat, lon,
                predicted_class, confidence, probabilities_json,
                image_url, gradcam_base64, status, notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                ward_id,
                ward_name,
                location_desc,
                lat,
                lon,
                predicted_class,
                confidence,
                json.dumps(probabilities),
                image_url,
                gradcam_base64,
                status,
                notes,
                ts,
            ),
        )
        conn.commit()
        row_id = cur.lastrowid
    return get_complaint_by_id(row_id)


def _row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
    d = dict(row)
    d["probabilities"] = json.loads(d.pop("probabilities_json"))
    return d


def get_complaint_by_id(complaint_id: int) -> dict[str, Any] | None:
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM complaints WHERE id = ?", (complaint_id,)).fetchone()
    return _row_to_dict(row) if row else None


def list_complaints(status: str | None = None, severity: str | None = None) -> list[dict[str, Any]]:
    query = "SELECT * FROM complaints WHERE 1=1"
    params: list[Any] = []
    if status and status.lower() != "all":
        query += " AND LOWER(status) = LOWER(?)"
        params.append(status)
    if severity and severity.lower() != "all":
        query += " AND LOWER(predicted_class) LIKE LOWER(?)"
        params.append(f"%{severity}%")
    query += " ORDER BY id DESC"

    with get_connection() as conn:
        rows = conn.execute(query, params).fetchall()
    return [_row_to_dict(r) for r in rows]


def update_complaint_status(complaint_id: int, status: str) -> dict[str, Any] | None:
    with get_connection() as conn:
        conn.execute("UPDATE complaints SET status = ? WHERE id = ?", (status, complaint_id))
        conn.commit()
    return get_complaint_by_id(complaint_id)
