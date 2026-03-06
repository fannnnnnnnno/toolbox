"use client";

import { useState, useEffect } from "react";

const WIB = "Asia/Jakarta";

function pad(n: number) {
  return String(n).padStart(2, "0");
}

const DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const MONTHS = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];
const HIJRI_MONTHS = [
  "Muharram", "Safar", "Rabi'ul Awal", "Rabi'ul Akhir",
  "Jumadil Awal", "Jumadil Akhir", "Rajab", "Sya'ban",
  "Ramadan", "Syawal", "Dzulqa'dah", "Dzulhijjah",
];

function toHijri(date: Date): { day: number; month: number; year: number; monthName: string } {
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const jd =
    Math.floor((1461 * (y + 4800 + Math.floor((m - 14) / 12))) / 4) +
    Math.floor((367 * (m - 2 - 12 * Math.floor((m - 14) / 12))) / 12) -
    Math.floor((3 * Math.floor((y + 4900 + Math.floor((m - 14) / 12)) / 100)) / 4) +
    d - 32075;
  const l = jd - 1948440 + 10632;
  const n = Math.floor((l - 1) / 10631);
  const l2 = l - 10631 * n + 354;
  const j =
    Math.floor((10985 - l2) / 5316) * Math.floor((50 * l2) / 17719) +
    Math.floor(l2 / 5670) * Math.floor((43 * l2) / 15238);
  const l3 =
    l2 -
    Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
    Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
  const hMonth = Math.floor((24 * l3) / 709);
  const hDay = l3 - Math.floor((709 * hMonth) / 24);
  const hYear = 30 * n + j - 30;
  return { day: hDay, month: hMonth, year: hYear, monthName: HIJRI_MONTHS[hMonth - 1] ?? "" };
}

// SVG analog clock — retro minimalist
function AnalogClock({ h, m, s }: { h: number; m: number; s: number }) {
  const size = 260;
  const cx = size / 2;
  const cy = size / 2;
  const R = 118;

  const secDeg  = s * 6;
  const minDeg  = m * 6 + s * 0.1;
  const hrDeg   = (h % 12) * 30 + m * 0.5;

  function handEnd(deg: number, len: number) {
    const rad = ((deg - 90) * Math.PI) / 180;
    return { x: cx + len * Math.cos(rad), y: cy + len * Math.sin(rad) };
  }

  // Second hand tail
  const secTail = (() => {
    const rad = ((secDeg - 90 + 180) * Math.PI) / 180;
    return { x: cx + 22 * Math.cos(rad), y: cy + 22 * Math.sin(rad) };
  })();

  const hrEnd  = handEnd(hrDeg, 62);
  const minEnd = handEnd(minDeg, 85);
  const secEnd = handEnd(secDeg, 98);

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      {/* Outer bezel */}
      <circle cx={cx} cy={cy} r={R + 8} fill="none" stroke="#d4c5a9" strokeWidth="1.5" />
      <circle cx={cx} cy={cy} r={R + 4} fill="none" stroke="#c8b896" strokeWidth="0.5" />

      {/* Face */}
      <circle cx={cx} cy={cy} r={R} fill="#faf7f2" />

      {/* Subtle grain texture rings */}
      <circle cx={cx} cy={cy} r={R - 2} fill="none" stroke="#ede8df" strokeWidth="0.5" />

      {/* Hour tick marks — baton style */}
      {Array.from({ length: 12 }).map((_, i) => {
        const angle = ((i * 30 - 90) * Math.PI) / 180;
        const isQuarter = i % 3 === 0;
        const r1 = R - 6;
        const r2 = isQuarter ? R - 20 : R - 13;
        return (
          <line
            key={i}
            x1={cx + r1 * Math.cos(angle)} y1={cy + r1 * Math.sin(angle)}
            x2={cx + r2 * Math.cos(angle)} y2={cy + r2 * Math.sin(angle)}
            stroke={isQuarter ? "#5c4a2a" : "#a0906e"}
            strokeWidth={isQuarter ? 2.5 : 1.5}
            strokeLinecap="round"
          />
        );
      })}

      {/* Minute tick marks */}
      {Array.from({ length: 60 }).map((_, i) => {
        if (i % 5 === 0) return null;
        const angle = ((i * 6 - 90) * Math.PI) / 180;
        const r1 = R - 5;
        const r2 = R - 9;
        return (
          <line key={i}
            x1={cx + r1 * Math.cos(angle)} y1={cy + r1 * Math.sin(angle)}
            x2={cx + r2 * Math.cos(angle)} y2={cy + r2 * Math.sin(angle)}
            stroke="#c8b896" strokeWidth="0.8" strokeLinecap="round"
          />
        );
      })}

      {/* Roman numerals at 12, 3, 6, 9 */}
      {[
        { label: "XII", angle: -90 },
        { label: "III", angle: 0 },
        { label: "VI", angle: 90 },
        { label: "IX", angle: 180 },
      ].map(({ label, angle }) => {
        const rad = (angle * Math.PI) / 180;
        const r = R - 32;
        return (
          <text
            key={label}
            x={cx + r * Math.cos(rad)}
            y={cy + r * Math.sin(rad)}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize="11"
            fontFamily="Georgia, serif"
            fill="#5c4a2a"
            fontWeight="400"
            letterSpacing="0.5"
          >
            {label}
          </text>
        );
      })}

      {/* Brand text */}
      <text x={cx} y={cy - 28} textAnchor="middle" fontSize="7"
        fontFamily="Georgia, serif" fill="#b0956a" letterSpacing="3">
        TOOLBOX
      </text>
      <text x={cx} y={cy + 38} textAnchor="middle" fontSize="6"
        fontFamily="Georgia, serif" fill="#c8b896" letterSpacing="2">
        W I B
      </text>

      {/* Hour hand — tapered */}
      <line x1={cx} y1={cy} x2={hrEnd.x} y2={hrEnd.y}
        stroke="#2c2016" strokeWidth="5" strokeLinecap="round" />
      <line x1={cx} y1={cy} x2={hrEnd.x} y2={hrEnd.y}
        stroke="#3d2e18" strokeWidth="3" strokeLinecap="round" />

      {/* Minute hand */}
      <line x1={cx} y1={cy} x2={minEnd.x} y2={minEnd.y}
        stroke="#2c2016" strokeWidth="3.5" strokeLinecap="round" />
      <line x1={cx} y1={cy} x2={minEnd.x} y2={minEnd.y}
        stroke="#4a3820" strokeWidth="2" strokeLinecap="round" />

      {/* Second hand + tail */}
      <line x1={secTail.x} y1={secTail.y} x2={secEnd.x} y2={secEnd.y}
        stroke="#c0392b" strokeWidth="1.2" strokeLinecap="round"
        style={{ transition: s === 0 ? "none" : "all 0.15s cubic-bezier(0.4,2.2,0.6,0.8)" }}
      />

      {/* Center cap */}
      <circle cx={cx} cy={cy} r={7} fill="#2c2016" />
      <circle cx={cx} cy={cy} r={4} fill="#c0392b" />
      <circle cx={cx} cy={cy} r={2} fill="#e8d5b0" />
    </svg>
  );
}

export default function ClockApp() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  if (!now) return null;

  const wib  = new Date(now.toLocaleString("en-US", { timeZone: WIB }));
  const h    = wib.getHours();
  const m    = wib.getMinutes();
  const s    = wib.getSeconds();
  const day  = DAYS[wib.getDay()];
  const date = wib.getDate();
  const month = MONTHS[wib.getMonth()];
  const year  = wib.getFullYear();
  const isAM  = h < 12;
  const hijri = toHijri(wib);

  const dayOfYear  = Math.ceil((wib.getTime() - new Date(year, 0, 0).getTime()) / 86400000);
  const weekOfYear = Math.ceil(dayOfYear / 7);
  const daysLeft   = Math.ceil((new Date(year + 1, 0, 0).getTime() - wib.getTime()) / 86400000);
  const progress   = Math.round((dayOfYear / 365) * 100);

  return (
    <div className="flex flex-col items-center gap-6 py-8 px-4 max-w-sm mx-auto"
      style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}>

      <style>{`
        @keyframes blink {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.25; }
        }
        .retro-card {
          background: #faf7f2;
          border: 1px solid #e0d5c0;
        }
        .retro-dark {
          background: #2c2016;
          border: 1px solid #4a3820;
        }
      `}</style>

      {/* Analog Clock */}
      <div className="retro-card rounded-full p-3 shadow-md"
        style={{ boxShadow: "0 4px 24px rgba(92,74,42,0.15), 0 1px 3px rgba(92,74,42,0.1)" }}>
        <AnalogClock h={h} m={m} s={s} />
      </div>

      {/* Digital readout — retro style */}
      <div className="retro-dark rounded-2xl px-8 py-5 text-center w-full"
        style={{ boxShadow: "inset 0 2px 8px rgba(0,0,0,0.4)" }}>
        <div className="flex items-baseline justify-center gap-1">
          <span className="font-mono text-5xl font-light tabular-nums"
            style={{ color: "#e8d5b0", letterSpacing: "0.05em" }}>
            {pad(h)}
          </span>
          <span className="font-mono text-4xl" style={{ color: "#8c6d3f", animation: "blink 1s step-end infinite" }}>:</span>
          <span className="font-mono text-5xl font-light tabular-nums"
            style={{ color: "#e8d5b0", letterSpacing: "0.05em" }}>
            {pad(m)}
          </span>
          <span className="font-mono text-2xl ml-2 tabular-nums"
            style={{ color: "#8c6d3f" }}>
            {pad(s)}
          </span>
        </div>
        <div className="flex items-center justify-center gap-2 mt-2">
          <span className="text-xs tracking-widest uppercase" style={{ color: "#8c6d3f" }}>{isAM ? "AM" : "PM"}</span>
          <span style={{ color: "#5c4020" }}>·</span>
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" style={{ animation: "blink 2s ease infinite" }} />
          <span className="text-xs tracking-widest" style={{ color: "#8c6d3f" }}>WIB UTC+7</span>
        </div>
      </div>

      {/* Date cards */}
      <div className="w-full space-y-2">
        {/* Hari */}
        <p className="text-center text-xs tracking-widest uppercase" style={{ color: "#a0906e" }}>{day}</p>

        {/* Masehi */}
        <div className="retro-card rounded-xl px-5 py-3 flex justify-between items-center">
          <span className="text-xs tracking-widest uppercase" style={{ color: "#a0906e" }}>Masehi</span>
          <span className="font-mono text-sm" style={{ color: "#2c2016" }}>
            {date} {month} {year}
          </span>
        </div>

        {/* Hijriah */}
        <div className="rounded-xl px-5 py-3 flex justify-between items-center"
          style={{ background: "#fdf5e4", border: "1px solid #e8d5a0" }}>
          <span className="text-xs tracking-widest uppercase" style={{ color: "#b8920a" }}>Hijriah</span>
          <span className="font-mono text-sm" style={{ color: "#7a5c00" }}>
            {hijri.day} {hijri.monthName} {hijri.year} H
          </span>
        </div>
      </div>

      {/* Year badges */}
      <div className="grid grid-cols-2 gap-3 w-full">
        <div className="retro-card rounded-xl px-4 py-3 text-center">
          <p className="font-mono text-2xl font-bold" style={{ color: "#2c2016" }}>{year}</p>
          <p className="text-xs tracking-widest mt-1 uppercase" style={{ color: "#a0906e" }}>Masehi</p>
        </div>
        <div className="rounded-xl px-4 py-3 text-center"
          style={{ background: "#fdf5e4", border: "1px solid #e8d5a0" }}>
          <p className="font-mono text-2xl font-bold" style={{ color: "#7a5c00" }}>{hijri.year}</p>
          <p className="text-xs tracking-widest mt-1 uppercase" style={{ color: "#b8920a" }}>Hijriah</p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-2 w-full">
        {[
          { label: "Hari ke", value: dayOfYear },
          { label: "Minggu ke", value: weekOfYear },
          { label: "Sisa hari", value: daysLeft },
        ].map(({ label, value }) => (
          <div key={label} className="retro-card rounded-xl px-2 py-3 text-center">
            <p className="font-mono text-xl font-semibold" style={{ color: "#2c2016" }}>{value}</p>
            <p className="text-xs mt-1" style={{ color: "#a0906e" }}>{label}</p>
          </div>
        ))}
      </div>

      {/* Year progress */}
      <div className="w-full space-y-1.5">
        <div className="flex justify-between text-xs" style={{ color: "#a0906e" }}>
          <span>Progress {year}</span>
          <span className="font-mono">{progress}%</span>
        </div>
        <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: "#e8dcc8" }}>
          <div className="h-full rounded-full transition-all duration-1000"
            style={{ width: `${progress}%`, background: "#8c6d3f" }} />
        </div>
      </div>
    </div>
  );
}
