"use client";
import { useState, useRef, useCallback } from "react";

type Phase = "idle" | "ping" | "download" | "upload" | "done";
interface Result { ping: number | null; jitter: number | null; download: number | null; upload: number | null; }
interface ServerInfo { ip?: string; loc?: string; isp?: string; }

// ── CDN targets (tried in order, first that responds wins) ─────────────────
// These are public CORS-enabled CDN edge nodes — Indonesia has PoP for all
// Upload ALWAYS goes to our Railway server (Cloudflare __up blocks CORS)
// Download uses Cloudflare edge for maximum speed (100Mbps+ capable)
const UPLOAD_URL = "/api/speedtest"; // Railway — we control CORS here

const CDN_CANDIDATES = [
  {
    name: "Cloudflare",
    ping:     () => `https://speed.cloudflare.com/cdn-cgi/trace?t=${Date.now()}`,
    download: (bytes: number) => `https://speed.cloudflare.com/__down?bytes=${bytes}&t=${Date.now()}`,
    infoUrl:  `https://speed.cloudflare.com/meta`,
  },
  // Fallback: Railway for download too
  {
    name: "Railway",
    ping:     () => `/api/speedtest?type=ping&t=${Date.now()}`,
    download: (bytes: number) => `/api/speedtest?type=download&size=${Math.min(bytes,10485760)}&t=${Date.now()}`,
    infoUrl:  null,
  },
];

// ── Gauge ──────────────────────────────────────────────────────────────────
function Gauge({ value, max, label, color, active }: {
  value: number | null; max: number; label: string; color: string; active: boolean;
}) {
  const pct   = value != null ? Math.min(value / max, 1) : 0;
  const angle = pct * 180;
  const R = 66; const cx = 86; const cy = 86;
  const toXY = (deg: number) => ({
    x: cx + R * Math.cos((deg - 180) * Math.PI / 180),
    y: cy + R * Math.sin((deg - 180) * Math.PI / 180),
  });
  const s = toXY(0); const e = toXY(angle);
  const dispMbps = value != null ? (value >= 1000 ? `${(value/1000).toFixed(2)} Gbps` : value >= 100 ? `${Math.round(value)}` : value.toFixed(1)) : "—";

  return (
    <div className="flex flex-col items-center">
      <svg width="172" height="100" viewBox="0 0 172 100">
        <defs>
          <linearGradient id={`g-${label}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={color} stopOpacity="0.4"/>
            <stop offset="100%" stopColor={color}/>
          </linearGradient>
        </defs>
        <path d={`M ${cx-R} ${cy} A ${R} ${R} 0 0 1 ${cx+R} ${cy}`}
          fill="none" stroke="#e9e9ec" strokeWidth="11" strokeLinecap="round"/>
        {pct > 0 && (
          <path d={`M ${s.x} ${s.y} A ${R} ${R} 0 ${angle>180?1:0} 1 ${e.x} ${e.y}`}
            fill="none" stroke={`url(#g-${label})`} strokeWidth="11" strokeLinecap="round"
            style={{ transition: "all 0.3s ease" }}/>
        )}
        {pct > 0 && (
          <circle cx={e.x} cy={e.y} r="5" fill={color}
            style={{ transition: "all 0.3s ease" }}/>
        )}
        {/* Scale labels */}
        <text x={cx-R-2} y={cy+14} textAnchor="middle" fontSize="8" fill="#d4d4d8">0</text>
        <text x={cx+R+2} y={cy+14} textAnchor="middle" fontSize="8" fill="#d4d4d8">
          {max>=1000?`${max/1000}G`:`${max}`}
        </text>
        <text x={cx} y={cy-14} textAnchor="middle" fontSize="24" fontWeight="800" fill="#18181b">
          {dispMbps}
        </text>
        <text x={cx} y={cy+3}  textAnchor="middle" fontSize="10" fill="#a1a1aa">
          {value != null && value >= 1000 ? "" : "Mbps"}
        </text>
        <text x={cx} y={cy+18} textAnchor="middle" fontSize="11" fontWeight="600" fill={active ? color : "#d4d4d8"}>
          {value != null ? `${(value/8).toFixed(value>=100?1:2)} MB/s` : ""}
        </text>
      </svg>
      <p className="text-[10px] font-bold tracking-[0.15em] text-zinc-400 uppercase">{label}</p>
    </div>
  );
}

// ── CDN probe — find best server ──────────────────────────────────────────
async function probeCDN() {
  for (const cdn of CDN_CANDIDATES) {
    try {
      const t0 = performance.now();
      const r  = await fetch(cdn.ping(), { cache: "no-store", signal: AbortSignal.timeout(3000) });
      if (r.ok) {
        const latency = performance.now() - t0;
        return { cdn, latency };
      }
    } catch { /* try next */ }
  }
  return { cdn: CDN_CANDIDATES[1], latency: 999 }; // fallback to Railway
}

// ── Ping ──────────────────────────────────────────────────────────────────
async function runPing(pingUrl: () => string): Promise<{ ping: number; jitter: number }> {
  // 2x warmup
  for (let i = 0; i < 2; i++) {
    try { await fetch(pingUrl(), { cache: "no-store", signal: AbortSignal.timeout(2000) }); } catch {}
  }
  const samples: number[] = [];
  for (let i = 0; i < 14; i++) {
    const t0 = performance.now();
    try {
      await fetch(pingUrl(), { cache: "no-store", signal: AbortSignal.timeout(2000) });
      samples.push(performance.now() - t0);
    } catch {}
    await new Promise(r => setTimeout(r, 35));
  }
  if (samples.length < 3) return { ping: 999, jitter: 0 };
  samples.sort((a, b) => a - b);
  const best = samples.slice(0, Math.ceil(samples.length * 0.8)); // keep best 80%
  const avg  = best.reduce((a, b) => a + b, 0) / best.length;
  const j    = Math.sqrt(best.reduce((s, v) => s + (v - avg) ** 2, 0) / best.length);
  return { ping: Math.round(avg), jitter: Math.round(j) };
}

// ── Download — ReadableStream byte counting ────────────────────────────────
async function runDownload(
  dlUrl: (bytes: number) => string,
  onLive: (mbps: number) => void,
  onPct: (p: number) => void,
  abort: () => boolean,
): Promise<number> {
  const DURATION  = 15000;
  const PARALLEL  = 6;
  const CHUNK     = 25 * 1024 * 1024; // 25MB per stream

  const start    = performance.now();
  let totalBytes = 0;
  const window: { b: number; t: number }[] = [];
  let lastUI = start;

  const streamOne = async () => {
    while (!abort() && performance.now() - start < DURATION) {
      const res = await fetch(dlUrl(CHUNK), {
        cache: "no-store",
        signal: AbortSignal.timeout(30000),
      });
      const reader = res.body!.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done || abort()) break;
        const now = performance.now();
        totalBytes      += value.length;
        window.push({ b: value.length, t: now });
        // keep 3s window
        while (window.length > 1 && window[0].t < now - 3000) window.shift();
        if (now - lastUI > 150) {
          lastUI = now;
          const wb = window.reduce((s, e) => s + e.b, 0);
          const wt = (now - window[0].t) / 1000;
          if (wt > 0.1) onLive(parseFloat(((wb * 8) / wt / 1e6).toFixed(1)));
          onPct(Math.min(((now - start) / DURATION) * 100, 98));
        }
      }
    }
  };

  await Promise.all(Array.from({ length: PARALLEL }, () => streamOne().catch(() => {})));
  const elapsed = (performance.now() - start) / 1000;
  return parseFloat(((totalBytes * 8) / elapsed / 1e6).toFixed(2));
}

// ── Upload ────────────────────────────────────────────────────────────────
// Key insight: measure time from fetch() start to response received
// Use sequential pipeline per stream to get accurate per-request timing
async function runUpload(
  upUrl: string,
  onLive: (mbps: number) => void,
  onPct: (p: number) => void,
  abort: () => boolean,
): Promise<number> {
  const DURATION = 15000;
  const PARALLEL = 4;   // parallel streams
  const CHUNK    = 4 * 1024 * 1024; // 4MB per request (smaller = more accurate windowing)

  // Build incompressible buffer ONCE — LCG pattern
  const buf = new Uint8Array(CHUNK);
  for (let i = 0; i < CHUNK; i++) buf[i] = ((i * 1664525 + 1013904223) >>> 0) ^ 0xA5;

  const start    = performance.now();
  let totalBytes = 0;
  const window: { b: number; t: number; dt: number }[] = [];
  let lastUI = start;

  const streamOne = async () => {
    while (!abort() && performance.now() - start < DURATION) {
      const t0 = performance.now();
      try {
        // Use XMLHttpRequest to get upload progress events (more accurate than fetch)
        await new Promise<void>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open("POST", upUrl, true);
          xhr.setRequestHeader("Content-Type", "application/octet-stream");
          xhr.timeout = 20000;

          xhr.upload.onprogress = (e) => {
            if (!e.lengthComputable) return;
            const now = performance.now();
            const elapsed = (now - t0) / 1000;
            if (elapsed > 0.1) {
              // Real-time upload speed from XHR progress
              const instantMbps = parseFloat(((e.loaded * 8) / elapsed / 1e6).toFixed(1));
              const now2 = performance.now();
              window.push({ b: e.loaded - (window[window.length-1]?.b ?? 0), t: now2, dt: elapsed });
              while (window.length > 20) window.shift();
              if (now2 - lastUI > 150) {
                lastUI = now2;
                onLive(instantMbps);
                onPct(Math.min(((now2 - start) / DURATION) * 100, 98));
              }
            }
          };

          xhr.onload  = () => resolve();
          xhr.onerror = () => reject(new Error("XHR error"));
          xhr.ontimeout = () => reject(new Error("timeout"));
          xhr.send(buf);
        });

        const dt = (performance.now() - t0) / 1000;
        totalBytes += CHUNK;
        // Record accurate per-request measurement
        const rMbps = (CHUNK * 8) / dt / 1e6;
        window.push({ b: CHUNK, t: performance.now(), dt });
        while (window.length > 10) window.shift();

      } catch { /* retry */ await new Promise(r => setTimeout(r, 200)); }
    }
  };

  await Promise.all(Array.from({ length: PARALLEL }, () => streamOne().catch(() => {})));
  const elapsed = (performance.now() - start) / 1000;
  return parseFloat(((totalBytes * 8) / elapsed / 1e6).toFixed(2));
}

// ── Component ─────────────────────────────────────────────────────────────
export default function SpeedTest() {
  const [phase, setPhase]         = useState<Phase>("idle");
  const [result, setResult]       = useState<Result>({ ping: null, jitter: null, download: null, upload: null });
  const [progress, setProgress]   = useState(0);
  const [liveSpeed, setLiveSpeed] = useState<number | null>(null);
  const [serverInfo, setServerInfo] = useState<ServerInfo>({});
  const [cdnName, setCdnName]     = useState<string>("");
  const abortRef = useRef(false);

  const stop = () => { abortRef.current = true; setPhase("idle"); setProgress(0); setLiveSpeed(null); };

  // Dynamic gauge max based on live speed
  const dlMax = result.download != null && result.download > 500 ? 1000 :
                result.download != null && result.download > 200 ? 500 : 300;
  const ulMax = result.upload   != null && result.upload   > 500 ? 1000 :
                result.upload   != null && result.upload   > 200 ? 500 : 300;

  const runTest = useCallback(async () => {
    abortRef.current = false;
    setResult({ ping: null, jitter: null, download: null, upload: null });
    setLiveSpeed(null); setServerInfo({}); setCdnName("");

    try {
      // Probe best CDN
      const { cdn } = await probeCDN();
      setCdnName(cdn.name);

      // Fetch server info if available
      if (cdn.infoUrl) {
        fetch(cdn.infoUrl).then(r => r.json()).then((d: ServerInfo) => setServerInfo(d)).catch(() => {});
      }

      // PING
      setPhase("ping"); setProgress(0);
      const { ping, jitter } = await runPing(cdn.ping);
      setResult(prev => ({ ...prev, ping, jitter }));
      if (abortRef.current) return;

      // DOWNLOAD
      setPhase("download"); setProgress(0); setLiveSpeed(null);
      const download = await runDownload(cdn.download, setLiveSpeed, setProgress, () => abortRef.current);
      setResult(prev => ({ ...prev, download }));
      if (abortRef.current) return;

      // UPLOAD
      setPhase("upload"); setProgress(0); setLiveSpeed(null);
      const upload = await runUpload(UPLOAD_URL, setLiveSpeed, setProgress, () => abortRef.current);
      setResult(prev => ({ ...prev, upload }));

      setPhase("done"); setProgress(100); setLiveSpeed(null);
    } catch { setPhase("idle"); }
  }, []);

  const isRunning = phase !== "idle" && phase !== "done";
  const phaseLabel: Record<Phase, string> = {
    idle: "", ping: "Ping & Jitter", download: "Download Speed",
    upload: "Upload Speed", done: "Selesai ✓",
  };
  const phaseColor: Record<Phase, string> = {
    idle: "", ping: "bg-violet-500", download: "bg-blue-600",
    upload: "bg-emerald-600", done: "bg-emerald-500",
  };
  const pingQuality = result.ping != null
    ? result.ping < 20  ? { label: "Excellent", cls: "bg-emerald-100 text-emerald-700" }
    : result.ping < 50  ? { label: "Baik",      cls: "bg-green-100 text-green-700" }
    : result.ping < 100 ? { label: "Normal",    cls: "bg-yellow-100 text-yellow-700" }
    :                     { label: "Tinggi",    cls: "bg-red-100 text-red-700" }
    : null;

  return (
    <div className="max-w-sm mx-auto p-4 space-y-4">

      {/* Server info bar */}
      {(cdnName || serverInfo.ip) && (
        <div className="bg-zinc-50 rounded-xl px-3 py-2 flex items-center gap-2 text-xs text-zinc-500">
          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"/>
          <span className="font-medium">{cdnName}</span>
          {serverInfo.ip && <span className="text-zinc-400">· {serverInfo.ip}</span>}
          {serverInfo.loc && <span className="text-zinc-400">· {serverInfo.loc}</span>}
        </div>
      )}

      {/* Ping / Jitter */}
      <div className="bg-zinc-50 rounded-2xl p-4">
        <div className="flex justify-center gap-8">
          {[
            { val: result.ping,   label: "Ping" },
            { val: result.jitter, label: "Jitter" },
          ].map(({ val, label }) => (
            <div key={label} className="text-center">
              <p className={`text-4xl font-black tabular-nums transition-colors ${
                phase === "ping" ? "text-violet-600" : "text-zinc-800"
              }`}>{val ?? "—"}</p>
              <p className="text-[10px] text-zinc-400 mt-0.5 uppercase tracking-widest">ms · {label}</p>
            </div>
          ))}
        </div>
        {pingQuality && (
          <div className="mt-2 flex justify-center">
            <span className={`text-xs px-3 py-0.5 rounded-full font-medium ${pingQuality.cls}`}>
              {pingQuality.label}
            </span>
          </div>
        )}
      </div>

      {/* Gauges */}
      <div className="grid grid-cols-2 gap-3">
        {[
          { key: "download", val: result.download, max: dlMax, color: "#2563eb", label: "Download" },
          { key: "upload",   val: result.upload,   max: ulMax, color: "#16a34a", label: "Upload" },
        ].map(({ key, val, max, color, label }) => (
          <div key={key} className={`rounded-2xl p-2 transition-all ${
            phase === key ? "bg-zinc-100 ring-1 ring-zinc-300" : "bg-zinc-50"
          }`}>
            <Gauge value={val} max={max} label={label} color={color} active={phase===key}/>
          </div>
        ))}
      </div>

      {/* Progress */}
      {isRunning && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className={`w-2 h-2 rounded-full shrink-0 animate-pulse ${phaseColor[phase]}`}/>
              <span className="text-xs font-medium text-zinc-600 truncate">{phaseLabel[phase]}</span>
            </div>
            {liveSpeed != null && (
              <span className="text-xs font-bold tabular-nums text-zinc-700 shrink-0">
                {liveSpeed >= 1000 ? `${(liveSpeed/1000).toFixed(2)} Gbps` : `${liveSpeed} Mbps`}
                <span className="text-zinc-400 font-normal">
                  {" / "}{(liveSpeed/8).toFixed(liveSpeed>=100?1:2)} MB/s
                </span>
              </span>
            )}
          </div>
          <div className="h-1.5 bg-zinc-100 rounded-full overflow-hidden">
            <div className={`h-full rounded-full transition-all duration-200 ${phaseColor[phase]}`}
              style={{ width: `${progress}%` }}/>
          </div>
        </div>
      )}

      {/* Phase chips */}
      {isRunning && (
        <div className="flex justify-center gap-2">
          {(["ping","download","upload"] as Phase[]).map(p => (
            <div key={p} className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${
              phase === p ? `${phaseColor[p]} text-white` :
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
            {[
              { val: result.download, label: "Download ↓", color: "text-blue-600" },
              { val: result.upload,   label: "Upload ↑",   color: "text-emerald-600" },
            ].map(({ val, label, color }) => (
              <div key={label}>
                <p className={`text-lg font-bold ${color}`}>
                  {val != null && val >= 1000 ? `${(val/1000).toFixed(2)}` : val}
                  <span className="text-xs font-normal text-zinc-400 ml-1">
                    {val != null && val >= 1000 ? "Gbps" : "Mbps"}
                  </span>
                </p>
                <p className="text-xs text-zinc-400">{val ? (val/8).toFixed(val>=100?1:2) : "—"} MB/s</p>
                <p className="text-[10px] text-zinc-400">{label}</p>
              </div>
            ))}
          </div>
          <div className="border-t border-zinc-200 pt-2 text-center">
            <p className="text-xs text-zinc-400">Ping {result.ping}ms · Jitter {result.jitter}ms</p>
          </div>
        </div>
      )}

      {/* Button */}
      <button onClick={isRunning ? stop : runTest}
        className={`w-full py-4 rounded-2xl text-sm font-semibold transition-all active:scale-[0.98] ${
          isRunning ? "bg-red-500 hover:bg-red-600 text-white shadow-sm" :
          "bg-zinc-800 hover:bg-zinc-700 text-white shadow-md"
        }`}>
        {isRunning ? "⏹ Stop" : phase === "done" ? "↺ Tes Ulang" : "▶ Mulai Speed Test"}
      </button>

      <p className="text-center text-xs text-zinc-300">
        {cdnName || "Cloudflare"} edge · 6 stream paralel · hingga Gbps
      </p>
    </div>
  );
}
