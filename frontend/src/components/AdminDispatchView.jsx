import React, { useState } from "react";
import { motion } from "framer-motion";
import { Filter, CheckCircle2, Truck, Clock, Eye, X } from "lucide-react";
import { updateComplaintStatus } from "../api";

export default function AdminDispatchView({ complaints = [], onRefresh }) {
  const [statusFilter, setStatusFilter] = useState("all");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [updatingId, setUpdatingId] = useState(null);
  const [modalItem, setModalItem] = useState(null);

  const filtered = complaints.filter((c) => {
    const okStatus = statusFilter === "all" || c.status.toLowerCase() === statusFilter.toLowerCase();
    const okSev =
      severityFilter === "all" || c.predicted_class.toLowerCase().includes(severityFilter.toLowerCase());
    return okStatus && okSev;
  });

  const handleStatusChange = async (id, newStatus) => {
    setUpdatingId(id);
    try {
      await updateComplaintStatus(id, newStatus);
      if (onRefresh) await onRefresh();
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-slate-800 bg-slate-900/65 backdrop-blur-xl p-6 shadow-2xl space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-white">Municipal Admin Dispatch & Complaint Queue</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Filter citizen drain reports by AI severity & dispatch desilting teams.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5 text-slate-400">
            <Filter className="w-3.5 h-3.5 text-cyan-400" />
            <span>Status:</span>
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-white"
          >
            <option value="all">All Statuses</option>
            <option value="Open">Open</option>
            <option value="Dispatched">Dispatched</option>
            <option value="Resolved">Resolved</option>
          </select>

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-white"
          >
            <option value="all">All Severities</option>
            <option value="blocked">Blocked / Overflowing</option>
            <option value="partial">Partially Blocked</option>
            <option value="clean">Clean</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400 uppercase tracking-wider">
              <th className="py-3 px-3">Photo</th>
              <th className="py-3 px-3">Ward & Location</th>
              <th className="py-3 px-3">AI Verdict</th>
              <th className="py-3 px-3">Confidence</th>
              <th className="py-3 px-3">Status</th>
              <th className="py-3 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {filtered.map((c) => {
              const low = c.predicted_class.toLowerCase();
              const isBlocked = low.includes("overflow") || low.startsWith("blocked");
              const isPartial = low.includes("partial");
              return (
                <tr key={c.id} className="hover:bg-slate-800/30 transition">
                  <td className="py-3 px-3">
                    <img
                      src={c.image_url}
                      alt={c.location_desc}
                      className="w-12 h-12 rounded-lg object-cover border border-slate-700"
                    />
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-semibold text-white">{c.location_desc}</div>
                    <div className="text-slate-400">
                      {c.ward_name} ({c.ward_id}) • {c.lat}, {c.lon}
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`px-2.5 py-1 rounded-full font-semibold ${
                        isBlocked
                          ? "bg-red-500/20 text-red-300 border border-red-500/30"
                          : isPartial
                          ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                          : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                      }`}
                    >
                      {c.predicted_class}
                    </span>
                  </td>
                  <td className="py-3 px-3 font-mono text-cyan-300">{Math.round(c.confidence * 100)}%</td>
                  <td className="py-3 px-3">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-medium ${
                        c.status === "Resolved"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : c.status === "Dispatched"
                          ? "bg-cyan-500/15 text-cyan-300"
                          : "bg-amber-500/15 text-amber-300"
                      }`}
                    >
                      {c.status === "Resolved" ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : c.status === "Dispatched" ? (
                        <Truck className="w-3 h-3" />
                      ) : (
                        <Clock className="w-3 h-3" />
                      )}
                      {c.status}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right space-x-2">
                    <button
                      onClick={() => setModalItem(c)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 inline-flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5 text-cyan-400" /> Grad-CAM
                    </button>
                    {c.status !== "Dispatched" && c.status !== "Resolved" && (
                      <button
                        disabled={updatingId === c.id}
                        onClick={() => handleStatusChange(c.id, "Dispatched")}
                        className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/30"
                      >
                        Dispatch Crew
                      </button>
                    )}
                    {c.status !== "Resolved" && (
                      <button
                        disabled={updatingId === c.id}
                        onClick={() => handleStatusChange(c.id, "Resolved")}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30"
                      >
                        Mark Resolved
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {modalItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setModalItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-lg w-full rounded-2xl border border-cyan-500/30 bg-[#0b1324] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-white">{modalItem.location_desc}</h4>
              <button onClick={() => setModalItem(null)} className="p-1 rounded bg-slate-800 text-slate-300">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <img src={modalItem.image_url} alt="Original" className="w-full h-44 object-cover rounded-xl" />
              <img src={modalItem.gradcam_base64} alt="Grad-CAM" className="w-full h-44 object-cover rounded-xl" />
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}
