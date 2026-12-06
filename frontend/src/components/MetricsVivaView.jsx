import React from "react";
import { motion } from "framer-motion";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from "recharts";
import { Cpu, Layers, Award } from "lucide-react";

function ConfusionMatrix({ title, classes = [], matrix = [] }) {
  if (!matrix.length) return null;
  const maxVal = Math.max(...matrix.flat(), 1);
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
      <div className="text-xs font-semibold text-slate-200 mb-3">{title}</div>
      <div className="overflow-x-auto">
        <table className="w-full text-center text-[11px]">
          <thead>
            <tr>
              <th className="p-1.5 text-slate-500 text-left">Actual \ Pred</th>
              {classes.map((c) => (
                <th key={c} className="p-1.5 text-slate-300 font-medium">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.map((row, rIdx) => (
              <tr key={rIdx}>
                <td className="p-1.5 text-slate-300 font-medium text-left">{classes[rIdx]}</td>
                {row.map((val, cIdx) => {
                  const intensity = Math.max(0.12, val / maxVal);
                  const isDiag = rIdx === cIdx;
                  return (
                    <td key={cIdx} className="p-1">
                      <div
                        style={{
                          backgroundColor: isDiag
                            ? `rgba(34, 211, 238, ${intensity * 0.75})`
                            : `rgba(239, 68, 68, ${intensity * 0.55})`,
                        }}
                        className="rounded-lg py-2 font-mono font-bold text-white border border-slate-800/60"
                      >
                        {val}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function MetricsVivaView({ metrics }) {
  const risk = metrics?.risk_model;
  const drain = metrics?.drain_model;

  const modelCompareData = risk?.models
    ? Object.entries(risk.models).map(([name, m]) => ({
        name,
        Accuracy: Number((m.accuracy * 100).toFixed(1)),
        F1_Score: Number((m.f1_macro * 100).toFixed(1)),
      }))
    : [];

  const featureData = (risk?.feature_importance || []).map((f) => ({
    feature: f.feature,
    importance: Number((f.importance * 100).toFixed(1)),
  }));

  const bestRiskName = risk?.best_model || "XGBoost";

  return (
    <div className="space-y-6">
      {/* Module 1: Flood Risk Predictor Evaluation */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-2xl border border-cyan-500/20 bg-slate-900/65 backdrop-blur-xl p-6 shadow-2xl space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-cyan-400" />
              Module 1: Flood Risk Predictor — Random Forest vs. XGBoost
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Trained on {risk?.dataset_rows || 0} rows (80/20 stratified split) • Active Deployed Model:{" "}
              <span className="text-cyan-300 font-semibold">{bestRiskName}</span>
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            <Award className="w-3.5 h-3.5" /> Best: {bestRiskName}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* RF vs XGBoost Bar Chart */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="text-xs font-semibold text-slate-200 mb-3">Accuracy & Macro F1 (%)</div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={modelCompareData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="name" stroke="#94a3b8" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} stroke="#94a3b8" tick={{ fontSize: 11 }} unit="%" />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#0b1324", borderColor: "#334155", fontSize: "12px" }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar dataKey="Accuracy" fill="#22d3ee" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="F1_Score" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Feature Importance */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="text-xs font-semibold text-slate-200 mb-3">Feature Importance (%)</div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={featureData} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis type="number" stroke="#94a3b8" tick={{ fontSize: 11 }} unit="%" />
                  <YAxis type="category" dataKey="feature" stroke="#cbd5e1" tick={{ fontSize: 10 }} width={95} />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#0b1324", borderColor: "#334155", fontSize: "12px" }}
                  />
                  <Bar dataKey="importance" fill="#38bdf8" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Confusion Matrix */}
          <ConfusionMatrix
            title={`${bestRiskName} Confusion Matrix (Test Split)`}
            classes={risk?.classes || []}
            matrix={risk?.models?.[bestRiskName]?.confusion_matrix || []}
          />
        </div>
      </motion.div>

      {/* Module 2: MobileNetV2 Drain Blockage Evaluation */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.08 }}
        className="rounded-2xl border border-slate-800 bg-slate-900/65 backdrop-blur-xl p-6 shadow-2xl space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Cpu className="w-4 h-4 text-cyan-400" />
              Module 2: Drain Blockage Detector — {drain?.architecture || "MobileNetV2"}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Dataset: {drain?.total_images || 0} images ({drain?.train_images || 0} train / {drain?.val_images || 0} val) •{" "}
              {drain?.epochs || 0} epochs on CPU
            </p>
          </div>
          <span className="text-xs font-bold px-3 py-1 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
            Validation Accuracy: {((drain?.accuracy || 0) * 100).toFixed(1)}%
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {Object.entries(drain?.per_class || {}).map(([cls, stats]) => (
              <div key={cls} className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-2">
                <div className="text-xs font-bold text-white">{cls}</div>
                <div className="text-xs flex justify-between text-slate-400">
                  <span>Precision</span>
                  <span className="font-mono text-cyan-300">{(stats.precision * 100).toFixed(1)}%</span>
                </div>
                <div className="text-xs flex justify-between text-slate-400">
                  <span>Recall</span>
                  <span className="font-mono text-emerald-300">{(stats.recall * 100).toFixed(1)}%</span>
                </div>
                <div className="text-xs flex justify-between text-slate-400">
                  <span>F1-Score</span>
                  <span className="font-mono text-indigo-300">{(stats.f1 * 100).toFixed(1)}%</span>
                </div>
              </div>
            ))}
          </div>

          <ConfusionMatrix
            title="MobileNetV2 Validation Confusion Matrix"
            classes={drain?.classes || []}
            matrix={drain?.confusion_matrix || []}
          />
        </div>
      </motion.div>
    </div>
  );
}
