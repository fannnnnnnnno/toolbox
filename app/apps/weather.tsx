"use client";

import { useState, useEffect, useCallback } from "react";

interface WeatherData {
  location: { city: string; district: string | null; country: string | null };
  current: {
    temp: number; feelsLike: number; humidity: number;
    wind: number; windDir: number; pressure: number;
    uvIndex: number; icon: string; label: string; code: number;
  };
  hourly: { time: string; temp: number; rain: number; icon: string }[];
  daily: {
    date: string; max: number; min: number;
    rain: number; sunrise: string; sunset: string;
    icon: string; label: string;
  }[];
}

function windDirLabel(deg: number): string {
  const dirs = ["U","TL","T","TG","S","BD","B","BL"];
  return dirs[Math.round(deg / 45) % 8];
}

function uvLabel(uv: number): { label: string; color: string } {
  if (uv <= 2)  return { label: "Rendah",       color: "text-emerald-400" };
  if (uv <= 5)  return { label: "Sedang",        color: "text-yellow-400" };
  if (uv <= 7)  return { label: "Tinggi",        color: "text-orange-400" };
  if (uv <= 10) return { label: "Sangat Tinggi", color: "text-red-400" };
  return               { label: "Ekstrem",       color: "text-purple-400" };
}

function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false });
}
function fmtDay(dateStr: string): string {
  const days = ["Min","Sen","Sel","Rab","Kam","Jum","Sab"];
  return days[new Date(dateStr + "T00:00:00").getDay()];
}
function fmtDate(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00");
  return `${d.getDate()}/${d.getMonth() + 1}`;
}

// Animated weather icon using SVG
function WeatherIcon({ code, size = 96 }: { code: number; size?: number }) {
  const s = size;
  const isRainy   = [51,53,55,61,63,65,80,81,82].includes(code);
  const isStormy  = [95,96,99].includes(code);
  const isCloudy  = [2,3,45,48].includes(code);
  const isPartly  = code === 1;
  const isSunny   = code === 0;
  const isSnowy   = [71,73,75].includes(code);
  const isDrizzle = [51,53,55].includes(code);

  if (isSunny || isPartly) return (
    <svg width={s} height={s} viewBox="0 0 100 100">
      <style>{`
        @keyframes spin-slow { from{transform-origin:50px 50px;transform:rotate(0deg)} to{transform-origin:50px 50px;transform:rotate(360deg)} }
        @keyframes pulse-sun { 0%,100%{opacity:1;r:18} 50%{opacity:0.85;r:20} }
        .sun-rays { animation: spin-slow 12s linear infinite; }
        .sun-core { animation: pulse-sun 3s ease-in-out infinite; }
      `}</style>
      <g className="sun-rays">
        {Array.from({length:8}).map((_,i)=>{
          const a=(i*45*Math.PI)/180;
          return <line key={i} x1={50+26*Math.cos(a)} y1={50+26*Math.sin(a)} x2={50+34*Math.cos(a)} y2={50+34*Math.sin(a)} stroke="#FCD34D" strokeWidth="3" strokeLinecap="round"/>
        })}
      </g>
      <circle cx="50" cy="50" r="18" fill="#FBBF24" className="sun-core"/>
      <circle cx="50" cy="50" r="14" fill="#FCD34D"/>
      {isPartly && <>
        <ellipse cx="62" cy="62" rx="20" ry="13" fill="#94A3B8"/>
        <ellipse cx="50" cy="60" rx="16" ry="12" fill="#CBD5E1"/>
        <ellipse cx="40" cy="63" rx="13" ry="10" fill="#E2E8F0"/>
      </>}
    </svg>
  );

  if (isCloudy) return (
    <svg width={s} height={s} viewBox="0 0 100 100">
      <style>{`
        @keyframes float-cloud { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-5px)} }
        .cloud { animation: float-cloud 4s ease-in-out infinite; }
      `}</style>
      <g className="cloud">
        <ellipse cx="60" cy="52" rx="28" ry="18" fill="#94A3B8"/>
        <ellipse cx="45" cy="55" rx="22" ry="16" fill="#CBD5E1"/>
        <ellipse cx="35" cy="57" rx="16" ry="13" fill="#E2E8F0"/>
        <ellipse cx="55" cy="42" rx="18" ry="14" fill="#B0BEC5"/>
      </g>
    </svg>
  );

  if (isRainy || isDrizzle) return (
    <svg width={s} height={s} viewBox="0 0 100 100">
      <style>{`
        @keyframes float-cloud { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-4px)} }
        @keyframes rain-drop { 0%{transform:translateY(-10px);opacity:0} 30%{opacity:1} 100%{transform:translateY(30px);opacity:0} }
        .cloud { animation: float-cloud 3s ease-in-out infinite; }
        .drop1{animation:rain-drop 1.2s ease-in infinite 0s}
        .drop2{animation:rain-drop 1.2s ease-in infinite 0.3s}
        .drop3{animation:rain-drop 1.2s ease-in infinite 0.6s}
        .drop4{animation:rain-drop 1.2s ease-in infinite 0.15s}
        .drop5{animation:rain-drop 1.2s ease-in infinite 0.45s}
      `}</style>
      <g className="cloud">
        <ellipse cx="55" cy="42" rx="25" ry="16" fill="#94A3B8"/>
        <ellipse cx="40" cy="46" rx="20" ry="14" fill="#CBD5E1"/>
        <ellipse cx="32" cy="48" rx="14" ry="11" fill="#E2E8F0"/>
        <ellipse cx="50" cy="35" rx="16" ry="12" fill="#B0BEC5"/>
      </g>
      <line x1="36" y1="62" x2="32" y2="75" stroke="#60A5FA" strokeWidth="2.5" strokeLinecap="round" className="drop1"/>
      <line x1="48" y1="62" x2="44" y2="75" stroke="#60A5FA" strokeWidth="2.5" strokeLinecap="round" className="drop2"/>
      <line x1="60" y1="62" x2="56" y2="75" stroke="#60A5FA" strokeWidth="2.5" strokeLinecap="round" className="drop3"/>
      <line x1="42" y1="68" x2="38" y2="81" stroke="#93C5FD" strokeWidth="2" strokeLinecap="round" className="drop4"/>
      <line x1="54" y1="68" x2="50" y2="81" stroke="#93C5FD" strokeWidth="2" strokeLinecap="round" className="drop5"/>
    </svg>
  );

  if (isStormy) return (
    <svg width={s} height={s} viewBox="0 0 100 100">
      <style>{`
        @keyframes float-cloud{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
        @keyframes lightning{0%,90%,100%{opacity:0}92%,96%{opacity:1}94%,98%{opacity:0.3}}
        @keyframes rain-drop{0%{transform:translateY(-10px);opacity:0}30%{opacity:1}100%{transform:translateY(28px);opacity:0}}
        .cloud{animation:float-cloud 2.5s ease-in-out infinite}
        .bolt{animation:lightning 2s ease-in-out infinite}
        .drop1{animation:rain-drop 1s ease-in infinite 0s}
        .drop2{animation:rain-drop 1s ease-in infinite 0.25s}
        .drop3{animation:rain-drop 1s ease-in infinite 0.5s}
      `}</style>
      <g className="cloud">
        <ellipse cx="55" cy="38" rx="26" ry="16" fill="#64748B"/>
        <ellipse cx="38" cy="43" rx="20" ry="14" fill="#94A3B8"/>
        <ellipse cx="30" cy="45" rx="14" ry="11" fill="#CBD5E1"/>
      </g>
      <polygon points="50,56 44,70 49,70 43,84 57,65 51,65" fill="#FCD34D" className="bolt"/>
      <line x1="34" y1="58" x2="30" y2="70" stroke="#60A5FA" strokeWidth="2" strokeLinecap="round" className="drop1"/>
      <line x1="62" y1="58" x2="58" y2="70" stroke="#60A5FA" strokeWidth="2" strokeLinecap="round" className="drop2"/>
      <line x1="70" y1="58" x2="66" y2="70" stroke="#93C5FD" strokeWidth="2" strokeLinecap="round" className="drop3"/>
    </svg>
  );

  if (isSnowy) return (
    <svg width={s} height={s} viewBox="0 0 100 100">
      <style>{`
        @keyframes float-cloud{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
        @keyframes snow{0%{transform:translateY(-8px) rotate(0deg);opacity:0}20%{opacity:1}100%{transform:translateY(28px) rotate(180deg);opacity:0}}
        .cloud{animation:float-cloud 4s ease-in-out infinite}
        .s1{animation:snow 2s ease-in infinite 0s}
        .s2{animation:snow 2s ease-in infinite 0.5s}
        .s3{animation:snow 2s ease-in infinite 1s}
      `}</style>
      <g className="cloud">
        <ellipse cx="55" cy="40" rx="25" ry="16" fill="#94A3B8"/>
        <ellipse cx="40" cy="44" rx="20" ry="14" fill="#CBD5E1"/>
        <ellipse cx="32" cy="46" rx="14" ry="11" fill="#E2E8F0"/>
      </g>
      <text x="36" y="72" fontSize="10" fill="#BFDBFE" className="s1">❄</text>
      <text x="48" y="72" fontSize="10" fill="#BFDBFE" className="s2">❄</text>
      <text x="60" y="72" fontSize="10" fill="#BFDBFE" className="s3">❄</text>
    </svg>
  );

  // fallback
  return <span style={{fontSize: s * 0.7}}>{["☀️","🌤️","⛅","☁️","🌫️","🌧️","⛈️","❄️"][Math.min(Math.floor(code/10),7)]}</span>;
}

export default function WeatherApp() {
  const [data, setData]       = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState("");
  const [tab, setTab]         = useState<"hourly" | "daily">("hourly");
  const [visible, setVisible] = useState(false);
  const [manualCoord, setManualCoord] = useState("");
  const [showManual, setShowManual]   = useState(false);

  const fetchWeather = useCallback(async (lat: number, lon: number) => {
    setLoading(true); setError(""); setVisible(false);
    try {
      const res  = await fetch(`/api/weather?lat=${lat}&lon=${lon}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal ambil cuaca");
      setData(json);
      setTimeout(() => setVisible(true), 50);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setLoading(false);
    }
  }, []);

  const requestLocation = useCallback(() => {
    setLoading(true); setError("");

    const isSecure = typeof window !== "undefined" &&
      (window.location.protocol === "https:" || window.location.hostname === "localhost");

    // On HTTP (local network access from phone), skip GPS → use IP directly
    if (!isSecure || !navigator.geolocation) {
      fetch("/api/geoip")
        .then(r => r.json())
        .then(data => {
          if (data.error) throw new Error(data.error);
          return fetchWeather(data.lat, data.lon);
        })
        .catch(() => { setError("Gagal deteksi lokasi."); setLoading(false); });
      return;
    }

    // HTTPS: try GPS first, fallback to IP after 5s
    let settled = false;
    const tryIp = () => {
      fetch("/api/geoip")
        .then(r => r.json())
        .then(data => { if (!data.error) return fetchWeather(data.lat, data.lon); })
        .catch(() => { setError("Gagal deteksi lokasi."); setLoading(false); });
    };

    const timer = setTimeout(() => { if (!settled) { settled = true; tryIp(); } }, 5000);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (settled) return;
        settled = true; clearTimeout(timer);
        fetchWeather(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        if (settled) return;
        settled = true; clearTimeout(timer);
        tryIp();
      },
      { timeout: 8000, enableHighAccuracy: true, maximumAge: 0 }
    );
  }, [fetchWeather]);

  const fetchManual = () => {
    const parts = manualCoord.split(",").map(s => parseFloat(s.trim()));
    if (parts.length !== 2 || isNaN(parts[0]) || isNaN(parts[1])) {
      setError("Format salah. Contoh: -7.1234, 111.5678");
      return;
    }
    setShowManual(false);
    fetchWeather(parts[0], parts[1]);
  };

  useEffect(() => { requestLocation(); }, [requestLocation]);

  if (loading) return (
    <div className="flex flex-col items-center justify-center py-24 gap-4">
      <div style={{animation:"bounce 1s ease-in-out infinite"}}>
        <WeatherIcon code={1} size={80}/>
      </div>
      <p className="text-sm text-zinc-400 tracking-wide">Mengambil data cuaca...</p>
      <style>{`@keyframes bounce{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}`}</style>
    </div>
  );

  if (error) return (
    <div className="flex flex-col items-center justify-center py-20 gap-4 px-6 text-center max-w-sm mx-auto">
      <div className="text-5xl">📍</div>
      <p className="text-sm text-red-400">{error}</p>
      <button onClick={requestLocation} className="bg-zinc-800 text-white text-sm px-5 py-2.5 rounded-xl hover:bg-zinc-700 transition-colors">Coba Lagi</button>
      <button onClick={() => setShowManual(true)} className="text-xs text-zinc-400 underline">Input koordinat manual</button>
      {showManual && (
        <div className="w-full space-y-2 mt-2">
          <input value={manualCoord} onChange={e => setManualCoord(e.target.value)}
            placeholder="-7.1234, 111.5678"
            className="w-full border border-zinc-200 rounded-xl px-4 py-2.5 text-sm font-mono text-center focus:outline-none focus:ring-1 focus:ring-zinc-300" />
          <p className="text-xs text-zinc-400">Cari koordinat kamu di <a href="https://maps.google.com" target="_blank" className="underline">Google Maps</a> → klik lokasi → copy angkanya</p>
          <button onClick={fetchManual} className="w-full bg-zinc-800 text-white text-sm py-2.5 rounded-xl hover:bg-zinc-700 transition-colors">Gunakan Koordinat Ini</button>
        </div>
      )}
    </div>
  );

  if (!data) return (
    <div className="flex flex-col items-center justify-center py-20 gap-4">
      <div className="text-5xl">📍</div>
      <p className="text-sm text-zinc-400">Izinkan akses lokasi untuk melihat cuaca</p>
      <button onClick={requestLocation} className="bg-zinc-800 text-white text-sm px-5 py-2.5 rounded-xl hover:bg-zinc-700 transition-colors">Izinkan Lokasi</button>
    </div>
  );

  const { location, current, hourly, daily } = data;
  const uv = uvLabel(current.uvIndex);
  const wcode = [51,53,55,61,63,65,80,81,82].includes(0) ? 61 : 0; // just for type ref
  void wcode;

  // Determine gradient by weather
  const isRain   = [51,53,55,61,63,65,80,81,82,95,96,99].includes(0);
  const bgGrad   = isRain
    ? "from-slate-700 via-slate-800 to-slate-950"
    : "from-sky-700 via-blue-800 to-indigo-950";

  return (
    <div className="max-w-sm mx-auto px-4 py-5 space-y-4"
      style={{ opacity: visible ? 1 : 0, transform: visible ? "translateY(0)" : "translateY(16px)", transition: "opacity 0.5s ease, transform 0.5s ease" }}>

      <style>{`
        @keyframes fade-up { from{opacity:0;transform:translateY(12px)} to{opacity:1;transform:translateY(0)} }
        @keyframes shimmer { 0%,100%{opacity:1} 50%{opacity:0.6} }
        .fade-up-1{animation:fade-up 0.5s ease forwards 0.1s;opacity:0}
        .fade-up-2{animation:fade-up 0.5s ease forwards 0.25s;opacity:0}
        .fade-up-3{animation:fade-up 0.5s ease forwards 0.4s;opacity:0}
        .fade-up-4{animation:fade-up 0.5s ease forwards 0.55s;opacity:0}
      `}</style>

      {/* Hero Card */}
      <div className={`bg-gradient-to-br ${bgGrad} rounded-3xl text-white overflow-hidden`}
        style={{boxShadow:"0 20px 60px rgba(0,0,0,0.35)"}}>

        {/* Top bar: location + refresh */}
        <div className="flex items-center justify-between px-6 pt-5 pb-2 fade-up-1">
          <div>
            <p className="text-xs text-white/40 tracking-widest uppercase">📍 Lokasi</p>
            <p className="text-base font-semibold mt-0.5">{location.city}</p>
            {location.district && <p className="text-xs text-white/40">{location.district}</p>}
          </div>
          <div className="flex items-center gap-1">
            <button onClick={() => setShowManual(v => !v)}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 transition-colors flex items-center justify-center text-white/60 hover:text-white text-xs">
              📍
            </button>
            <button onClick={requestLocation}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 transition-colors flex items-center justify-center text-white/60 hover:text-white text-sm">
              ⟳
            </button>
          </div>
        </div>

        {/* Manual coord input */}
        {showManual && (
          <div className="px-6 pb-3">
            <div className="flex gap-2">
              <input value={manualCoord} onChange={e => setManualCoord(e.target.value)}
                onKeyDown={e => e.key === "Enter" && fetchManual()}
                placeholder="-7.1234, 111.5678"
                className="flex-1 bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs font-mono text-white placeholder-white/30 focus:outline-none focus:ring-1 focus:ring-white/40" />
              <button onClick={fetchManual}
                className="bg-white/20 hover:bg-white/30 text-white text-xs px-3 py-2 rounded-xl transition-colors font-medium">
                OK
              </button>
            </div>
            <p className="text-white/30 text-xs mt-1.5 text-center">
              Cari di Google Maps → klik lokasi → copy koordinat
            </p>
          </div>
        )}

        {/* Weather icon — centered, big */}
        <div className="flex justify-center py-4 fade-up-2">
          <WeatherIcon code={current.code ?? 0} size={120}/>
        </div>

        {/* Temperature + label — below icon */}
        <div className="text-center px-6 pb-2 fade-up-2">
          <p className="text-7xl font-thin tabular-nums leading-none tracking-tight">
            {Math.round(current.temp)}<span className="text-4xl align-top mt-2 inline-block text-white/60">°</span>
          </p>
          <p className="text-lg text-white/70 mt-2 font-light">{current.label}</p>
          <p className="text-xs text-white/40 mt-1">
            Terasa seperti {Math.round(current.feelsLike)}° · {location.country}
          </p>
        </div>

        {/* Stats row */}
        <div className="grid grid-cols-3 gap-0 mt-4 border-t border-white/10 fade-up-3">
          {[
            { label: "Kelembapan", value: `${current.humidity}%`, icon: "💧" },
            { label: "Angin",      value: `${Math.round(current.wind)} km/h\n${windDirLabel(current.windDir)}`, icon: "💨" },
            { label: "Tekanan",    value: `${Math.round(current.pressure)}\nhPa`, icon: "🌡️" },
          ].map(({ label, value, icon }, i) => (
            <div key={label} className={`text-center py-4 ${i < 2 ? "border-r border-white/10" : ""}`}>
              <p className="text-lg">{icon}</p>
              <p className="text-xs font-semibold text-white mt-1 whitespace-pre-line leading-tight">{value}</p>
              <p className="text-xs text-white/40 mt-0.5">{label}</p>
            </div>
          ))}
        </div>
      </div>

      {/* UV + Sunrise/Sunset row */}
      <div className="grid grid-cols-3 gap-2 fade-up-3">
        <div className="bg-zinc-50 border border-zinc-100 rounded-2xl px-3 py-3 text-center">
          <p className="text-lg">☀️</p>
          <p className={`text-xs font-bold mt-1 ${uv.color}`}>{uv.label}</p>
          <p className="text-xs text-zinc-400 mt-0.5">UV {Math.round(current.uvIndex)}</p>
        </div>
        <div className="bg-amber-50 border border-amber-100 rounded-2xl px-3 py-3 text-center">
          <p className="text-lg">🌅</p>
          <p className="text-xs font-semibold text-amber-700 mt-1">{daily[0] ? fmtTime(daily[0].sunrise) : "—"}</p>
          <p className="text-xs text-amber-400 mt-0.5">Terbit</p>
        </div>
        <div className="bg-orange-50 border border-orange-100 rounded-2xl px-3 py-3 text-center">
          <p className="text-lg">🌇</p>
          <p className="text-xs font-semibold text-orange-700 mt-1">{daily[0] ? fmtTime(daily[0].sunset) : "—"}</p>
          <p className="text-xs text-orange-400 mt-0.5">Terbenam</p>
        </div>
      </div>

      {/* Forecast tabs */}
      <div className="bg-white border border-zinc-100 rounded-2xl overflow-hidden fade-up-4">
        <div className="flex border-b border-zinc-100">
          {(["hourly","daily"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)}
              className={`flex-1 py-2.5 text-xs font-medium transition-all ${
                tab === t ? "bg-zinc-800 text-white" : "text-zinc-400 hover:text-zinc-600"
              }`}>
              {t === "hourly" ? "⏱ Per Jam" : "📅 7 Hari"}
            </button>
          ))}
        </div>

        {tab === "hourly" && (
          <div className="overflow-x-auto">
            <div className="flex gap-1.5 p-3" style={{minWidth:"max-content"}}>
              {hourly.map((h, i) => (
                <div key={i}
                  className={`flex flex-col items-center gap-1 px-3 py-3 rounded-2xl min-w-[60px] transition-all
                    ${i === 0 ? "bg-zinc-800 text-white shadow-md scale-105" : "bg-zinc-50 text-zinc-700 hover:bg-zinc-100"}`}
                  style={{animation:`fade-up 0.4s ease forwards ${i*0.05}s`, opacity:0}}>
                  <p className={`text-xs ${i === 0 ? "text-zinc-300" : "text-zinc-400"}`}>{i === 0 ? "Skrg" : fmtTime(h.time)}</p>
                  <span className="text-xl">{h.icon}</span>
                  <p className="text-sm font-semibold">{Math.round(h.temp)}°</p>
                  <p className={`text-xs ${i === 0 ? "text-blue-300" : "text-blue-400"}`}>💧{h.rain}%</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "daily" && (
          <div className="divide-y divide-zinc-50">
            {daily.map((d, i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3 hover:bg-zinc-50 transition-colors"
                style={{animation:`fade-up 0.35s ease forwards ${i*0.06}s`, opacity:0}}>
                <div className="w-14 shrink-0">
                  <p className="text-xs font-semibold text-zinc-700">{i === 0 ? "Hari ini" : fmtDay(d.date)}</p>
                  <p className="text-xs text-zinc-400">{fmtDate(d.date)}</p>
                </div>
                <span className="text-2xl shrink-0">{d.icon}</span>
                <p className="text-xs text-zinc-500 flex-1 truncate">{d.label}</p>
                <div className="text-right shrink-0">
                  <p className="text-xs font-semibold text-zinc-800">{Math.round(d.max)}° <span className="font-normal text-zinc-400">{Math.round(d.min)}°</span></p>
                  <p className="text-xs text-blue-400">💧{d.rain}mm</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <p className="text-center text-xs text-zinc-300 pb-2">Open-Meteo · OpenStreetMap · Tanpa API key</p>
    </div>
  );
}
