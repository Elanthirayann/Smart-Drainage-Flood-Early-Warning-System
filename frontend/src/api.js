const API_BASE = "";

export async function fetchRiskMap(scenario = "live") {
  const res = await fetch(`${API_BASE}/api/risk?scenario=${scenario}`);
  if (!res.ok) throw new Error("Failed to load risk map");
  return res.json();
}

export async function fetchForecast(wardId, scenario = "live") {
  const res = await fetch(`${API_BASE}/api/forecast?ward=${encodeURIComponent(wardId)}&scenario=${scenario}`);
  if (!res.ok) throw new Error("Failed to load ward forecast");
  return res.json();
}

export async function fetchComplaints(status = "all", severity = "all") {
  const params = new URLSearchParams();
  if (status && status !== "all") params.set("status", status);
  if (severity && severity !== "all") params.set("severity", severity);
  const res = await fetch(`${API_BASE}/api/complaints?${params.toString()}`);
  if (!res.ok) throw new Error("Failed to load complaints");
  return res.json();
}

export async function fetchAlerts(scenario = "live") {
  const res = await fetch(`${API_BASE}/api/alerts?scenario=${scenario}`);
  if (!res.ok) throw new Error("Failed to load priority alerts");
  return res.json();
}

export async function fetchMetrics() {
  const res = await fetch(`${API_BASE}/api/metrics`);
  if (!res.ok) throw new Error("Failed to load ML metrics");
  return res.json();
}

export async function predictDrainOnly(file) {
  const form = new FormData();
  form.append("photo", file);
  const res = await fetch(`${API_BASE}/predict-drain`, { method: "POST", body: form });
  if (!res.ok) throw new Error("Drain prediction failed");
  return res.json();
}

export async function submitComplaint({ photo, wardId, locationDesc, lat, lon, notes }) {
  const form = new FormData();
  form.append("photo", photo);
  form.append("ward_id", wardId);
  form.append("location_desc", locationDesc);
  form.append("lat", String(lat));
  form.append("lon", String(lon));
  form.append("notes", notes || "");
  const res = await fetch(`${API_BASE}/api/complaints`, { method: "POST", body: form });
  if (!res.ok) throw new Error("Complaint submission failed");
  return res.json();
}

export async function updateComplaintStatus(id, status) {
  const res = await fetch(`${API_BASE}/api/complaints/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
  if (!res.ok) throw new Error("Failed to update complaint status");
  return res.json();
}
