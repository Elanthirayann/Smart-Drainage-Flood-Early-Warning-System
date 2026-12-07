import React, { useEffect, useState } from "react";
import { MapContainer, TileLayer, GeoJSON, Marker, Popup, Polyline } from "react-leaflet";
import L from "leaflet";
import { motion, AnimatePresence } from "framer-motion";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import {
  AlertTriangle,
  CloudRain,
  Droplets,
  MapPin,
  ShieldAlert,
  Eye,
  X,
} from "lucide-react";
import { fetchForecast } from "../api";

// Custom pin icons for citizen complaints
const createPinIcon = (cls) => {
  const low = (cls || "").toLowerCase();
  const color = low.includes("overflow") || low.startsWith("blocked")
    ? "#ef4444"
    : low.includes("partial")
    ? "#f59e0b"
    : "#10b981";
  return L.divIcon({
    className: "custom-drain-pin",
    html: `<div style="width:14px;height:14px;border-radius:9999px;background:${color};border:2px solid #ffffff;box-shadow:0 0 10px ${color};"></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });
};

const priorityBeaconIcon = L.divIcon({
  className: "priority-beacon-wrapper",
  html: `<div class="priority-beacon"></div>`,
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

// Approximate Adyar River & Cooum River polylines for Chennai visual context
const ADYAR_RIVER = [
  [12.995, 80.135],
  [13.005, 80.185],
  [13.008, 80.222],
  [13.012, 80.258],
  [13.016, 80.278],
];

const RISK_COLORS = {
  High: { fill: "#ef4444", border: "#fca5a5" },
  Medium: { fill: "#f59e0b", border: "#fde68a" },
  Low: { fill: "#10b981", border: "#6ee7b7" },
};

export default function RiskMapView({ riskData, complaints, alerts, scenario, onNavigateReport }) {
  const [selectedWard, setSelectedWard] = useState(null);
  const [forecast, setForecast] = useState(null);
  const [loadingForecast, setLoadingForecast] = useState(false);
  const [inspectComplaint, setInspectComplaint] = useState(null);

  useEffect(() => {
    if (riskData?.wards?.length && !selectedWard) {
      setSelectedWard(riskData.wards[0]);
    }
  }, [riskData]);

  useEffect(() => {
    if (!selectedWard) return;
    let active = true;
    setLoadingForecast(true);
    fetchForecast(selectedWard.ward_id, scenario)
      .then((res) => {
        if (active) setForecast(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingForecast(false);
      });
    return () => {
      active = false;
    };
  }, [selectedWard?.ward_id, scenario]);

  const styleFeature = (feature) => {
    const risk = feature.properties.risk_class || "Low";
    const c = RISK_COLORS[risk] || RISK_COLORS.Low;
    const isSelected = selectedWard?.ward_id === feature.properties.ward_id;
    return {
      fillColor: c.fill,
      fillOpacity: isSelected ? 0.55 : 0.34,
      color: isSelected ? "#22d3ee" : c.border,
      weight: isSelected ? 2.5 : 1.3,
    };
  };

  const onEachFeature = (feature, layer) => {
    const p = feature.properties;
    layer.on({
      click: () => {
        const found = riskData?.wards?.find((w) => w.ward_id === p.ward_id);
        if (found) setSelectedWard(found);
      },
    });
    layer.bindTooltip(
      `<div style="font-size:12px;">
        <strong>${p.name} (${p.ward_id})</strong><br/>
        Risk: <b>${p.risk_class}</b> (${Math.round((p.risk_score || 0) * 100)}%)<br/>
        24h Rain: ${p.rain_24h_mm} mm | Open Issues: ${p.open_complaints}
      </div>`,
      { sticky: true }
    );
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Left 8 cols: Interactive Map + 72h Forecast Chart */}
      <div className="xl:col-span-8 flex flex-col gap-5">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative rounded-2xl border border-cyan-500/20 bg-slate-900/60 backdrop-blur-xl overflow-hidden shadow-2xl"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-800/80 bg-slate-950/50">
            <div className="flex items-center gap-2.5">
              <span className="h-2.5 w-2.5 rounded-full bg-cyan-400 animate-pulse" />
              <h2 className="text-sm font-semibold tracking-wide text-slate-100 uppercase">
                Chennai Ward Flood Risk & Drain Telemetry Map
              </h2>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-300">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Low
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" /> Medium
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-red-500" /> High
              </span>
              <span className="flex items-center gap-1.5 text-red-300">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping" /> Priority Alert
              </span>
            </div>
          </div>

          <div className="h-[430px] w-full relative">
            <MapContainer
              center={[13.01, 80.22]}
              zoom={11}
              scrollWheelZoom={true}
              className="h-full w-full z-0"
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <Polyline
                positions={ADYAR_RIVER}
                pathOptions={{ color: "#38bdf8", weight: 3, opacity: 0.65, dashArray: "6 6" }}
              />
              {riskData?.geojson && (
                <GeoJSON
                  key={`${scenario}-${complaints.length}-${selectedWard?.ward_id}`}
                  data={riskData.geojson}
                  style={styleFeature}
                  onEachFeature={onEachFeature}
                />
              )}

              {/* Pulsing priority beacons */}
              {riskData?.wards
                ?.filter((w) => w.priority_alert)
                .map((w) => (
                  <Marker key={`beacon-${w.ward_id}`} position={[w.lat, w.lon]} icon={priorityBeaconIcon}>
                    <Popup>
                      <div className="text-xs space-y-1">
                        <div className="font-bold text-red-400">PRIORITY FLOOD ALERT: {w.name}</div>
                        <div>Flood Risk: {w.risk_class} ({Math.round(w.risk_score * 100)}%)</div>
                        <div>Blocked Drains: {w.blocked_drains} | Partial: {w.partial_drains}</div>
                      </div>
                    </Popup>
                  </Marker>
                ))}

              {/* Citizen Complaint Pins */}
              {complaints.map((c) => (
                <Marker key={`pin-${c.id}`} position={[c.lat, c.lon]} icon={createPinIcon(c.predicted_class)}>
                  <Popup>
                    <div className="w-48 space-y-2 text-xs">
                      <div className="font-semibold text-cyan-300">{c.location_desc}</div>
                      <img
                        src={c.image_url}
                        alt={c.location_desc}
                        className="w-full h-24 object-cover rounded-lg border border-slate-700"
                      />
                      <div className="flex justify-between">
                        <span className="text-slate-400">AI Verdict:</span>
                        <span className="font-bold text-white">{c.predicted_class}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Confidence:</span>
                        <span>{Math.round(c.confidence * 100)}%</span>
                      </div>
                      <button
                        onClick={() => setInspectComplaint(c)}
                        className="w-full py-1.5 rounded bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 font-medium transition"
                      >
                        Inspect Grad-CAM
                      </button>
                    </div>
                  </Popup>
                </Marker>
              ))}
            </MapContainer>
          </div>
        </motion.div>

        {/* 72-Hour Open-Meteo Rainfall Forecast Chart */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="rounded-2xl border border-slate-800 bg-slate-900/60 backdrop-blur-xl p-5 shadow-xl"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <div className="flex items-center gap-2">
                <CloudRain className="w-4 h-4 text-cyan-400" />
                <h3 className="text-sm font-semibold text-white">
                  72-Hour Rainfall Forecast — {selectedWard?.name || "Select Ward"}
                </h3>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Source: {forecast?.source || "Open-Meteo API"} • Elevation: {selectedWard?.elevation_m}m • Drain Density: {selectedWard?.drain_density}
              </p>
            </div>
            {selectedWard && (
              <div className="flex items-center gap-3 text-xs">
                <span className="px-2.5 py-1 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  24h: {selectedWard.rain_24h_mm} mm
                </span>
                <span className="px-2.5 py-1 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                  72h: {selectedWard.rain_72h_mm} mm
                </span>
              </div>
            )}
          </div>

          <div className="h-52 w-full">
            {loadingForecast ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Fetching Open-Meteo hourly precipitation...
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={(forecast?.hourly || []).map((pt, i) => ({
                    hour: `+${i}h`,
                    rain_mm: pt.rain_mm,
                  }))}
                >
                  <defs>
                    <linearGradient id="rainGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.55} />
                      <stop offset="95%" stopColor="#22d3ee" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="hour" stroke="#64748b" tick={{ fontSize: 11 }} interval={11} />
                  <YAxis stroke="#64748b" tick={{ fontSize: 11 }} unit="mm" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0b1324",
                      borderColor: "#334155",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="rain_mm"
                    stroke="#22d3ee"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#rainGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </motion.div>
      </div>

      {/* Right 4 cols: Priority Alerts + Latest Complaints */}
      <div className="xl:col-span-4 flex flex-col gap-5">
        {/* Priority Fusion Alerts */}
        <motion.div
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          className="rounded-2xl border border-red-500/25 bg-slate-900/65 backdrop-blur-xl p-5 shadow-xl"
        >
          <div className="flex items-center justify-between mb-3.5">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-red-400" />
              <h3 className="text-sm font-semibold text-white uppercase tracking-wide">
                Priority Fusion Alerts
              </h3>
            </div>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-red-500/20 text-red-300 border border-red-500/30">
              {alerts.length} Active
            </span>
          </div>

          <div className="space-y-3 max-h-[250px] overflow-y-auto pr-1">
            {alerts.length === 0 ? (
              <div className="text-xs text-slate-400 py-6 text-center">
                No combined High-Risk + Blocked-Drain alerts right now.
              </div>
            ) : (
              alerts.map((a) => (
                <div
                  key={a.ward_id}
                  onClick={() => {
                    const found = riskData?.wards?.find((w) => w.ward_id === a.ward_id);
                    if (found) setSelectedWard(found);
                  }}
                  className="cursor-pointer rounded-xl border border-slate-800 hover:border-red-500/40 bg-slate-950/60 p-3.5 transition"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-white">{a.ward_name}</span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        a.level === "CRITICAL"
                          ? "bg-red-500/25 text-red-300 border border-red-500/40"
                          : a.level === "HIGH"
                          ? "bg-amber-500/25 text-amber-300 border border-amber-500/40"
                          : "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30"
                      }`}
                    >
                      {a.level}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{a.recommended_action}</p>
                  <div className="flex items-center gap-3 mt-2 text-[11px] text-slate-300">
                    <span>Risk: {a.risk_class}</span>
                    <span>•</span>
                    <span>24h Rain: {a.rain_24h_mm}mm</span>
                    <span>•</span>
                    <span className="text-red-300">{a.active_blocked_count} Blocked</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </motion.div>

        {/* Latest Citizen Complaints */}
        <motion.div
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.08 }}
          className="rounded-2xl border border-slate-800 bg-slate-900/65 backdrop-blur-xl p-5 shadow-xl flex-1 flex flex-col"
        >
          <div className="flex items-center justify-between mb-3.5">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-semibold text-white uppercase tracking-wide">
                Latest Drain Reports
              </h3>
            </div>
            <button
              onClick={onNavigateReport}
              className="text-xs px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/30 transition"
            >
              + Upload Photo
            </button>
          </div>

          <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
            {complaints.slice(0, 6).map((c) => {
              const isBlocked = c.predicted_class.toLowerCase().includes("overflow") || c.predicted_class.toLowerCase().startsWith("blocked");
              const isPartial = c.predicted_class.toLowerCase().includes("partial");
              return (
                <div
                  key={c.id}
                  onClick={() => setInspectComplaint(c)}
                  className="cursor-pointer flex items-center gap-3 rounded-xl border border-slate-800/90 hover:border-cyan-500/40 bg-slate-950/50 p-2.5 transition group"
                >
                  <img
                    src={c.image_url}
                    alt={c.location_desc}
                    className="w-14 h-14 rounded-lg object-cover border border-slate-700 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-white truncate">{c.location_desc}</div>
                    <div className="flex items-center gap-2 mt-1">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          isBlocked
                            ? "bg-red-500/20 text-red-300"
                            : isPartial
                            ? "bg-amber-500/20 text-amber-300"
                            : "bg-emerald-500/20 text-emerald-300"
                        }`}
                      >
                        {c.predicted_class}
                      </span>
                      <span className="text-[11px] text-slate-400">{Math.round(c.confidence * 100)}%</span>
                    </div>
                  </div>
                  <Eye className="w-4 h-4 text-slate-500 group-hover:text-cyan-400 transition shrink-0" />
                </div>
              );
            })}
          </div>
        </motion.div>
      </div>

      {/* Grad-CAM Inspection Modal */}
      <AnimatePresence>
        {inspectComplaint && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
            onClick={() => setInspectComplaint(null)}
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="max-w-xl w-full rounded-2xl border border-cyan-500/30 bg-[#0b1324] p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-base font-bold text-white">{inspectComplaint.location_desc}</h4>
                  <p className="text-xs text-slate-400">
                    Ward: {inspectComplaint.ward_name} • Status: {inspectComplaint.status}
                  </p>
                </div>
                <button
                  onClick={() => setInspectComplaint(null)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-[11px] text-slate-400 mb-1.5">Original Drain Photo</div>
                  <img
                    src={inspectComplaint.image_url}
                    alt="Original"
                    className="w-full h-48 object-cover rounded-xl border border-slate-700"
                  />
                </div>
                <div>
                  <div className="text-[11px] text-cyan-300 mb-1.5">MobileNetV2 Grad-CAM Focus</div>
                  <img
                    src={inspectComplaint.gradcam_base64}
                    alt="Grad-CAM"
                    className="w-full h-48 object-cover rounded-xl border border-cyan-500/40"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-400">Predicted Class:</span>
                  <span className="font-bold text-cyan-300">
                    {inspectComplaint.predicted_class} ({Math.round(inspectComplaint.confidence * 100)}%)
                  </span>
                </div>
                {inspectComplaint.notes && (
                  <div className="text-slate-300 pt-1">Notes: {inspectComplaint.notes}</div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
