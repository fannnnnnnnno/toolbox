"use client";
import { useState, useRef, useCallback } from "react";

type Phase = "idle" | "ping" | "download" | "upload" | "done";
interface Result { ping: number | null; jitter: number | null; download: number | null; upload: number | null; }
interface ServerInfo { ip?: string; loc?: string; }

// ─────────────────────────────────────────────────────────────────────────────
// Strategy (based on LibreSpeed + ThousandEyes methodology):
//
// Download: Cloudflare edge (SG/JKT PoP) via ReadableStream byte counting
//           → measures bytes as they arrive, not after full buffer
//           → grace period: first 2s ignored (TCP slow-start)
//
// Upload:   Our Railway server with XHR upload.onprogress
//           → grace period: first 3s ignored (TCP slow-start + buffers fill)
//           → sustained window: measure only stable phase
//           → multiple parallel streams to saturate asymmetric uplink
//
// Ping:     Cloudflare edge, 14 samples, drop top 25%, use Performance API
// ─────────────────────────────────────────────────────────────────────────────

const UPLOAD_URL = "/api/speedtest"; // Railway (CORS controlled)
const CF_BASE    = "https://speed.cloudflare.com";

const CDN_LIST = [
  { name: "Cloudflare", pingUrl: () => `${CF_BASE}/cdn-cgi/trace?t=${Date.now()}`, dlUrl: (b:number)=>`${CF_BASE}/__down?bytes=${b}&t=${Date.now()}`, infoUrl: `${CF_BASE}/meta` },
  { name: "Railway",    pingUrl: () => `/api/speedtest?type=ping&t=${Date.now()}`,  dlUrl: (b:number)=>`/api/speedtest?type=download&size=${Math.min(b,10485760)}&t=${Date.now()}`, infoUrl: null },
];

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
  const isGbps = value != null && value >= 1000;
  const dispVal = value == null ? "—" : isGbps ? `${(value/1000).toFixed(2)}` : value >= 100 ? `${Math.round(value)}` : value.toFixed(1);

  return (
    <div className="flex flex-col items-center">
      <svg width="172" height="100" viewBox="0 0 172 100">
        <defs>
          <linearGradient id={`g${label}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={color} stopOpacity="0.35"/>
            <stop offset="100%" stopColor={color}/>
          </linearGradient>
        </defs>
        <path d={`M ${cx-R} ${cy} A ${R} ${R} 0 0 1 ${cx+R} ${cy}`}
          fill="none" stroke="#eaeaec" strokeWidth="11" strokeLinecap="round"/>
        {pct > 0 && (
          <path d={`M ${s.x} ${s.y} A ${R} ${R} 0 ${angle>180?1:0} 1 ${e.x} ${e.y}`}
            fill="none" stroke={`url(#g${label})`} strokeWidth="11" strokeLinecap="round"
            style={{ transition: "all 0.3s ease" }}/>
        )}
        {pct > 0 && (
          <circle cx={e.x} cy={e.y} r="5" fill={color}
            style={{ transition: "all 0.3s ease" }}/>
        )}
        <text x={cx-R-2} y={cy+14} textAnchor="middle" fontSize="8" fill="#d4d4d8">0</text>
        <text x={cx+R+2} y={cy+14} textAnchor="middle" fontSize="8" fill="#d4d4d8">{max>=1000?`${max/1000}G`:`${max}`}</text>
        <text x={cx} y={cy-14} textAnchor="middle" fontSize="24" fontWeight="800" fill="#18181b">{dispVal}</text>
        <text x={cx} y={cy+3}  textAnchor="middle" fontSize="10" fill="#a1a1aa">{isGbps ? "Gbps" : "Mbps"}</text>
        <text x={cx} y={cy+18} textAnchor="middle" fontSize="11" fontWeight="600" fill={active ? color : "#d4d4d8"}>
          {value != null ? `${(value/8).toFixed(value>=100?1:2)} MB/s` : ""}
        </text>
      </svg>
      <p className="text-[10px] font-bold tracking-[0.15em] text-zinc-400 uppercase">{label}</p>
    </div>
  );
}

// ─── Probe best CDN ────────────────────────────────────────────────────────────
async function probeCDN() {
  for (const cdn of CDN_LIST) {
    try {
      const r = await fetch(cdn.pingUrl(), { cache:"no-store", signal: AbortSignal.timeout(2500) });
      if (r.ok) return cdn;
    } catch {}
  }
  return CDN_LIST[1];
}

// ─── Ping (Performance API for accuracy) ─────────────────────────────────────
async function runPing(pingUrl: () => string): Promise<{ ping: number; jitter: number }> {
  for (let i=0;i<2;i++) { try { await fetch(pingUrl(), { cache:"no-store", signal:AbortSignal.timeout(2000) }); } catch {} }
  const samples: number[] = [];
  for (let i = 0; i < 14; i++) {
    const t0 = performance.now();
    try { await fetch(pingUrl(), { cache:"no-store", signal:AbortSignal.timeout(2000) }); } catch {}
    samples.push(performance.now() - t0);
    await new Promise(r => setTimeout(r, 30));
  }
  samples.sort((a,b) => a-b);
  const best = samples.slice(0, Math.ceil(samples.length * 0.75));
  const avg  = best.reduce((a,b)=>a+b,0) / best.length;
  const j    = Math.sqrt(best.reduce((s,v)=>s+(v-avg)**2,0) / best.length);
  return { ping: Math.round(avg), jitter: Math.round(j) };
}

// ─── Download (ReadableStream + grace period) ─────────────────────────────────
async function runDownload(
  dlUrl: (b:number) => string,
  onLive: (mbps:number) => void,
  onPct:  (p:number) => void,
  onGrace:(remaining:number) => void,
  abort:  ()=>boolean,
): Promise<number> {
  const DURATION     = 15000;
  const GRACE_MS     = 2000; // ignore first 2s (TCP slow-start)
  const PARALLEL     = 6;
  const CHUNK        = 25 * 1024 * 1024;

  const start = performance.now();
  let measureBytes = 0; // only bytes after grace period
  let measureStart = 0;
  const window: { b:number; t:number }[] = [];
  let lastUI = start;
  let graceOver = false;

  const streamOne = async () => {
    while (!abort() && performance.now() - start < DURATION) {
      const res = await fetch(dlUrl(CHUNK), { cache:"no-store", signal: AbortSignal.timeout(30000) });
      const reader = res.body!.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done || abort()) break;
        const now     = performance.now();
        const elapsed = now - start;

        // Grace period countdown
        if (!graceOver) {
          const remaining = GRACE_MS - elapsed;
          if (remaining > 0) { onGrace(Math.ceil(remaining/1000)); continue; }
          graceOver    = true;
          measureStart = now;
          onGrace(0);
        }

        measureBytes += value.length;
        window.push({ b: value.length, t: now });
        // 3s rolling window
        while (window.length > 1 && window[0].t < now - 3000) window.shift();

        if (now - lastUI > 150) {
          lastUI = now;
          const wb = window.reduce((s,e)=>s+e.b,0);
          const wt = (now - window[0].t) / 1000;
          if (wt > 0.2) onLive(parseFloat(((wb*8)/wt/1e6).toFixed(1)));
          onPct(Math.min(((elapsed - GRACE_MS) / (DURATION - GRACE_MS)) * 100, 98));
        }
      }
    }
  };

  await Promise.all(Array.from({ length: PARALLEL }, () => streamOne().catch(()=>{})));
  const measuredSecs = (performance.now() - measureStart) / 1000;
  return measuredSecs > 1 ? parseFloat(((measureBytes*8)/measuredSecs/1e6).toFixed(2)) : 0;
}

// ─── Upload (XHR onprogress + grace period + sustained window) ────────────────
async function runUpload(
  onLive: (mbps:number) => void,
  onPct:  (p:number) => void,
  onGrace:(remaining:number) => void,
  abort:  ()=>boolean,
): Promise<number> {
  const DURATION  = 15000;
  const GRACE_MS  = 3000;  // 3s grace — upload TCP slow-start is slower than download
  const PARALLEL  = 4;
  const CHUNK     = 4 * 1024 * 1024; // 4MB — smaller = more accurate windowing

  // Build incompressible buffer once
  const buf = new Uint8Array(CHUNK);
  for (let i = 0; i < CHUNK; i++) buf[i] = ((i * 1664525 + 1013904223) >>> 0) ^ 0xA5;

  const start  = performance.now();
  let measureBytes = 0;
  let measureStart = 0;
  let graceOver    = false;
  const window: { b:number; t:number }[] = [];
  let lastUI = start;

  // Track grace period in a shared mutable ref
  const state = { graceOver: false, measureStart: 0, measureBytes: 0 };

  const streamOne = (): Promise<void> => new Promise((resolve) => {
    let reqsDone = 0;

    const sendNext = () => {
      if (abort() || performance.now() - start >= DURATION) return resolve();

      const xhr     = new XMLHttpRequest();
      const t0      = performance.now();
      let lastLoaded = 0;

      xhr.open("POST", UPLOAD_URL, true);
      xhr.setRequestHeader("Content-Type", "application/octet-stream");
      xhr.timeout = 20000;

      // Key: onprogress fires as bytes leave the OS send buffer
      xhr.upload.onprogress = (e) => {
        if (!e.lengthComputable) return;
        const now     = performance.now();
        const elapsed = now - start;
        const delta   = e.loaded - lastLoaded;
        lastLoaded    = e.loaded;

        if (!state.graceOver) {
          const rem = GRACE_MS - elapsed;
          if (rem > 0) { onGrace(Math.ceil(rem/1000)); return; }
          state.graceOver    = true;
          state.measureStart = now;
          onGrace(0);
        }

        if (delta > 0) {
          state.measureBytes += delta;
          window.push({ b: delta, t: now });
          while (window.length > 1 && window[0].t < now - 3000) window.shift();
        }

        if (now - lastUI > 150) {
          lastUI = now;
          const wb = window.reduce((s,e)=>s+e.b,0);
          const wt = (now - window[0].t) / 1000;
          if (wt > 0.2) onLive(parseFloat(((wb*8)/wt/1e6).toFixed(1)));
          const measElapsed = now - start - GRACE_MS;
          onPct(Math.min((measElapsed / (DURATION - GRACE_MS)) * 100, 98));
        }
      };

      xhr.onload = xhr.onerror = xhr.ontimeout = () => {
        reqsDone++;
        sendNext();
      };

      xhr.send(buf);
    };

    sendNext();
  });

  await Promise.all(Array.from({ length: PARALLEL }, () => streamOne()));

  const measuredSecs = (performance.now() - state.measureStart) / 1000;
  return measuredSecs > 1 ? parseFloat(((state.measureBytes*8)/measuredSecs/1e6).toFixed(2)) : 0;
}

// ─── Component ─────────────────────────────────────────────────────────────────
export default function SpeedTest() {
  const [phase, setPhase]         = useState<Phase>("idle");
  const [result, setResult]       = useState<Result>({ ping:null, jitter:null, download:null, upload:null });
  const [progress, setProgress]   = useState(0);
  const [liveSpeed, setLiveSpeed] = useState<number | null>(null);
  const [graceLeft, setGraceLeft] = useState(0);
  const [serverInfo, setServerInfo] = useState<ServerInfo>({});
  const [cdnName, setCdnName]     = useState("");
  const abortRef = useRef(false);

  const dlMax = (result.download ?? 0) > 500 ? 1000 : (result.download ?? 0) > 200 ? 500 : 300;
  const ulMax = (result.upload   ?? 0) > 500 ? 1000 : (result.upload   ?? 0) > 200 ? 500 : 300;

  const stop = () => { abortRef.current = true; setPhase("idle"); setProgress(0); setLiveSpeed(null); setGraceLeft(0); };

  const runTest = useCallback(async () => {
    abortRef.current = false;
    setResult({ ping:null, jitter:null, download:null, upload:null });
    setLiveSpeed(null); setGraceLeft(0); setServerInfo({}); setCdnName("");

    try {
      const cdn = await probeCDN();
      setCdnName(cdn.name);
      if (cdn.infoUrl) fetch(cdn.infoUrl).then(r=>r.json()).then((d:ServerInfo)=>setServerInfo(d)).catch(()=>{});

      setPhase("ping"); setProgress(0);
      const { ping, jitter } = await runPing(cdn.pingUrl);
      setResult(prev => ({ ...prev, ping, jitter }));
      if (abortRef.current) return;

      setPhase("download"); setProgress(0); setLiveSpeed(null); setGraceLeft(0);
      const download = await runDownload(cdn.dlUrl, setLiveSpeed, setProgress, setGraceLeft, () => abortRef.current);
      setResult(prev => ({ ...prev, download }));
      if (abortRef.current) return;

      setPhase("upload"); setProgress(0); setLiveSpeed(null); setGraceLeft(0);
      const upload = await runUpload(setLiveSpeed, setProgress, setGraceLeft, () => abortRef.current);
      setResult(prev => ({ ...prev, upload }));

      setPhase("done"); setProgress(100); setLiveSpeed(null); setGraceLeft(0);
    } catch { setPhase("idle"); }
  }, []);

  const isRunning  = phase !== "idle" && phase !== "done";
  const inGrace    = graceLeft > 0;

  const phaseMeta: Record<Phase, { label:string; color:string; barColor:string }> = {
    idle:     { label: "",               color: "",              barColor: "" },
    ping:     { label: "Ping & Jitter",  color: "text-violet-600", barColor: "bg-violet-500" },
    download: { label: "Download",       color: "text-blue-600",   barColor: "bg-blue-500" },
    upload:   { label: "Upload",         color: "text-emerald-600",barColor: "bg-emerald-500" },
    done:     { label: "Selesai ✓",      color: "text-emerald-600",barColor: "bg-emerald-500" },
  };
  const pm = phaseMeta[phase];

  const pingQuality = result.ping == null ? null
    : result.ping < 20  ? { label:"Excellent", cls:"bg-emerald-100 text-emerald-700" }
    : result.ping < 50  ? { label:"Baik",      cls:"bg-green-100 text-green-700" }
    : result.ping < 100 ? { label:"Normal",    cls:"bg-yellow-100 text-yellow-700" }
    :                     { label:"Tinggi",    cls:"bg-red-100 text-red-700" };

  return (
    <div className="max-w-sm mx-auto p-4 space-y-4">

      {/* Server badge */}
      {cdnName && (
        <div className="bg-zinc-50 rounded-xl px-3 py-2 flex items-center gap-2 text-xs text-zinc-500">
          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 animate-pulse"/>
          <span className="font-medium">{cdnName}</span>
          {serverInfo.ip  && <span className="text-zinc-400">· {serverInfo.ip}</span>}
          {serverInfo.loc && <span className="text-zinc-400">· {serverInfo.loc}</span>}
          <span className="ml-auto text-zinc-300 text-[10px]">
            {phase === "upload" ? "Upload → Railway" : `Download ← ${cdnName}`}
          </span>
        </div>
      )}

      {/* Ping / Jitter */}
      <div className="bg-zinc-50 rounded-2xl p-4">
        <div className="flex justify-center gap-8">
          {[{val:result.ping,label:"Ping"},{val:result.jitter,label:"Jitter"}].map(({val,label})=>(
            <div key={label} className="text-center">
              <p className={`text-4xl font-black tabular-nums transition-colors ${phase==="ping" ? "text-violet-600" : "text-zinc-800"}`}>
                {val ?? "—"}
              </p>
              <p className="text-[10px] text-zinc-400 mt-0.5 uppercase tracking-widest">ms · {label}</p>
            </div>
          ))}
        </div>
        {pingQuality && (
          <div className="mt-2 flex justify-center">
            <span className={`text-xs px-3 py-0.5 rounded-full font-medium ${pingQuality.cls}`}>{pingQuality.label}</span>
          </div>
        )}
      </div>

      {/* Gauges */}
      <div className="grid grid-cols-2 gap-3">
        {[
          { key:"download", val:result.download, max:dlMax, color:"#2563eb" },
          { key:"upload",   val:result.upload,   max:ulMax, color:"#16a34a" },
        ].map(({key,val,max,color})=>(
          <div key={key} className={`rounded-2xl p-2 transition-all ${phase===key?"bg-zinc-100 ring-1 ring-zinc-200":"bg-zinc-50"}`}>
            <Gauge value={val} max={max} label={key.charAt(0).toUpperCase()+key.slice(1)} color={color} active={phase===key}/>
          </div>
        ))}
      </div>

      {/* Progress + grace + live speed */}
      {isRunning && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className={`w-2 h-2 rounded-full shrink-0 ${inGrace ? "bg-amber-400 animate-pulse" : `${pm.barColor} animate-pulse`}`}/>
              <span className={`text-xs font-medium ${inGrace ? "text-amber-600" : "text-zinc-600"}`}>
                {inGrace ? `TCP Warmup... ${graceLeft}s` : pm.label}
              </span>
            </div>
            {!inGrace && liveSpeed != null && (
              <span className="text-xs font-bold tabular-nums text-zinc-700 shrink-0">
                {liveSpeed >= 1000 ? `${(liveSpeed/1000).toFixed(2)} Gbps` : `${liveSpeed} Mbps`}
                <span className="text-zinc-400 font-normal">
                  {" / "}{(liveSpeed/8).toFixed(liveSpeed>=100?1:2)} MB/s
                </span>
              </span>
            )}
          </div>
          <div className="h-1.5 bg-zinc-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${inGrace ? "bg-amber-300" : pm.barColor}`}
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {/* Phase chips */}
      {isRunning && (
        <div className="flex justify-center gap-2">
          {(["ping","download","upload"] as Phase[]).map(p => (
            <div key={p} className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${
              phase===p ? `${phaseMeta[p].barColor} text-white` :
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
              { val:result.download, label:"Download ↓", color:"text-blue-600" },
              { val:result.upload,   label:"Upload ↑",   color:"text-emerald-600" },
            ].map(({val,label,color})=>(
              <div key={label}>
                <p className={`text-xl font-bold ${color}`}>
                  {val!=null&&val>=1000 ? `${(val/1000).toFixed(2)}` : val}
                  <span className="text-xs font-normal text-zinc-400 ml-1">{val!=null&&val>=1000?"Gbps":"Mbps"}</span>
                </p>
                <p className="text-xs text-zinc-400">{val ? (val/8).toFixed(val>=100?1:2) : "—"} MB/s</p>
                <p className="text-[10px] text-zinc-400">{label}</p>
              </div>
            ))}
          </div>
          <div className="border-t border-zinc-200 pt-2 text-center space-y-0.5">
            <p className="text-xs text-zinc-400">Ping {result.ping}ms · Jitter {result.jitter}ms</p>
            <p className="text-[10px] text-zinc-300">↓ {cdnName} edge &nbsp;·&nbsp; ↑ Railway server</p>
          </div>
        </div>
      )}

      {/* Button */}
      <button onClick={isRunning ? stop : runTest}
        className={`w-full py-4 rounded-2xl text-sm font-semibold transition-all active:scale-[0.98] shadow-sm ${
          isRunning ? "bg-red-500 hover:bg-red-600 text-white" : "bg-zinc-800 hover:bg-zinc-700 text-white"
        }`}>
        {isRunning ? "⏹ Stop" : phase==="done" ? "↺ Tes Ulang" : "▶ Mulai Speed Test"}
      </button>

      <p className="text-center text-xs text-zinc-300">
        Grace: DL 2s · UL 3s · {PARALLEL_LABEL}
      </p>
    </div>
  );
}
const PARALLEL_LABEL = "6↓ / 4↑ parallel streams";
