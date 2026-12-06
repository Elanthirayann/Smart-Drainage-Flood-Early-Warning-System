import React, { useState } from "react";
import { MapContainer, TileLayer, Marker, useMapEvents } from "react-leaflet";
import L from "leaflet";
import { motion } from "framer-motion";
import { Upload, Sparkles, MapPin, CheckCircle2, ScanLine, SlidersHorizontal } from "lucide-react";
import { predictDrainOnly, submitComplaint } from "../api";

const pinIcon = L.divIcon({
  className: "selected-gps-pin",
  html: `<div style="width:18px;height:18px;border-radius:9999px;background:#22d3ee;border:3px solid #fff;box-shadow:0 0 14px #22d3ee;"></div>`,
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

function LocationPicker({ position, onChange }) {
  useMapEvents({
    click(e) {
      onChange({ lat: Number(e.latlng.lat.toFixed(5)), lon: Number(e.latlng.lng.toFixed(5)) });
    },
  });
  return position ? <Marker position={[position.lat, position.lon]} icon={pinIcon} /> : null;
}

export default function CitizenPortalView({ wards = [], onComplaintCreated }) {
  const [wardId, setWardId] = useState(wards[0]?.ward_id || "W01");
  const [locationDesc, setLocationDesc] = useState("Velachery - 100ft Bypass Rd");
  const [notes, setNotes] = useState("");
  const [coords, setCoords] = useState({ lat: 12.9815, lon: 80.218 });
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);

  const [scanning, setScanning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const [heatmapOpacity, setHeatmapOpacity] = useState(0.85);
  const [submitBanner, setSubmitBanner] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);

  const handleWardChange = (id) => {
    setWardId(id);
    const w = wards.find((item) => item.ward_id === id);
    if (w) {
      setCoords({ lat: w.lat, lon: w.lon });
      setLocationDesc(`${w.name} - Main Storm Drain`);
    }
  };

  const handleFileSelect = async (selectedFile) => {
    if (!selectedFile) return;
    setFile(selectedFile);
    setPreviewUrl(URL.createObjectURL(selectedFile));
    setAiResult(null);
    setSubmitBanner(null);
    setErrorMsg(null);
    setScanning(true);
    try {
      const res = await predictDrainOnly(selectedFile);
      setAiResult(res);
    } catch (err) {
      setErrorMsg(err.message || "AI inference failed");
    } finally {
      setScanning(false);
    }
  };

  const handleUseSample = async (sampleType) => {
    const urlMap = {
      clean: "/uploads/seed_w05_clean.png",
      partial: "/uploads/seed_w02_partial.png",
      blocked: "/uploads/seed_w01_blocked.png",
    };
    try {
      const resp = await fetch(urlMap[sampleType]);
      const blob = await resp.blob();
      const sampleFile = new File([blob], `sample_${sampleType}.png`, { type: "image/png" });
      await handleFileSelect(sampleFile);
    } catch {
      setErrorMsg("Could not load sample image. Upload your own drain photo.");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) {
      setErrorMsg("Please upload a drain photo first.");
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const created = await submitComplaint({
        photo: file,
        wardId,
        locationDesc,
        lat: coords.lat,
        lon: coords.lon,
        notes,
      });
      setSubmitBanner(`Complaint #${created.id} logged (${created.predicted_class}) & pinned on map!`);
      if (onComplaintCreated) onComplaintCreated(created);
    } catch (err) {
      setErrorMsg(err.message || "Failed to submit complaint");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left 6 cols: Upload + Form + GPS Pin */}
      <motion.form
        onSubmit={handleSubmit}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="lg:col-span-6 rounded-2xl border border-cyan-500/20 bg-slate-900/65 backdrop-blur-xl p-6 space-y-5 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Upload className="w-4 h-4 text-cyan-400" />
              Citizen Drain Blockage Report
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Upload a drain photo & pin GPS location — MobileNetV2 classifies & generates Grad-CAM instantly.
            </p>
          </div>
        </div>

        {/* Quick demo buttons */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-400">Quick Demo Samples:</span>
          <button
            type="button"
            onClick={() => handleUseSample("clean")}
            className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 transition"
          >
            Clean Drain
          </button>
          <button
            type="button"
            onClick={() => handleUseSample("partial")}
            className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 transition"
          >
            Partially Blocked
          </button>
          <button
            type="button"
            onClick={() => handleUseSample("blocked")}
            className="px-2.5 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/30 transition"
          >
            Blocked / Overflow
          </button>
        </div>

        {/* File Dropzone */}
        <label className="block cursor-pointer rounded-2xl border-2 border-dashed border-cyan-500/35 hover:border-cyan-400 bg-slate-950/50 p-6 text-center transition">
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFileSelect(e.target.files?.[0])}
          />
          <Upload className="w-8 h-8 text-cyan-400 mx-auto mb-2" />
          <div className="text-sm font-medium text-slate-200">
            {file ? file.name : "Click to upload drain photo (JPG / PNG)"}
          </div>
          <div className="text-xs text-slate-400 mt-1">Auto-resized to 224×224 for MobileNetV2 CNN</div>
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Ward</label>
            <select
              value={wardId}
              onChange={(e) => handleWardChange(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            >
              {wards.map((w) => (
                <option key={w.ward_id} value={w.ward_id}>
                  {w.name} ({w.ward_id})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Street / Landmark</label>
            <input
              type="text"
              required
              value={locationDesc}
              onChange={(e) => setLocationDesc(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>
        </div>

        {/* Interactive GPS Pin Map */}
        <div>
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
            <span className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-cyan-400" />
              Click map to pin exact drain GPS
            </span>
            <span className="font-mono text-cyan-300">
              {coords.lat}, {coords.lon}
            </span>
          </div>
          <div className="h-44 rounded-xl overflow-hidden border border-slate-800">
            <MapContainer center={[coords.lat, coords.lon]} zoom={13} className="h-full w-full">
              <TileLayer url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" />
              <LocationPicker position={coords} onChange={setCoords} />
            </MapContainer>
          </div>
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1">Citizen Notes (optional)</label>
          <input
            type="text"
            placeholder="e.g., Plastic waste blocking storm grate near bus stop"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
          />
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-red-500/15 border border-red-500/30 px-4 py-2.5 text-xs text-red-300">
            {errorMsg}
          </div>
        )}
        {submitBanner && (
          <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-4 py-2.5 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {submitBanner}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || !file}
          className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 hover:from-cyan-400 hover:to-teal-400 disabled:opacity-40 text-slate-950 font-bold text-sm shadow-lg shadow-cyan-500/20 transition"
        >
          {submitting ? "Submitting Report to Portal..." : "Submit Report & Pin on Live Map"}
        </button>
      </motion.form>

      {/* Right 6 cols: Live AI Inspector + Grad-CAM Interactive Slider */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.08 }}
        className="lg:col-span-6 rounded-2xl border border-slate-800 bg-slate-900/65 backdrop-blur-xl p-6 flex flex-col gap-5 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-400" />
            Module 2: MobileNetV2 + Grad-CAM Inspector
          </h3>
          {aiResult?.inference_ms && (
            <span className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
              {aiResult.inference_ms} ms (CPU)
            </span>
          )}
        </div>

        {/* Visual Image + Grad-CAM Overlay Stage */}
        <div className="relative h-72 rounded-2xl border border-slate-800 bg-slate-950 overflow-hidden flex items-center justify-center">
          {!previewUrl ? (
            <div className="text-center text-slate-500 text-xs space-y-2 px-6">
              <ScanLine className="w-10 h-10 mx-auto text-slate-600" />
              <div>Upload or pick a sample drain photo to trigger real-time CNN classification & Grad-CAM.</div>
            </div>
          ) : (
            <>
              <img src={previewUrl} alt="Uploaded drain" className="w-full h-full object-contain" />
              {aiResult?.gradcam_base64 && (
                <img
                  src={aiResult.gradcam_base64}
                  alt="Grad-CAM Overlay"
                  style={{ opacity: heatmapOpacity }}
                  className="absolute inset-0 w-full h-full object-contain transition-opacity duration-150"
                />
              )}
              {scanning && <div className="scan-laser" />}
            </>
          )}
        </div>

        {/* Grad-CAM Opacity Slider */}
        {aiResult?.gradcam_base64 && (
          <div className="flex items-center gap-3 text-xs text-slate-300 bg-slate-950/60 px-4 py-2.5 rounded-xl border border-slate-800">
            <SlidersHorizontal className="w-4 h-4 text-cyan-400 shrink-0" />
            <span className="shrink-0">Grad-CAM Overlay</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={heatmapOpacity}
              onChange={(e) => setHeatmapOpacity(Number(e.target.value))}
              className="w-full accent-cyan-400"
            />
            <span className="font-mono w-10 text-right">{Math.round(heatmapOpacity * 100)}%</span>
          </div>
        )}

        {/* Prediction Verdict & Class Probabilities */}
        {scanning ? (
          <div className="text-center py-6 text-xs text-cyan-300 animate-pulse">
            Running MobileNetV2 forward pass & computing Grad-CAM gradients...
          </div>
        ) : aiResult ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl bg-slate-950/80 border border-slate-800 p-4">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400">AI Classification</div>
                <div className="text-xl font-extrabold text-white mt-0.5">{aiResult.predicted_class}</div>
              </div>
              <div className="text-right">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Confidence</div>
                <div className="text-xl font-extrabold text-cyan-400 mt-0.5">
                  {(aiResult.confidence * 100).toFixed(1)}%
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              {Object.entries(aiResult.probabilities || {}).map(([cls, prob]) => (
                <div key={cls} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">{cls}</span>
                    <span className="font-mono text-slate-400">{(prob * 100).toFixed(1)}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.round(prob * 100)}%` }}
                      transition={{ duration: 0.5 }}
                      className={`h-full rounded-full ${
                        cls.toLowerCase().includes("overflow") || cls.toLowerCase().startsWith("blocked")
                          ? "bg-red-500"
                          : cls.toLowerCase().includes("partial")
                          ? "bg-amber-500"
                          : "bg-emerald-500"
                      }`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </motion.div>
    </div>
  );
}
