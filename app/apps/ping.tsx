"use client";
import { useState } from "react";

interface PingResult {
  host: string; sent: number; recv: number; loss: number;
  times: number[]; avg: number | null; min: number | null; max: number | null;
  alive: boolean; error?: string;
}

const PRESETS = ["google.com", "8.8.8.8", "1.1.1.1", "cloudflare.com", "localhost"];

export default function PingApp() {
  const [host, setHost]       = useState("");
  const [count, setCount]     = useState(4);
  const [result, setResult]   = useState<PingResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState("");

  const run = async (h = host) => {
    if (!h.trim()) return;
    setLoading(true); setError(""); setResult(null);
    try {
      const res  = await fetch("/api/ping", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ host: h.trim(), count }),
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

  const maxTime = result ? Math.max(...result.times, 1) : 1;

  return (
    <div className="p-4 max-w-lg mx-auto space-y-4">
      {/* Input */}
      <div className="space-y-2">
        <div className="flex gap-2">
          <input value={host} onChange={e => setHost(e.target.value)}
            onKeyDown={e => e.key === "Enter" && run()}
            placeholder="IP atau domain, contoh: google.com"
            className="flex-1 border border-zinc-200 rounded-xl px-4 py-2.5 text-sm font-mono bg-zinc-50 focus:outline-none focus:ring-1 focus:ring-zinc-400" />
          <select value={count} onChange={e => setCount(parseInt(e.target.value))}
            className="border border-zinc-200 rounded-xl px-3 py-2.5 text-sm bg-zinc-50 focus:outline-none">
            {[4,8,16,32].map(n => <option key={n} value={n}>{n}x</option>)}
          </select>
        </div>
        {/* Presets */}
        <div className="flex gap-1.5 flex-wrap">
          {PRESETS.map(p => (
            <button key={p} onClick={() => { setHost(p); run(p); }}
              className="text-xs px-2.5 py-1 rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:border-zinc-400 hover:text-zinc-800 transition-all font-mono">
              {p}
            </button>
          ))}
        </div>
      </div>

      <button onClick={() => run()} disabled={loading || !host.trim()}
        className="w-full bg-zinc-800 text-white rounded-xl py-3 text-sm font-medium hover:bg-zinc-700 transition-colors disabled:opacity-40 flex items-center justify-center gap-2">
        {loading ? <><span className="animate-spin inline-block">⟳</span> Pinging...</> : "▶ Ping"}
      </button>

      {error && <p className="text-red-500 text-sm bg-red-50 border border-red-100 rounded-xl px-4 py-3">{error}</p>}

      {result && (
        <div className="space-y-3">
          {/* Status */}
          <div className={`rounded-xl px-4 py-3 flex items-center gap-3 ${result.alive ? "bg-emerald-50 border border-emerald-100" : "bg-red-50 border border-red-100"}`}>
            <span className="text-2xl">{result.alive ? "✅" : "❌"}</span>
            <div>
              <p className={`font-semibold text-sm ${result.alive ? "text-emerald-700" : "text-red-700"}`}>
                {result.alive ? "Host aktif" : "Host tidak merespons"}
              </p>
              <p className="text-xs text-zinc-500 font-mono">{result.host}</p>
            </div>
            <div className="ml-auto text-right">
              <p className={`text-lg font-bold font-mono ${result.loss === 0 ? "text-emerald-600" : result.loss === 100 ? "text-red-600" : "text-amber-600"}`}>
                {result.loss}%
              </p>
              <p className="text-xs text-zinc-400">packet loss</p>
            </div>
          </div>

          {/* Stats */}
          {result.alive && (
            <div className="grid grid-cols-4 gap-2">
              {[
                { label: "Min", value: result.min !== null ? `${result.min}ms` : "—" },
                { label: "Avg", value: result.avg !== null ? `${result.avg}ms` : "—" },
                { label: "Max", value: result.max !== null ? `${result.max}ms` : "—" },
                { label: "Recv", value: `${result.recv}/${result.sent}` },
              ].map(({ label, value }) => (
                <div key={label} className="bg-zinc-50 border border-zinc-100 rounded-xl p-3 text-center">
                  <p className="font-mono text-sm font-semibold text-zinc-800">{value}</p>
                  <p className="text-xs text-zinc-400 mt-0.5">{label}</p>
                </div>
              ))}
            </div>
          )}

          {/* Bar chart of ping times */}
          {result.times.length > 0 && (
            <div className="bg-zinc-50 border border-zinc-100 rounded-xl p-4">
              <p className="text-xs text-zinc-400 mb-3 font-medium">Response Time (ms)</p>
              <div className="flex items-end gap-1.5 h-16">
                {result.times.map((t, i) => (
                  <div key={i} className="flex-1 flex flex-col items-center gap-1">
                    <span className="text-xs text-zinc-500 font-mono">{t}</span>
                    <div className="w-full rounded-t-sm"
                      style={{
                        height: `${Math.max(8, (t / maxTime) * 48)}px`,
                        background: t < 50 ? "#10b981" : t < 150 ? "#f59e0b" : "#ef4444",
                      }} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
