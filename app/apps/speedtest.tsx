"use client";
import { useState, useRef, useCallback } from "react";

type Phase = "idle" | "ping" | "download" | "upload" | "done";
interface Result { ping: number | null; jitter: number | null; download: number | null; upload: number | null; }

// ─── Gauge ────────────────────────────────────────────────────────────────────
function Gauge({ value, max, label, color, active }: {
  value: number | null; max: number; label: string; color: string; active: boolean;
}) {
  const pct = value != null ? Math.min(value / max, 1) : 0;
  const angle = pct * 180;
  const R = 66; const cx = 86; const cy = 86;
  const toXY = (deg: number) => ({
    x: cx + R * Math.cos((deg - 180) * Math.PI / 180),
    y: cy + R * Math.sin((deg - 180) * Math.PI / 180),
  });
  const s = toXY(0); const e = toXY(angle);

  return (
    <div className="flex flex-col items-center">
      <svg width="172" height="96" viewBox="0 0 172 96">
        <defs>
          <linearGradient id={`g-${label}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%"   stopColor={color} stopOpacity="0.5"/>
            <stop offset="100%" stopColor={color}/>
          </linearGradient>
        </defs>
        {/* Track */}
        <path d={`M ${cx-R} ${cy} A ${R} ${R} 0 0 1 ${cx+R} ${cy}`}
          fill="none" stroke="#e9e9ec" strokeWidth="11" strokeLinecap="round"/>
        {/* Value arc */}
        {pct > 0 && (
          <path d={`M ${s.x} ${s.y} A ${R} ${R} 0 ${angle>180?1:0} 1 ${e.x} ${e.y}`}
            fill="none" stroke={`url(#g-${label})`} strokeWidth="11" strokeLinecap="round"
            style={{ transition: "all 0.35s ease" }}/>
        )}
        {/* Needle dot */}
        {pct > 0 && (
          <circle cx={e.x} cy={e.y} r="5" fill={color}
            style={{ transition: "all 0.35s ease" }}/>
        )}
        {/* Mbps */}
        <text x={cx} y={cy-14} textAnchor="middle" fontSize="26" fontWeight="800" fill="#18181b">
          {value != null ? (value >= 100 ? Math.round(value) : value.toFixed(1)) : "—"}
        </text>
        <text x={cx} y={cy+3}  textAnchor="middle" fontSize="10" fill="#a1a1aa">Mbps</text>
        {/* MB/s */}
        <text x={cx} y={cy+18} textAnchor="middle" fontSize="11" fontWeight="600" fill={active ? color : "#d4d4d8"}>
          {value != null ? `${(value/8).toFixed(2)} MB/s` : ""}
        </text>
      </svg>
      <p className="text-[10px] font-bold tracking-[0.15em] text-zinc-400 uppercase">{label}</p>
    </div>
  );
}

// ─── Ping ─────────────────────────────────────────────────────────────────────
async function runPing(): Promise<{ ping: number; jitter: number }> {
  // Warmup × 2
  for (let i = 0; i < 2; i++) await fetch("/api/speedtest?type=ping", { cache: "no-store" });

  const samples: number[] = [];
  for (let i = 0; i < 14; i++) {
    const t0 = performance.now();
    await fetch(`/api/speedtest?type=ping&i=${i}`, { cache: "no-store" });
    samples.push(performance.now() - t0);
    await new Promise(r => setTimeout(r, 40));
  }
  // Drop top 3 outliers (keep 11 best)
  samples.sort((a, b) => a - b);
  const best = samples.slice(0, 11);
  const avg  = best.reduce((a, b) => a + b, 0) / best.length;
  const j    = Math.sqrt(best.reduce((s, v) => s + (v - avg) ** 2, 0) / best.length);
  return { ping: Math.round(avg), jitter: Math.round(j) };
}

// ─── Download ─────────────────────────────────────────────────────────────────
// Uses ReadableStream to measure bytes as they ARRIVE (not after full buffer)
// → real throughput, not server-to-buffer latency
async function runDownload(
  onLive: (mbps: number) => void,
  onPct:  (pct: number)  => void,
  abort:  () => boolean,
): Promise<number> {
  const DURATION = 12000; // 12s
  const STREAMS  = 4;     // parallel connections
  const CHUNK    = 10 * 1024 * 1024;

  const start = performance.now();
  let totalBytes = 0;
  let lastReport = start;

  // Rolling window of (bytes, timestamp) pairs for accurate live Mbps
  const window: { bytes: number; ts: number }[] = [];

  const streamOne = async () => {
    while (!abort() && performance.now() - start < DURATION) {
      const res = await fetch(`/api/speedtest?type=download&size=${CHUNK}&t=${Math.random()}`, { cache: "no-store" });
      const reader = res.body!.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const now = performance.now();
        totalBytes += value.length;
        window.push({ bytes: value.length, ts: now });

        // Keep only last 2s in window
        const cutoff = now - 2000;
        while (window.length > 1 && window[0].ts < cutoff) window.shift();

        // Report every 200ms
        if (now - lastReport > 200) {
          lastReport = now;
          const winBytes = window.reduce((s, e) => s + e.bytes, 0);
          const winSecs  = (now - window[0].ts) / 1000;
          if (winSecs > 0.1) {
            onLive(parseFloat(((winBytes * 8) / winSecs / 1e6).toFixed(1)));
          }
          const elapsed = now - start;
          onPct(Math.min((elapsed / DURATION) * 100, 98));
        }
      }
    }
  };

  // Start STREAMS in parallel
  await Promise.all(Array.from({ length: STREAMS }, () => streamOne().catch(() => {})));

  const elapsed = (performance.now() - start) / 1000;
  return parseFloat(((totalBytes * 8) / elapsed / 1e6).toFixed(2));
}

// ─── Upload ───────────────────────────────────────────────────────────────────
// Pre-build incompressible buffer ONCE, reuse in all chunks
async function runUpload(
  onLive: (mbps: number) => void,
  onPct:  (pct: number)  => void,
  abort:  () => boolean,
): Promise<number> {
  const DURATION = 12000;
  const STREAMS  = 3;
  const CHUNK    = 4 * 1024 * 1024;

  // Build incompressible buffer once
  const buf = new Uint8Array(CHUNK);
  // LCG fill — predictable but incompressible in HTTP
  for (let i = 0; i < CHUNK; i++) buf[i] = ((i * 1664525 + 1013904223) >>> 0) ^ 0xA5;

  const start = performance.now();
  let totalBytes = 0;
  let lastReport = start;
  const window: { bytes: number; ts: number }[] = [];

  const streamOne = async () => {
    while (!abort() && performance.now() - start < DURATION) {
      const t0  = performance.now();
      const res = await fetch("/api/speedtest", {
        method: "POST",
        body:   buf,
        headers: { "Content-Type": "application/octet-stream" },
        // @ts-expect-error - duplex needed for streaming
        duplex: "half",
      }).then(r => r.json()) as { received: number; serverMs: number };

      const elapsed  = (performance.now() - t0) / 1000;
      const bytes    = res.received ?? CHUNK;
      const now      = performance.now();
      totalBytes    += bytes;
      window.push({ bytes, ts: now });

      const cutoff = now - 2000;
      while (window.length > 1 && window[0].ts < cutoff) window.shift();

      if (now - lastReport > 200) {
        lastReport = now;
        const winBytes = window.reduce((s, e) => s + e.bytes, 0);
        const winSecs  = (now - window[0].ts) / 1000;
        if (winSecs > 0.05) {
          onLive(parseFloat(((winBytes * 8) / winSecs / 1e6).toFixed(1)));
        }
        onPct(Math.min(((now - start) / DURATION) * 100, 98));
      }
    }
  };

  await Promise.all(Array.from({ length: STREAMS }, () => streamOne().catch(() => {})));

  const elapsed = (performance.now() - start) / 1000;
  return parseFloat(((totalBytes * 8) / elapsed / 1e6).toFixed(2));
}

// ─── Component ───────────────────────────────────────────────────────────────
export default function SpeedTest() {
  const [phase, setPhase]         = useState<Phase>("idle");
  const [result, setResult]       = useState<Result>({ ping: null, jitter: null, download: null, upload: null });
  const [progress, setProgress]   = useState(0);
  const [liveSpeed, setLiveSpeed] = useState<number | null>(null);
  const abortRef = useRef(false);

  const stop = () => { abortRef.current = true; setPhase("idle"); setProgress(0); setLiveSpeed(null); };

  const runTest = useCallback(async () => {
    abortRef.current = false;
    setResult({ ping: null, jitter: null, download: null, upload: null });
    setLiveSpeed(null);
    try {
      setPhase("ping"); setProgress(0);
      const { ping, jitter } = await runPing();
      setResult(prev => ({ ...prev, ping, jitter }));
      if (abortRef.current) return;

      setPhase("download"); setProgress(0); setLiveSpeed(null);
      const download = await runDownload(setLiveSpeed, setProgress, () => abortRef.current);
      setResult(prev => ({ ...prev, download }));
      if (abortRef.current) return;

      setPhase("upload"); setProgress(0); setLiveSpeed(null);
      const upload = await runUpload(setLiveSpeed, setProgress, () => abortRef.current);
      setResult(prev => ({ ...prev, upload }));

      setPhase("done"); setProgress(100); setLiveSpeed(null);
    } catch { setPhase("idle"); }
  }, []);

  const isRunning = phase !== "idle" && phase !== "done";

  const phaseColor: Record<Phase, string> = {
    idle: "", ping: "bg-violet-500", download: "bg-zinc-800", upload: "bg-zinc-500", done: "bg-emerald-500",
  };
  const phaseLabel: Record<Phase, string> = {
    idle: "", ping: "Ping & Jitter", download: "Download Speed", upload: "Upload Speed", done: "Selesai ✓",
  };

  return (
    <div className="max-w-sm mx-auto p-4 space-y-4">

      {/* Ping / Jitter */}
      <div className="bg-zinc-50 rounded-2xl p-4">
        <div className="flex justify-center gap-8">
          <div className="text-center">
            <p className={`text-4xl font-black tabular-nums transition-colors ${phase === "ping" ? "text-violet-600" : "text-zinc-800"}`}>
              {result.ping ?? "—"}
            </p>
            <p className="text-[10px] text-zinc-400 mt-0.5 uppercase tracking-widest">ms · Ping</p>
          </div>
          <div className="w-px bg-zinc-200"/>
          <div className="text-center">
            <p className={`text-4xl font-black tabular-nums transition-colors ${phase === "ping" ? "text-violet-600" : "text-zinc-800"}`}>
              {result.jitter ?? "—"}
            </p>
            <p className="text-[10px] text-zinc-400 mt-0.5 uppercase tracking-widest">ms · Jitter</p>
          </div>
        </div>
        {/* Ping quality indicator */}
        {result.ping != null && (
          <div className="mt-3 flex justify-center">
            <span className={`text-xs px-3 py-0.5 rounded-full font-medium ${
              result.ping < 30 ? "bg-emerald-100 text-emerald-700" :
              result.ping < 80 ? "bg-yellow-100 text-yellow-700" :
              "bg-red-100 text-red-700"
            }`}>
              {result.ping < 30 ? "Sangat Baik" : result.ping < 80 ? "Normal" : "Tinggi"}
            </span>
          </div>
        )}
      </div>

      {/* Gauges */}
      <div className="grid grid-cols-2 gap-3">
        <div className={`rounded-2xl p-2 transition-all ${phase === "download" ? "bg-zinc-100 ring-1 ring-zinc-300" : "bg-zinc-50"}`}>
          <Gauge value={result.download} max={300} label="Download" color="#18181b" active={phase==="download"}/>
        </div>
        <div className={`rounded-2xl p-2 transition-all ${phase === "upload" ? "bg-zinc-100 ring-1 ring-zinc-300" : "bg-zinc-50"}`}>
          <Gauge value={result.upload}   max={300} label="Upload"   color="#71717a" active={phase==="upload"}/>
        </div>
      </div>

      {/* Progress bar */}
      {isRunning && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full animate-pulse ${phaseColor[phase]}`}/>
              <span className="text-xs font-medium text-zinc-600">{phaseLabel[phase]}</span>
            </div>
            {liveSpeed != null && (
              <span className="text-xs font-bold text-zinc-700 tabular-nums">
                {liveSpeed} Mbps
                <span className="text-zinc-400 font-normal"> / {(liveSpeed/8).toFixed(2)} MB/s</span>
              </span>
            )}
          </div>
          <div className="h-1.5 bg-zinc-100 rounded-full overflow-hidden">
            <div className={`h-full rounded-full transition-all duration-300 ${phaseColor[phase]}`}
              style={{ width: `${progress}%` }}/>
          </div>
        </div>
      )}

      {/* Phase chips */}
      {isRunning && (
        <div className="flex justify-center gap-2">
          {(["ping","download","upload"] as Phase[]).map(p => (
            <div key={p} className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${
              phase === p ? `${phaseColor[phase]} text-white` :
              result[p as keyof Result] != null ? "bg-emerald-100 text-emerald-700" :
              "bg-zinc-100 text-zinc-400"
            }`}>
              {result[p as keyof Result] != null && phase !== p ? "✓ " : ""}{p}
            </div>
          ))}
        </div>
      )}

      {/* Summary */}
      {phase === "done" && (
        <div className="bg-zinc-50 rounded-2xl px-4 py-3 space-y-2">
          <div className="grid grid-cols-2 gap-3 text-center">
            <div>
              <p className="text-lg font-bold text-zinc-800">{result.download} <span className="text-xs font-normal text-zinc-400">Mbps</span></p>
              <p className="text-xs text-zinc-400">{result.download ? (result.download/8).toFixed(2) : "—"} MB/s ↓</p>
            </div>
            <div>
              <p className="text-lg font-bold text-zinc-800">{result.upload} <span className="text-xs font-normal text-zinc-400">Mbps</span></p>
              <p className="text-xs text-zinc-400">{result.upload ? (result.upload/8).toFixed(2) : "—"} MB/s ↑</p>
            </div>
          </div>
          <div className="border-t border-zinc-200 pt-2 text-center">
            <p className="text-xs text-zinc-400">Ping {result.ping}ms · Jitter {result.jitter}ms</p>
          </div>
        </div>
      )}

      {/* Button */}
      <button onClick={isRunning ? stop : runTest}
        className={`w-full py-4 rounded-2xl text-sm font-semibold transition-all active:scale-[0.98] shadow-sm ${
          isRunning ? "bg-red-500 hover:bg-red-600 text-white" : "bg-zinc-800 hover:bg-zinc-700 text-white"
        }`}>
        {isRunning ? "⏹ Stop" : phase === "done" ? "↺ Tes Ulang" : "▶ Mulai Speed Test"}
      </button>

      <p className="text-center text-xs text-zinc-300">
        4 stream paralel · ReadableStream · 12 detik/fase
      </p>
    </div>
  );
}
