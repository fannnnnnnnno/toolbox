"use client";
import { useState, useRef, useCallback } from "react";

type Phase = "idle" | "ping" | "download" | "upload" | "done";
interface Result { ping: number | null; jitter: number | null; download: number | null; upload: number | null; }

function Gauge({ value, max, label, unit, color }: {
  value: number | null; max: number; label: string; unit: string; color: string;
}) {
  const pct = value != null ? Math.min(value / max, 1) : 0;
  const angle = pct * 180;
  const r = 70, cx = 90, cy = 90;
  function polarToXY(deg: number) {
    const rad = (deg - 180) * (Math.PI / 180);
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }
  const start = polarToXY(0);
  const end = polarToXY(angle);
  const large = angle > 180 ? 1 : 0;
  return (
    <div className="flex flex-col items-center gap-1">
      <svg width="180" height="100" viewBox="0 0 180 100">
        <path d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none" stroke="#e4e4e7" strokeWidth="10" strokeLinecap="round" />
        {value != null && value > 0 && (
          <path d={`M ${start.x} ${start.y} A ${r} ${r} 0 ${large} 1 ${end.x} ${end.y}`}
            fill="none" stroke={color} strokeWidth="10" strokeLinecap="round"
            style={{ transition: "all 0.3s ease" }} />
        )}
        <text x={cx} y={cy - 12} textAnchor="middle" fontSize="20" fontWeight="700" fill="#18181b">
          {value != null ? (value >= 100 ? Math.round(value) : value.toFixed(1)) : "—"}
        </text>
        <text x={cx} y={cy + 6} textAnchor="middle" fontSize="10" fill="#71717a">{unit}</text>
        <text x={cx} y={cy + 20} textAnchor="middle" fontSize="10" fill="#a1a1aa">
          {value != null ? `${(value / 8).toFixed(2)} MB/s` : ""}
        </text>
      </svg>
      <span className="text-xs font-semibold text-zinc-500 uppercase tracking-widest">{label}</span>
    </div>
  );
}

export default function SpeedTest() {
  const [phase, setPhase]     = useState<Phase>("idle");
  const [result, setResult]   = useState<Result>({ ping: null, jitter: null, download: null, upload: null });
  const [progress, setProgress] = useState(0);
  const [liveSpeed, setLiveSpeed] = useState<number | null>(null);
  const abortRef = useRef(false);

  const stop = () => { abortRef.current = true; setPhase("idle"); setProgress(0); setLiveSpeed(null); };

  const measurePing = async () => {
    const samples: number[] = [];
    for (let i = 0; i < 8; i++) {
      const t0 = performance.now();
      await fetch("/api/speedtest?type=ping", { cache: "no-store" });
      samples.push(performance.now() - t0);
    }
    samples.sort((a, b) => a - b);
    const trimmed = samples.slice(1, -1);
    const avg = trimmed.reduce((a, b) => a + b, 0) / trimmed.length;
    const jitter = Math.sqrt(trimmed.reduce((s, v) => s + (v - avg) ** 2, 0) / trimmed.length);
    return { ping: Math.round(avg), jitter: Math.round(jitter) };
  };

  const measureDownload = async () => {
    const DURATION = 8000;
    const start = performance.now();
    let totalBytes = 0;
    while (performance.now() - start < DURATION && !abortRef.current) {
      const t0 = performance.now();
      const res = await fetch(`/api/speedtest?type=download&t=${Date.now()}`, { cache: "no-store" });
      const buf = await res.arrayBuffer();
      totalBytes += buf.byteLength;
      const elapsed = (performance.now() - t0) / 1000;
      setLiveSpeed(parseFloat(((buf.byteLength * 8) / elapsed / 1e6).toFixed(1)));
      setProgress(Math.min(((performance.now() - start) / DURATION) * 100, 99));
    }
    return parseFloat(((totalBytes * 8) / ((performance.now() - start) / 1000) / 1e6).toFixed(2));
  };

  const measureUpload = async () => {
    const DURATION = 8000, CHUNK = 2 * 1024 * 1024;
    const start = performance.now();
    let totalBytes = 0;
    while (performance.now() - start < DURATION && !abortRef.current) {
      const buf = new Uint8Array(CHUNK);
      const t0 = performance.now();
      await fetch("/api/speedtest", { method: "POST", body: buf, headers: { "Content-Type": "application/octet-stream" } });
      totalBytes += CHUNK;
      const elapsed = (performance.now() - t0) / 1000;
      setLiveSpeed(parseFloat(((CHUNK * 8) / elapsed / 1e6).toFixed(1)));
      setProgress(Math.min(((performance.now() - start) / DURATION) * 100, 99));
    }
    return parseFloat(((totalBytes * 8) / ((performance.now() - start) / 1000) / 1e6).toFixed(2));
  };

  const runTest = useCallback(async () => {
    abortRef.current = false;
    setResult({ ping: null, jitter: null, download: null, upload: null });
    setLiveSpeed(null);
    try {
      setPhase("ping"); setProgress(0);
      const { ping, jitter } = await measurePing();
      setResult(prev => ({ ...prev, ping, jitter }));
      if (abortRef.current) return;

      setPhase("download"); setProgress(0); setLiveSpeed(null);
      const download = await measureDownload();
      setResult(prev => ({ ...prev, download }));
      if (abortRef.current) return;

      setPhase("upload"); setProgress(0); setLiveSpeed(null);
      const upload = await measureUpload();
      setResult(prev => ({ ...prev, upload }));

      setPhase("done"); setProgress(100); setLiveSpeed(null);
    } catch { setPhase("idle"); }
  }, []);

  const isRunning = phase !== "idle" && phase !== "done";
  const phaseLabel: Record<Phase, string> = {
    idle: "", ping: "Mengukur Ping...", download: "Mengukur Download...",
    upload: "Mengukur Upload...", done: "Selesai ✓",
  };

  return (
    <div className="max-w-sm mx-auto p-4 space-y-5">
      {/* Ping & Jitter */}
      <div className="bg-zinc-50 rounded-2xl p-4 flex justify-center gap-8">
        <div className="text-center">
          <p className="text-3xl font-bold text-zinc-800 tabular-nums">{result.ping ?? "—"}</p>
          <p className="text-xs text-zinc-400 mt-0.5 uppercase tracking-widest">ms · Ping</p>
        </div>
        <div className="w-px bg-zinc-200" />
        <div className="text-center">
          <p className="text-3xl font-bold text-zinc-800 tabular-nums">{result.jitter ?? "—"}</p>
          <p className="text-xs text-zinc-400 mt-0.5 uppercase tracking-widest">ms · Jitter</p>
        </div>
      </div>

      {/* Download / Upload gauges */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-zinc-50 rounded-2xl p-3">
          <Gauge value={result.download} max={500} label="Download" unit="Mbps" color="#18181b" />
        </div>
        <div className="bg-zinc-50 rounded-2xl p-3">
          <Gauge value={result.upload} max={500} label="Upload" unit="Mbps" color="#71717a" />
        </div>
      </div>

      {/* Progress bar + live speed */}
      {isRunning && (
        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-xs font-medium text-zinc-500">{phaseLabel[phase]}</span>
            {liveSpeed != null && (
              <div className="text-right">
                <span className="text-sm font-bold text-zinc-800 tabular-nums">{liveSpeed} Mbps</span>
                <span className="text-xs text-zinc-400 ml-1">/ {(liveSpeed / 8).toFixed(2)} MB/s</span>
              </div>
            )}
          </div>
          <div className="h-2 bg-zinc-100 rounded-full overflow-hidden">
            <div className="h-full bg-zinc-800 rounded-full transition-all duration-300"
              style={{ width: `${progress}%` }} />
          </div>
        </div>
      )}

      {/* Phase chips */}
      {isRunning && (
        <div className="flex justify-center gap-2">
          {(["ping", "download", "upload"] as Phase[]).map(p => (
            <div key={p} className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${
              phase === p ? "bg-zinc-800 text-white" :
              result[p as keyof Result] != null ? "bg-emerald-100 text-emerald-700" :
              "bg-zinc-100 text-zinc-400"
            }`}>
              {result[p as keyof Result] != null && phase !== p ? "✓ " : ""}{p}
            </div>
          ))}
        </div>
      )}

      {/* Done summary */}
      {phase === "done" && (
        <div className="bg-zinc-50 rounded-2xl px-4 py-3 text-xs text-zinc-500 text-center">
          ↓ {result.download} Mbps ({result.download ? (result.download/8).toFixed(2) : "—"} MB/s)
            &nbsp;·&nbsp;
            ↑ {result.upload} Mbps ({result.upload ? (result.upload/8).toFixed(2) : "—"} MB/s)
            &nbsp;·&nbsp; {result.ping}ms
        </div>
      )}

      {/* Button */}
      <button onClick={isRunning ? stop : runTest}
        className={`w-full py-4 rounded-2xl text-sm font-semibold transition-all active:scale-[0.98] shadow-md ${
          isRunning ? "bg-red-500 hover:bg-red-600 text-white" : "bg-zinc-800 hover:bg-zinc-700 text-white"
        }`}>
        {isRunning ? "⏹ Stop" : phase === "done" ? "↺ Tes Ulang" : "▶ Mulai Speed Test"}
      </button>

      <p className="text-center text-xs text-zinc-300">
        Diukur ke server Railway · Hasilnya relatif terhadap server hosting
      </p>
    </div>
  );
}
