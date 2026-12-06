import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Waves,
  Map,
  Camera,
  ClipboardList,
  BarChart3,
  CloudRain,
  AlertTriangle,
  ShieldAlert,
  Droplets,
  RefreshCw,
} from "lucide-react";
import { fetchAlerts, fetchComplaints, fetchMetrics, fetchRiskMap } from "./api";
import RiskMapView from "./components/RiskMapView";
import CitizenPortalView from "./components/CitizenPortalView";
import AdminDispatchView from "./components/AdminDispatchView";
import MetricsVivaView from "./components/MetricsVivaView";

const TABS = [
  { id: "map", label: "Early-Warning Map", icon: Map },
  { id: "citizen", label: "Report a Drain (AI)", icon: Camera },
  { id: "admin", label: "Admin Dispatch", icon: ClipboardList },
  { id: "metrics", label: "ML Metrics & Viva", icon: BarChart3 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState("map");
  const [scenario, setScenario] = useState("live");
  const [riskData, setRiskData] = useState(null);
  const [complaints, setComplaints] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadAll = async (selectedScenario = scenario) => {
    setLoading(true);
    try {
      const [r, c, a, m] = await Promise.all([
        fetchRiskMap(selectedScenario),
        fetchComplaints(),
        fetchAlerts(selectedScenario),
        fetchMetrics(),
      ]);
      setRiskData(r);
      setComplaints(c);
      setAlerts(a);
      setMetrics(m);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll(scenario);
  }, [scenario]);

  const summary = riskData?.summary || {
    rain_next_24h_mm: 0,
    high_risk_wards: 0,
    open_complaints: 0,
    blocked_drains: 0,
  };

  const kpiCards = [
    {
      label: "Rain Next 24h (Max)",
      value: `${summary.rain_next_24h_mm} mm`,
      accent: "text-cyan-400 border-cyan-500/25",
      icon: CloudRain,
    },
    {
      label: "High-Risk Wards",
      value: summary.high_risk_wards,
      accent: "text-red-400 border-red-500/25",
      icon: AlertTriangle,
    },
    {
      label: "Open Complaints",
      value: summary.open_complaints,
      accent: "text-amber-400 border-amber-500/25",
      icon: Droplets,
    },
    {
      label: "Blocked Drains",
      value: summary.blocked_drains,
      accent: "text-rose-400 border-rose-500/25",
      icon: ShieldAlert,
    },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Command Header */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#050a14]/85 backdrop-blur-xl">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-400 to-teal-500 flex items-center justify-center shadow-lg shadow-cyan-500/25">
              <Waves className="w-5 h-5 text-slate-950" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-white">
                Smart Drainage & Flood Early Warning System
              </h1>
              <p className="text-[11px] text-slate-400">
                Chennai Ward Command • Random Forest / XGBoost + MobileNetV2 Grad-CAM + Open-Meteo
              </p>
            </div>
          </div>

          {/* Weather Scenario Switcher for Live & Viva Demo */}
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-900 border border-slate-800 p-1 text-xs">
              {[
                { id: "live", label: "Live Open-Meteo" },
                { id: "moderate", label: "Moderate Storm" },
                { id: "monsoon", label: "Severe Monsoon" },
              ].map((sc) => (
                <button
                  key={sc.id}
                  onClick={() => setScenario(sc.id)}
                  className={`px-3 py-1.5 rounded-lg font-medium transition ${
                    scenario === sc.id
                      ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {sc.label}
                </button>
              ))}
            </div>
            <button
              onClick={() => loadAll(scenario)}
              title="Refresh Telemetry"
              className="p-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-cyan-500/40 text-slate-300 transition"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-cyan-400" : ""}`} />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 flex gap-2 overflow-x-auto pb-2.5">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition whitespace-nowrap ${
                  active ? "text-cyan-300" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {active && (
                  <motion.div
                    layoutId="activeTabPill"
                    className="absolute inset-0 rounded-xl bg-cyan-500/15 border border-cyan-500/35"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  />
                )}
                <Icon className="w-4 h-4 relative z-10" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6 flex-1">
        {/* KPI Summary Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {kpiCards.map((kpi, idx) => {
            const Icon = kpi.icon;
            return (
              <motion.div
                key={kpi.label}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05 }}
                className={`rounded-2xl border bg-slate-900/60 backdrop-blur-xl p-4 flex items-center justify-between shadow-lg ${kpi.accent}`}
              >
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">{kpi.label}</div>
                  <div className="text-2xl font-extrabold mt-1">{kpi.value}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
                  <Icon className="w-5 h-5" />
                </div>
              </motion.div>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          {activeTab === "map" && (
            <motion.div key="map" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <RiskMapView
                riskData={riskData}
                complaints={complaints}
                alerts={alerts}
                scenario={scenario}
                onNavigateReport={() => setActiveTab("citizen")}
              />
            </motion.div>
          )}

          {activeTab === "citizen" && (
            <motion.div key="citizen" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <CitizenPortalView
                wards={riskData?.wards || []}
                onComplaintCreated={() => loadAll(scenario)}
              />
            </motion.div>
          )}

          {activeTab === "admin" && (
            <motion.div key="admin" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <AdminDispatchView complaints={complaints} onRefresh={() => loadAll(scenario)} />
            </motion.div>
          )}

          {activeTab === "metrics" && (
            <motion.div key="metrics" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <MetricsVivaView metrics={metrics} />
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
