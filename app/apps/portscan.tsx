"use client";
import { useState } from "react";

interface PortResult {
  port: number;
  service: string;
  open: boolean;
}

interface ScanResult {
  host: string;
  scanned: number;
  open: number;
  closed: number;
  results: PortResult[];
  all: PortResult[];
}

const PRESETS = ["localhost", "192.168.1.1", "scanme.nmap.org"];

export default function PortScannerApp() {
  const [host, setHost]       = useState("");
  const [mode, setMode]       = useState<"common" | "custom">("common");
  const [ports, setPorts]     = useState("80,443,22,21,3306");
  const [result, setResult]   = useState<ScanResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [error, setError]     = useState("");

  const scan = async (h = host) => {
    if (!h.trim()) return;
    setLoading(true); setError(""); setResult(null); setShowAll(false);
    try {
      const res = await fetch("/api/portscan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ host: h.trim(), mode, ports }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setResult(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setLoading(false);
    }
  };

  const displayed = showAll ? result?.all : result?.results;

  return (
    <div className="p-4 max-w-lg mx-auto space-y-4">
      {/* Input */}
      <div className="space-y-2">
        <div className="flex gap-2">
          <input value={host} onChange={e => setHost(e.target.value)}
            onKeyDown={e => e.key === "Enter" && scan()}
            placeholder="IP atau hostname target"
            className="flex-1 border border-zinc-200 rounded-xl px-4 py-2.5 text-sm font-mono bg-zinc-50 focus:outline-none focus:ring-1 focus:ring-zinc-400" />
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {PRESETS.map(p => (
            <button key={p} onClick={() => setHost(p)}
              className="text-xs px-2.5 py-1 rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:border-zinc-400 transition-all font-mono">
              {p}
            </button>
          ))}
        </div>
      </div>

      {/* Mode */}
      <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-3 space-y-2">
        <div className="flex gap-2">
          {(["common", "custom"] as const).map(m => (
            <button key={m} onClick={() => setMode(m)}
              className={`flex-1 py-2 rounded-lg text-xs font-medium transition-all ${
                mode === m ? "bg-zinc-800 text-white" : "bg-white text-zinc-500 border border-zinc-200"
              }`}>
              {m === "common" ? "🔍 Port Umum (25 port)" : "⚙️ Custom Port"}
            </button>
          ))}
        </div>
        {mode === "custom" && (
          <input value={ports} onChange={e => setPorts(e.target.value)}
            placeholder="80,443,8080 atau 1-1024"
            className="w-full border border-zinc-200 rounded-lg px-3 py-2 text-xs font-mono bg-white focus:outline-none focus:ring-1 focus:ring-zinc-400" />
        )}
      </div>

      <button onClick={() => scan()} disabled={loading || !host.trim()}
        className="w-full bg-zinc-800 text-white rounded-xl py-3 text-sm font-medium hover:bg-zinc-700 transition-colors disabled:opacity-40 flex items-center justify-center gap-2">
        {loading
          ? <><span className="animate-spin inline-block">⟳</span> Scanning...</>
          : "▶ Scan Ports"}
      </button>

      {error && (
        <p className="text-red-500 text-sm bg-red-50 border border-red-100 rounded-xl px-4 py-3">{error}</p>
      )}

      {result && (
        <div className="space-y-3">
          {/* Summary */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: "Dipindai", value: result.scanned, color: "text-zinc-800" },
              { label: "Terbuka", value: result.open, color: "text-emerald-600" },
              { label: "Tertutup", value: result.closed, color: "text-zinc-400" },
            ].map(({ label, value, color }) => (
              <div key={label} className="bg-zinc-50 border border-zinc-100 rounded-xl p-3 text-center">
                <p className={`text-2xl font-bold font-mono ${color}`}>{value}</p>
                <p className="text-xs text-zinc-400 mt-0.5">{label}</p>
              </div>
            ))}
          </div>

          {/* Port list */}
          <div className="bg-zinc-50 border border-zinc-100 rounded-xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2 border-b border-zinc-100">
              <p className="text-xs font-semibold text-zinc-500 uppercase tracking-widest">
                {showAll ? "Semua Port" : "Port Terbuka"}
              </p>
              <button onClick={() => setShowAll(v => !v)}
                className="text-xs text-zinc-400 hover:text-zinc-700 transition-colors">
                {showAll ? "Hanya terbuka" : `Tampilkan semua (${result.scanned})`}
              </button>
            </div>
            {displayed && displayed.length > 0 ? (
              <div className="divide-y divide-zinc-100 max-h-72 overflow-y-auto">
                {displayed.map(({ port, service, open }) => (
                  <div key={port} className="flex items-center gap-3 px-4 py-2.5 hover:bg-white transition-colors">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${open ? "bg-emerald-400" : "bg-zinc-200"}`} />
                    <span className="font-mono text-sm font-semibold text-zinc-800 w-14">{port}</span>
                    <span className="text-xs text-zinc-500 flex-1">{service}</span>
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                      open ? "bg-emerald-100 text-emerald-700" : "bg-zinc-100 text-zinc-400"
                    }`}>
                      {open ? "OPEN" : "CLOSED"}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-center text-zinc-400 text-sm py-8">
                {result.open === 0 ? "Tidak ada port terbuka" : "Semua port tertutup"}
              </p>
            )}
          </div>

          <p className="text-xs text-zinc-300 text-center">
            ⚠️ Hanya scan host yang kamu miliki atau yang mengizinkan
          </p>
        </div>
      )}
    </div>
  );
}
