"use client";

import { useState } from "react";
import {
  APP_REGISTRY,
  CATEGORY_LABELS,
  getAppComponent,
  type AppMeta,
} from "@/lib/registry";

export default function Home() {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const activeApp = APP_REGISTRY.find((a) => a.id === activeId);
  const ActiveComponent = activeId ? getAppComponent(activeId) : null;

  const categories = Array.from(new Set(APP_REGISTRY.map((a) => a.category)));

  const filtered = APP_REGISTRY.filter(
    (a) =>
      a.title.toLowerCase().includes(search.toLowerCase()) ||
      a.description.toLowerCase().includes(search.toLowerCase())
  );

  const groupedFiltered = categories
    .map((cat) => ({
      cat,
      apps: filtered.filter((a) => a.category === cat),
    }))
    .filter((g) => g.apps.length > 0);

  return (
    <div className="min-h-screen bg-white font-sans">
      <style>{`
        @keyframes fade-in-up {
          from { opacity: 0; transform: translateY(10px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes spin-slow  { to { transform: rotate(360deg); } }
        @keyframes bounce-y   { 0%,100%{ transform: translateY(0); } 50%{ transform: translateY(-4px); } }
        @keyframes pulse-scale { 0%,100%{ transform: scale(1); } 50%{ transform: scale(1.15); } }
        @keyframes swing      { 0%,100%{ transform: rotate(-10deg); } 50%{ transform: rotate(10deg); } }
        @keyframes radar      { 0%{ transform: scale(0.8); opacity: 0.8; } 100%{ transform: scale(1.6); opacity: 0; } }
        @keyframes blink-dot  { 0%,100%{ opacity: 1; } 50%{ opacity: 0.2; } }
        @keyframes float      { 0%,100%{ transform: translateY(0) rotate(0deg); } 33%{ transform: translateY(-3px) rotate(-5deg); } 66%{ transform: translateY(-1px) rotate(3deg); } }
        @keyframes wave       { 0%,100%{ transform: scaleY(1); } 50%{ transform: scaleY(1.4); } }
        @keyframes shake      { 0%,100%{ transform: rotate(0deg); } 25%{ transform: rotate(-8deg); } 75%{ transform: rotate(8deg); } }
        @keyframes zap        { 0%,100%{ opacity: 1; transform: scale(1); } 50%{ opacity: 0.5; transform: scale(0.85); } }
        @keyframes scan-line  { 0%{ transform: translateY(-8px); opacity: 0; } 50%{ opacity: 1; } 100%{ transform: translateY(8px); opacity: 0; } }

        .app-icon { display: inline-block; }
        .card-icon-wrap { position: relative; }

        /* Per-app icon animations on card hover */
        .app-card:hover .icon-weather    { animation: float 2s ease-in-out infinite; }
        .app-card:hover .icon-clock      { animation: spin-slow 4s linear infinite; }
        .app-card:hover .icon-translator { animation: swing 0.8s ease-in-out infinite; }
        .app-card:hover .icon-calculator { animation: pulse-scale 0.8s ease-in-out infinite; }
        .app-card:hover .icon-downloader { animation: bounce-y 0.7s ease-in-out infinite; }
        .app-card:hover .icon-qrcode     { animation: pulse-scale 1s ease-in-out infinite; }
        .app-card:hover .icon-ping       { animation: radar-anim 1s ease-out infinite; }
        .app-card:hover .icon-portscan   { animation: scan-line 1s ease-in-out infinite; }
        .app-card:hover .icon-dns        { animation: spin-slow 2s linear infinite; }
        .app-card:hover .icon-vlsm       { animation: zap 0.8s ease-in-out infinite; }
        .app-card:hover .icon-subnet-info{ animation: pulse-scale 1s ease-in-out infinite; }

        @keyframes radar-anim {
          0%  { transform: scale(1);   opacity: 1; }
          100%{ transform: scale(1.5); opacity: 0; }
        }
      `}</style>

      {/* Header */}
      <header className="border-b border-zinc-100 px-6 py-4 flex items-center gap-4 sticky top-0 bg-white/90 backdrop-blur-sm z-10">
        {activeApp ? (
          <>
            <button onClick={() => setActiveId(null)}
              className="text-zinc-400 hover:text-zinc-700 transition-colors text-xl leading-none">
              ←
            </button>
            <AnimatedIcon id={activeApp.id} icon={activeApp.icon} size="sm" playing />
            <div>
              <h1 className="text-sm font-semibold text-zinc-800 leading-none">{activeApp.title}</h1>
              <p className="text-xs text-zinc-400 mt-0.5">{activeApp.description}</p>
            </div>
            <span className="ml-auto text-xs bg-zinc-100 text-zinc-500 px-2 py-0.5 rounded-full">
              {CATEGORY_LABELS[activeApp.category]}
            </span>
          </>
        ) : (
          <>
            <div className="w-8 h-8 shrink-0">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32">
                <polygon points="16,2 30,9 16,16 2,9" fill="#1a1a2e"/>
                <polygon points="2,9 16,16 16,30 2,23" fill="#16213e"/>
                <polygon points="30,9 16,16 16,30 30,23" fill="#0f3460"/>
                <polyline points="16,2 30,9 16,16 2,9 16,2" fill="none" stroke="#e94560" strokeWidth="0.8"/>
                <line x1="16" y1="16" x2="16" y2="30" stroke="#e94560" strokeWidth="0.8"/>
                <line x1="2" y1="9" x2="2" y2="23" stroke="#e94560" strokeWidth="0.5" opacity="0.6"/>
                <line x1="30" y1="9" x2="30" y2="23" stroke="#e94560" strokeWidth="0.5" opacity="0.6"/>
                <line x1="2" y1="23" x2="16" y2="30" stroke="#e94560" strokeWidth="0.5" opacity="0.6"/>
                <line x1="30" y1="23" x2="16" y2="30" stroke="#e94560" strokeWidth="0.5" opacity="0.6"/>
              </svg>
            </div>
            <h1 className="text-sm font-semibold text-zinc-800">AlfBox</h1>
            <span className="text-xs text-zinc-300 hidden sm:block">|</span>
            <span className="text-xs text-zinc-400 hidden sm:block">{APP_REGISTRY.length} apps</span>
            <div className="ml-auto">
              <input value={search} onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari app..."
                className="border border-zinc-200 rounded-lg px-3 py-1.5 text-xs bg-zinc-50 focus:outline-none focus:ring-1 focus:ring-zinc-300 w-36 sm:w-48" />
            </div>
          </>
        )}
      </header>

      {/* Content */}
      <main className="max-w-2xl mx-auto">
        {ActiveComponent ? (
          <div style={{ animation: "fade-in-up 0.3s ease forwards" }}>
            <ActiveComponent />
          </div>
        ) : (
          <div className="p-6 space-y-8">
            {groupedFiltered.length === 0 ? (
              <p className="text-center text-zinc-400 text-sm py-16">
                Tidak ada app untuk &ldquo;{search}&rdquo;
              </p>
            ) : (
              groupedFiltered.map(({ cat, apps }) => (
                <section key={cat}>
                  <p className="text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-3">
                    {CATEGORY_LABELS[cat]}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {apps.map((app, i) => (
                      <AppCard key={app.id} app={app} delay={i * 50} onClick={() => setActiveId(app.id)} />
                    ))}
                  </div>
                </section>
              ))
            )}
            {!search && (
              <div className="rounded-2xl border border-dashed border-zinc-200 p-5 flex items-center gap-4 opacity-40">
                <span className="text-2xl text-zinc-300">+</span>
                <div>
                  <p className="text-xs font-medium text-zinc-400">Tambah App Baru</p>
                  <p className="text-xs text-zinc-300 mt-0.5">
                    Buat di <code className="font-mono">app/apps/</code> lalu daftar di{" "}
                    <code className="font-mono">lib/registry.ts</code>
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

// SVG animated icons per app
function AnimatedIcon({ id, icon, size = "md", playing = false }: {
  id: string; icon: string; size?: "sm" | "md"; playing?: boolean;
}) {
  const s = size === "sm" ? 22 : 36;
  const animations: Record<string, string> = {
    weather:     "float 2s ease-in-out infinite",
    clock:       "spin-slow 4s linear infinite",
    translator:  "swing 1s ease-in-out infinite",
    calculator:  "pulse-scale 1s ease-in-out infinite",
    downloader:  "bounce-y 0.8s ease-in-out infinite",
    qrcode:      "pulse-scale 1.2s ease-in-out infinite",
    ping:        "radar-anim 1s ease-out infinite",
    portscan:    "scan-line 1s ease-in-out infinite",
    dns:         "spin-slow 2s linear infinite",
    vlsm:        "zap 0.9s ease-in-out infinite",
    "subnet-info": "pulse-scale 1.1s ease-in-out infinite",
  };

  return (
    <span
      className="app-icon"
      style={{
        fontSize: s,
        display: "inline-block",
        animation: playing ? (animations[id] ?? "pulse-scale 1s ease-in-out infinite") : undefined,
      }}>
      {icon}
    </span>
  );
}

function AppCard({ app, delay, onClick }: { app: AppMeta; delay: number; onClick: () => void }) {
  const iconClass = `icon-${app.id}`;

  return (
    <button
      onClick={onClick}
      style={{ animation: `fade-in-up 0.4s ease forwards ${delay}ms`, opacity: 0 }}
      className="app-card text-left p-5 rounded-2xl border border-zinc-100 hover:border-zinc-300 hover:shadow-md transition-all duration-200 active:scale-[0.98] bg-white group"
    >
      {/* Icon container with animated glow on hover */}
      <div className="card-icon-wrap mb-3 relative w-10 h-10 flex items-center justify-center">
        {/* Glow ring behind icon */}
        <div className="absolute inset-0 rounded-xl bg-zinc-100 group-hover:bg-zinc-200 transition-colors duration-300" />
        <span
          className={`app-icon relative z-10 text-xl ${iconClass} text-zinc-500 group-hover:text-zinc-800 transition-colors duration-200`}
          style={{ display: "inline-block" }}>
          {app.icon}
        </span>
      </div>
      <p className="text-sm font-semibold text-zinc-800">{app.title}</p>
      <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">{app.description}</p>
    </button>
  );
}
