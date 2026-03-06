"use client";
import { useState } from "react";

const ALL_TYPES = ["A", "AAAA", "MX", "NS", "TXT", "CNAME", "SOA"];

const TYPE_COLORS: Record<string, string> = {
  A:     "bg-blue-100 text-blue-700",
  AAAA:  "bg-purple-100 text-purple-700",
  MX:    "bg-orange-100 text-orange-700",
  NS:    "bg-green-100 text-green-700",
  TXT:   "bg-yellow-100 text-yellow-700",
  CNAME: "bg-pink-100 text-pink-700",
  SOA:   "bg-zinc-100 text-zinc-700",
};

const PRESETS = ["google.com", "cloudflare.com", "github.com", "youtube.com"];

export default function DNSApp() {
  const [domain, setDomain]   = useState("");
  const [types, setTypes]     = useState<string[]>(["A","MX","NS","TXT"]);
  const [result, setResult]   = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState("");

  const toggle = (t: string) =>
    setTypes(prev => prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t]);

  const lookup = async (d = domain) => {
    if (!d.trim()) return;
    setLoading(true); setError(""); setResult(null);
    try {
      const res = await fetch("/api/dns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain: d.trim(), types }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setResult(data.records);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setLoading(false);
    }
  };

  const renderValue = (value: unknown) => {
    if (Array.isArray(value)) {
      return value.map((v, i) => (
        <div key={i} className="font-mono text-xs bg-white border border-zinc-100 rounded-lg px-3 py-2 text-zinc-700 break-all">
          {typeof v === "object" ? JSON.stringify(v) : String(v)}
        </div>
      ));
    }
    return (
      <div className="font-mono text-xs bg-white border border-zinc-100 rounded-lg px-3 py-2 text-zinc-700 break-all">
        {JSON.stringify(value)}
      </div>
    );
  };

  return (
    <div className="p-4 max-w-lg mx-auto space-y-4">
      <div className="space-y-2">
        <div className="flex gap-2">
          <input value={domain} onChange={e => setDomain(e.target.value)}
            onKeyDown={e => e.key === "Enter" && lookup()}
            placeholder="domain.com"
            className="flex-1 border border-zinc-200 rounded-xl px-4 py-2.5 text-sm font-mono bg-zinc-50 focus:outline-none focus:ring-1 focus:ring-zinc-400" />
          <button onClick={() => lookup()} disabled={loading || !domain.trim()}
            className="bg-zinc-800 text-white px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-zinc-700 transition-colors disabled:opacity-40">
            {loading ? "⟳" : "Lookup"}
          </button>
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {PRESETS.map(p => (
            <button key={p} onClick={() => { setDomain(p); lookup(p); }}
              className="text-xs px-2.5 py-1 rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:border-zinc-400 transition-all font-mono">
              {p}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <span className="text-xs text-zinc-400 self-center">Record:</span>
        {ALL_TYPES.map(t => (
          <button key={t} onClick={() => toggle(t)}
            className={`text-xs px-2.5 py-1 rounded-lg border font-mono font-medium transition-all ${
              types.includes(t) ? TYPE_COLORS[t] + " border-transparent" : "bg-white text-zinc-400 border-zinc-200"
            }`}>
            {t}
          </button>
        ))}
      </div>

      {error && <p className="text-red-500 text-sm bg-red-50 border border-red-100 rounded-xl px-4 py-3">{error}</p>}

      {result && (
        <div className="space-y-3">
          {Object.entries(result).map(([type, value]) => (
            <div key={type} className="bg-zinc-50 border border-zinc-100 rounded-xl overflow-hidden">
              <div className="flex items-center gap-2 px-4 py-2 border-b border-zinc-100">
                <span className={`text-xs font-bold px-2 py-0.5 rounded font-mono ${TYPE_COLORS[type]}`}>{type}</span>
                <span className="text-xs text-zinc-400">
                  {Array.isArray(value) ? `${value.length} record` : value ? "1 record" : "tidak ditemukan"}
                </span>
              </div>
              <div className="p-3 space-y-1.5">
                {value ? renderValue(value) : (
                  <p className="text-xs text-zinc-300 italic px-1">Tidak ada record</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
