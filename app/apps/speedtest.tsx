"use client";
import { useState, useRef, useCallback } from "react";

type Phase = "idle" | "ping" | "download" | "upload" | "done";
interface Result { ping: number | null; jitter: number | null; download: number | null; upload: number | null; }
interface ServerInfo { ip?: string; loc?: string; }

// ─────────────────────────────────────────────────────────────────────────────
// Ookla Sampling Methodology (reverse-engineered from CIRA + academic papers):
//
//  1. Divide test into 20 time slices
//  2. Discard bottom 30% (slow-start, TCP ramp-up)
//  3. Discard top 10% (burst spikes)
//  4. Average the middle 60% → this is the reported speed
//
// Server selection: closest latency (like Ookla)
// Upload: many parallel streams to overcome TCP window/RTT product limitation
//   - With 180ms RTT to Railway, need 3+ streams × 2MB window each
//   - Formula: max_bw = window_size / RTT × n_streams
// ─────────────────────────────────────────────────────────────────────────────

const UPLOAD_URL = "/api/speedtest";
const CF_BASE    = "https://speed.cloudflare.com";

const SERVERS = [
  { name: "Cloudflare", pingFn: () => `${CF_BASE}/cdn-cgi/trace?t=${Date.now()}`, dlFn: (b:number) => `${CF_BASE}/__down?bytes=${b}&t=${Date.now()}`, infoUrl: `${CF_BASE}/meta` },
  { name: "Railway",    pingFn: () => `/api/speedtest?type=ping&t=${Date.now()}`,  dlFn: (b:number) => `/api/speedtest?type=download&size=${Math.min(b,10485760)}&t=${Date.now()}`, infoUrl: null },
];

// ─── Ookla-style sampler ─────────────────────────────────────────────────────
// Collects throughput samples every interval, then trims + averages
class OoklaSampler {
  private slices: number[] = [];
  private start  = 0;
  private bytes  = 0;
  private lastSliceTime = 0;
  private sliceInterval: number;

  constructor(durationMs: number, numSlices = 20) {
    this.sliceInterval = durationMs / numSlices;
  }

  begin() { this.start = this.lastSliceTime = performance.now(); }

  addBytes(n: number) {
    this.bytes += n;
    const now = performance.now();
    if (now - this.lastSliceTime >= this.sliceInterval) {
      const dt   = (now - this.lastSliceTime) / 1000;
      const mbps = (this.bytes * 8) / dt / 1e6;
      this.slices.push(mbps);
      this.bytes = 0;
      this.lastSliceTime = now;
    }
  }

  // Live speed using last 3 slices rolling average
  liveSpeed(): number {
    if (this.slices.length === 0) return 0;
    const recent = this.slices.slice(-3);
    return parseFloat((recent.reduce((a,b)=>a+b,0) / recent.length).toFixed(1));
  }

  // Final result: discard bottom 30% + top 10%, average the rest
  finalResult(): number {
    if (this.slices.length < 4) {
      // Fallback: simple average
      return parseFloat((this.slices.reduce((a,b)=>a+b,0) / this.slices.length).toFixed(2));
    }
    const sorted = [...this.slices].sort((a,b) => a-b);
    const n      = sorted.length;
    const lo     = Math.floor(n * 0.30); // discard bottom 30%
    const hi     = Math.ceil(n * 0.90);  // keep up to 90%
    const kept   = sorted.slice(lo, hi);
    return parseFloat((kept.reduce((a,b)=>a+b,0) / kept.length).toFixed(2));
  }
}

// ─── Gauge ────────────────────────────────────────────────────────────────────
function Gauge({ value, max, label, color, active }: {
  value: number | null; max: number; label: string; color: string; active: boolean;
}) {
  const pct = value != null ? Math.min(value / max, 1) : 0;
  const angle = pct * 180;
  const R = 66; const cx = 86; const cy = 86;
  const toXY = (d: number) => ({ x: cx + R*Math.cos((d-180)*Math.PI/180), y: cy + R*Math.sin((d-180)*Math.PI/180) });
  const s = toXY(0); const e = toXY(angle);
  const isGbps = (value ?? 0) >= 1000;
  const disp = value == null ? "—" : isGbps ? `${(value/1000).toFixed(2)}` : (value >= 100 ? `${Math.round(value)}` : value.toFixed(1));

  return (
    <div className="flex flex-col items-center">
      <svg width="172" height="100" viewBox="0 0 172 100">
        <defs>
          <linearGradient id={`gl${label}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={color} stopOpacity="0.3"/>
            <stop offset="100%" stopColor={color}/>
          </linearGradient>
        </defs>
        <path d={`M ${cx-R} ${cy} A ${R} ${R} 0 0 1 ${cx+R} ${cy}`} fill="none" stroke="#eaeaec" strokeWidth="11" strokeLinecap="round"/>
        {pct > 0 && <path d={`M ${s.x} ${s.y} A ${R} ${R} 0 ${angle>180?1:0} 1 ${e.x} ${e.y}`} fill="none" stroke={`url(#gl${label})`} strokeWidth="11" strokeLinecap="round" style={{transition:"all 0.3s ease"}}/>}
        {pct > 0 && <circle cx={e.x} cy={e.y} r="5" fill={color} style={{transition:"all 0.3s ease"}}/>}
        <text x={cx-R-2} y={cy+14} textAnchor="middle" fontSize="8" fill="#d4d4d8">0</text>
        <text x={cx+R+2} y={cy+14} textAnchor="middle" fontSize="8" fill="#d4d4d8">{max>=1000?`${max/1000}G`:`${max}`}</text>
        <text x={cx} y={cy-14} textAnchor="middle" fontSize="24" fontWeight="800" fill="#18181b">{disp}</text>
        <text x={cx} y={cy+3}  textAnchor="middle" fontSize="10" fill="#a1a1aa">{isGbps?"Gbps":"Mbps"}</text>
        <text x={cx} y={cy+18} textAnchor="middle" fontSize="11" fontWeight="600" fill={active ? color : "#d4d4d8"}>
          {value != null ? `${(value/8).toFixed(value>=100?1:2)} MB/s` : ""}
        </text>
      </svg>
      <p className="text-[10px] font-bold tracking-[0.15em] text-zinc-400 uppercase">{label}</p>
    </div>
  );
}

// ─── Server probe ─────────────────────────────────────────────────────────────
async function probeServer() {
  for (const s of SERVERS) {
    try {
      const r = await fetch(s.pingFn(), { cache:"no-store", signal: AbortSignal.timeout(2500) });
      if (r.ok) return s;
    } catch {}
  }
  return SERVERS[1];
}

// ─── Ping ─────────────────────────────────────────────────────────────────────
async function runPing(pingFn: ()=>string) {
  for (let i=0;i<2;i++) { try{await fetch(pingFn(),{cache:"no-store",signal:AbortSignal.timeout(2000)})}catch{} }
  const s: number[] = [];
  for (let i=0;i<14;i++) {
    const t0 = performance.now();
    try{await fetch(pingFn(),{cache:"no-store",signal:AbortSignal.timeout(2000)})}catch{}
    s.push(performance.now()-t0);
    await new Promise(r=>setTimeout(r,30));
  }
  s.sort((a,b)=>a-b);
  const best = s.slice(0, Math.ceil(s.length*0.75));
  const avg  = best.reduce((a,b)=>a+b,0)/best.length;
  const j    = Math.sqrt(best.reduce((s,v)=>s+(v-avg)**2,0)/best.length);
  return { ping: Math.round(avg), jitter: Math.round(j) };
}

// ─── Download (ReadableStream + Ookla sampler) ────────────────────────────────
async function runDownload(
  dlFn: (b:number)=>string,
  onLive: (v:number)=>void,
  onPct:  (v:number)=>void,
  abort:  ()=>boolean,
): Promise<number> {
  const DURATION = 15000;
  const PARALLEL = 6;
  const CHUNK    = 25 * 1024 * 1024;
  const sampler  = new OoklaSampler(DURATION, 20);

  const start = performance.now();
  sampler.begin();
  let lastUI = start;

  const stream = async () => {
    while (!abort() && performance.now()-start < DURATION) {
      const res = await fetch(dlFn(CHUNK), { cache:"no-store", signal: AbortSignal.timeout(30000) });
      const reader = res.body!.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done || abort()) break;
        sampler.addBytes(value.length);
        const now = performance.now();
        if (now-lastUI > 150) {
          lastUI = now;
          onLive(sampler.liveSpeed());
          onPct(Math.min(((now-start)/DURATION)*100, 98));
        }
      }
    }
  };

  await Promise.all(Array.from({length:PARALLEL}, ()=>stream().catch(()=>{})));
  return sampler.finalResult();
}

// ─── Upload (XHR + Ookla sampler) ────────────────────────────────────────────
// Key insight from TCP window analysis:
//   max_bw = window_size / RTT
//   Railway RTT ~180ms → need 3-4 streams × large chunks to saturate 100Mbps
async function runUpload(
  onLive: (v:number)=>void,
  onPct:  (v:number)=>void,
  abort:  ()=>boolean,
): Promise<number> {
  const DURATION  = 15000;
  const PARALLEL  = 6;    // more streams = overcome TCP window/RTT product
  const CHUNK     = 4 * 1024 * 1024;
  const sampler   = new OoklaSampler(DURATION, 20);

  // Build incompressible buffer once
  const buf = new Uint8Array(CHUNK);
  for (let i=0;i<CHUNK;i++) buf[i] = ((i*1664525+1013904223)>>>0)^0xA5;

  const start = performance.now();
  sampler.begin();
  let lastUI = start;

  const stream = (): Promise<void> => new Promise((resolve) => {
    const loop = () => {
      if (abort() || performance.now()-start >= DURATION) return resolve();

      const xhr  = new XMLHttpRequest();
      const t0   = performance.now();
      let prevLoaded = 0;

      xhr.open("POST", UPLOAD_URL, true);
      xhr.setRequestHeader("Content-Type", "application/octet-stream");
      xhr.timeout = 25000;

      xhr.upload.onprogress = (e) => {
        if (!e.lengthComputable) return;
        const delta = e.loaded - prevLoaded;
        prevLoaded  = e.loaded;
        if (delta > 0) {
          sampler.addBytes(delta);
          const now = performance.now();
          if (now-lastUI > 150) {
            lastUI = now;
            const live = sampler.liveSpeed();
            if (live > 0) onLive(live);
            onPct(Math.min(((now-start)/DURATION)*100, 98));
          }
        }
      };

      xhr.onload = xhr.onerror = xhr.ontimeout = loop;
      xhr.send(buf);
    };
    loop();
  });

  await Promise.all(Array.from({length:PARALLEL}, ()=>stream()));
  return sampler.finalResult();
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function SpeedTest() {
  const [phase, setPhase]         = useState<Phase>("idle");
  const [result, setResult]       = useState<Result>({ ping:null, jitter:null, download:null, upload:null });
  const [progress, setProgress]   = useState(0);
  const [liveSpeed, setLiveSpeed] = useState<number|null>(null);
  const [serverInfo, setServerInfo] = useState<ServerInfo>({});
  const [cdnName, setCdnName]     = useState("");
  const [sliceInfo, setSliceInfo] = useState("");
  const abortRef = useRef(false);

  const dlMax = (result.download??0)>500?1000:(result.download??0)>200?500:300;
  const ulMax = (result.upload??0)>500?1000:(result.upload??0)>200?500:300;

  const stop = () => { abortRef.current=true; setPhase("idle"); setProgress(0); setLiveSpeed(null); };

  const runTest = useCallback(async () => {
    abortRef.current = false;
    setResult({ping:null,jitter:null,download:null,upload:null});
    setLiveSpeed(null); setSliceInfo(""); setServerInfo({}); setCdnName("");

    try {
      const srv = await probeServer();
      setCdnName(srv.name);
      if (srv.infoUrl) fetch(srv.infoUrl).then(r=>r.json()).then((d:ServerInfo)=>setServerInfo(d)).catch(()=>{});

      setPhase("ping"); setProgress(0);
      setSliceInfo("14 sampel, buang 25% outlier");
      const { ping, jitter } = await runPing(srv.pingFn);
      setResult(prev=>({...prev,ping,jitter}));
      if (abortRef.current) return;

      setPhase("download"); setProgress(0); setLiveSpeed(null);
      setSliceInfo("20 slice, buang 30% bawah + 10% atas");
      const download = await runDownload(srv.dlFn, setLiveSpeed, setProgress, ()=>abortRef.current);
      setResult(prev=>({...prev,download}));
      if (abortRef.current) return;

      setPhase("upload"); setProgress(0); setLiveSpeed(null);
      setSliceInfo("6 stream × 4MB, sampling Ookla-style");
      const upload = await runUpload(setLiveSpeed, setProgress, ()=>abortRef.current);
      setResult(prev=>({...prev,upload}));

      setPhase("done"); setProgress(100); setLiveSpeed(null);
      setSliceInfo("Ookla-style sampling: trim 30%↓ + 10%↑");
    } catch { setPhase("idle"); }
  }, []);

  const isRunning = phase!=="idle" && phase!=="done";
  const META: Record<Phase,{label:string;bar:string}> = {
    idle:     {label:"",bar:""},
    ping:     {label:"Ping & Jitter",  bar:"bg-violet-500"},
    download: {label:"Download",       bar:"bg-blue-500"},
    upload:   {label:"Upload",         bar:"bg-emerald-500"},
    done:     {label:"Selesai ✓",      bar:"bg-emerald-500"},
  };
  const m = META[phase];

  const pq = result.ping==null ? null
    : result.ping<20  ? {l:"Excellent",c:"bg-emerald-100 text-emerald-700"}
    : result.ping<50  ? {l:"Baik",c:"bg-green-100 text-green-700"}
    : result.ping<100 ? {l:"Normal",c:"bg-yellow-100 text-yellow-700"}
    : {l:"Tinggi",c:"bg-red-100 text-red-700"};

  return (
    <div className="max-w-sm mx-auto p-4 space-y-4">

      {/* Server badge */}
      {cdnName && (
        <div className="bg-zinc-50 rounded-xl px-3 py-2 flex items-center gap-2 text-xs text-zinc-500">
          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"/>
          <span className="font-medium">{cdnName}</span>
          {serverInfo.ip  && <span className="text-zinc-400">· {serverInfo.ip}</span>}
          {serverInfo.loc && <span className="text-zinc-400">· {serverInfo.loc}</span>}
          <span className="ml-auto text-zinc-300 text-[10px]">
            {phase==="upload" ? "↑ Railway" : `↓ ${cdnName}`}
          </span>
        </div>
      )}

      {/* Ping / Jitter */}
      <div className="bg-zinc-50 rounded-2xl p-4">
        <div className="flex justify-center gap-8">
          {[{v:result.ping,l:"Ping"},{v:result.jitter,l:"Jitter"}].map(({v,l})=>(
            <div key={l} className="text-center">
              <p className={`text-4xl font-black tabular-nums ${phase==="ping"?"text-violet-600":"text-zinc-800"}`}>{v??"—"}</p>
              <p className="text-[10px] text-zinc-400 mt-0.5 uppercase tracking-widest">ms · {l}</p>
            </div>
          ))}
        </div>
        {pq && <div className="mt-2 flex justify-center"><span className={`text-xs px-3 py-0.5 rounded-full font-medium ${pq.c}`}>{pq.l}</span></div>}
      </div>

      {/* Gauges */}
      <div className="grid grid-cols-2 gap-3">
        {[
          {k:"download",v:result.download,max:dlMax,color:"#2563eb"},
          {k:"upload",  v:result.upload,  max:ulMax,color:"#16a34a"},
        ].map(({k,v,max,color})=>(
          <div key={k} className={`rounded-2xl p-2 transition-all ${phase===k?"bg-zinc-100 ring-1 ring-zinc-200":"bg-zinc-50"}`}>
            <Gauge value={v} max={max} label={k.charAt(0).toUpperCase()+k.slice(1)} color={color} active={phase===k}/>
          </div>
        ))}
      </div>

      {/* Progress */}
      {isRunning && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className={`w-2 h-2 rounded-full shrink-0 animate-pulse ${m.bar}`}/>
              <span className="text-xs font-medium text-zinc-600 truncate">{m.label}</span>
            </div>
            {liveSpeed!=null && (
              <span className="text-xs font-bold tabular-nums text-zinc-700 shrink-0">
                {liveSpeed>=1000?`${(liveSpeed/1000).toFixed(2)} Gbps`:`${liveSpeed} Mbps`}
                <span className="text-zinc-400 font-normal"> / {(liveSpeed/8).toFixed(liveSpeed>=100?1:2)} MB/s</span>
              </span>
            )}
          </div>
          <div className="h-1.5 bg-zinc-100 rounded-full overflow-hidden">
            <div className={`h-full rounded-full transition-all duration-300 ${m.bar}`} style={{width:`${progress}%`}}/>
          </div>
          {sliceInfo && <p className="text-[10px] text-zinc-400 text-center">{sliceInfo}</p>}
        </div>
      )}

      {/* Phase chips */}
      {isRunning && (
        <div className="flex justify-center gap-2">
          {(["ping","download","upload"] as Phase[]).map(p=>(
            <div key={p} className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${
              phase===p ? `${META[p].bar} text-white` :
              result[p as keyof Result]!=null ? "bg-emerald-100 text-emerald-700" :
              "bg-zinc-100 text-zinc-400"
            }`}>
              {result[p as keyof Result]!=null && phase!==p ? "✓ " : ""}{p}
            </div>
          ))}
        </div>
      )}

      {/* Summary */}
      {phase==="done" && (
        <div className="bg-zinc-50 rounded-2xl px-4 py-3 space-y-2">
          <div className="grid grid-cols-2 gap-3 text-center">
            {[
              {v:result.download,l:"Download ↓",c:"text-blue-600"},
              {v:result.upload,  l:"Upload ↑",  c:"text-emerald-600"},
            ].map(({v,l,c})=>(
              <div key={l}>
                <p className={`text-xl font-bold ${c}`}>
                  {v!=null&&v>=1000?`${(v/1000).toFixed(2)}`:v}
                  <span className="text-xs font-normal text-zinc-400 ml-1">{v!=null&&v>=1000?"Gbps":"Mbps"}</span>
                </p>
                <p className="text-xs text-zinc-400">{v?(v/8).toFixed(v>=100?1:2):"—"} MB/s</p>
                <p className="text-[10px] text-zinc-400">{l}</p>
              </div>
            ))}
          </div>
          <div className="border-t border-zinc-200 pt-2 space-y-1 text-center">
            <p className="text-xs text-zinc-400">Ping {result.ping}ms · Jitter {result.jitter}ms</p>
            <p className="text-[10px] text-zinc-300">Ookla-style: trim 30%↓ 10%↑ · {cdnName} ↓ · Railway ↑</p>
          </div>
        </div>
      )}

      <button onClick={isRunning?stop:runTest}
        className={`w-full py-4 rounded-2xl text-sm font-semibold transition-all active:scale-[0.98] shadow-sm ${
          isRunning?"bg-red-500 hover:bg-red-600 text-white":"bg-zinc-800 hover:bg-zinc-700 text-white"
        }`}>
        {isRunning?"⏹ Stop":phase==="done"?"↺ Tes Ulang":"▶ Mulai Speed Test"}
      </button>

      <p className="text-center text-xs text-zinc-300">
        Ookla sampling · 6 stream · 20 slice · trim 30/10%
      </p>
    </div>
  );
}
