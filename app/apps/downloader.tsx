"use client";
import { useState } from "react";

type Quality = "video" | "audio";

const PLATFORMS = [
  { name: "TikTok",    match: ["tiktok"],       icon: "♪", color: "bg-zinc-100 text-zinc-700" },
  { name: "Instagram", match: ["instagram"],    icon: "◈", color: "bg-pink-100 text-pink-600" },
];

function detectPlatform(url: string) {
  return PLATFORMS.find(p => p.match.some(m => url.includes(m))) ?? null;
}

export default function DownloaderApp() {
  const [url, setUrl]         = useState("");
  const [quality, setQuality] = useState<Quality>("video");
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState("");
  const [done, setDone]       = useState(false);

  const platform = detectPlatform(url);

  const download = async () => {
    if (!url.trim()) return;
    setLoading(true); setError(""); setDone(false);
    try {
      const res = await fetch("/api/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim(), quality }),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "Download gagal");
      }
      const blob        = await res.blob();
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const match       = disposition.match(/filename="?([^";\n]+)"?/);
      const filename    = match ? decodeURIComponent(match[1]) : `download.${quality === "audio" ? "mp3" : "mp4"}`;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.appendChild(a); a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(a.href);
      setDone(true); setTimeout(() => setDone(false), 5000);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Gagal");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-sm mx-auto p-4 space-y-4">

      {/* Platform chips */}
      <div className="flex gap-2">
        {PLATFORMS.map(p => (
          <span key={p.name}
            className={`text-xs px-3 py-1.5 rounded-full font-medium transition-all ${
              platform?.name === p.name
                ? p.color + " ring-1 ring-current scale-105"
                : "bg-zinc-100 text-zinc-400"
            }`}>
            {p.icon} {p.name}
          </span>
        ))}
      </div>

      {/* No platform warning */}
      {url.trim() && !platform && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5 flex gap-2 items-start">
          <span>⚠️</span>
          <p className="text-xs text-amber-700">Hanya mendukung TikTok dan Instagram Reels</p>
        </div>
      )}

      {/* URL Input */}
      <div className="relative">
        <input value={url} onChange={e => { setUrl(e.target.value); setError(""); setDone(false); }}
          onKeyDown={e => e.key === "Enter" && download()}
          placeholder="Paste URL TikTok atau Instagram Reels..."
          className="w-full border border-zinc-200 rounded-2xl px-4 py-3 text-sm bg-zinc-50 focus:outline-none focus:ring-2 focus:ring-zinc-300 pr-10 font-mono" />
        {url && (
          <button onClick={() => { setUrl(""); setError(""); setDone(false); }}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 text-xl">×</button>
        )}
      </div>

      {/* Platform detected */}
      {platform && (
        <div className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium ${platform.color}`}>
          <span>{platform.icon}</span>
          <span>{platform.name} terdeteksi</span>
          <span className="ml-auto">✓</span>
        </div>
      )}

      {/* Quality */}
      <div className="grid grid-cols-2 gap-2">
        {([
          { value: "video", label: "Video MP4", icon: "🎬" },
          { value: "audio", label: "Audio MP3", icon: "🎵" },
        ] as { value: Quality; label: string; icon: string }[]).map(opt => (
          <button key={opt.value} onClick={() => setQuality(opt.value)}
            className={`py-3 rounded-2xl border text-center transition-all ${
              quality === opt.value
                ? "bg-zinc-800 text-white border-zinc-800 shadow-md"
                : "bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400"
            }`}>
            <div className="text-2xl">{opt.icon}</div>
            <p className="text-xs font-bold mt-1">{opt.label}</p>
          </button>
        ))}
      </div>

      {/* Loading */}
      {loading && (
        <div className="bg-zinc-50 border border-zinc-200 rounded-2xl px-4 py-3 flex items-center gap-3">
          <span className="animate-spin text-xl inline-block">⟳</span>
          <div>
            <p className="text-sm text-zinc-700 font-medium">Mengunduh...</p>
            <p className="text-xs text-zinc-400 mt-0.5">Mohon tunggu beberapa detik</p>
          </div>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="bg-red-50 border border-red-100 rounded-2xl px-4 py-3">
          <p className="text-red-600 text-sm font-medium mb-1">Gagal</p>
          <p className="text-red-500 text-xs leading-relaxed">{error}</p>
        </div>
      )}

      {/* Success */}
      {done && (
        <div className="bg-emerald-50 border border-emerald-100 rounded-2xl px-4 py-3 flex items-center gap-2">
          <span>✅</span>
          <p className="text-emerald-700 text-sm font-medium">Download selesai! Cek folder Downloads.</p>
        </div>
      )}

      {/* Button */}
      <button onClick={download} disabled={loading || !url.trim() || !platform}
        className="w-full bg-zinc-800 text-white rounded-2xl py-4 text-sm font-semibold hover:bg-zinc-700 active:scale-[0.98] transition-all disabled:opacity-40 flex items-center justify-center gap-2 shadow-md">
        {loading
          ? <><span className="animate-spin inline-block">⟳</span> Mengunduh...</>
          : <>↓ Download {quality === "audio" ? "MP3" : "Video"}</>}
      </button>

      <p className="text-center text-xs text-zinc-300">TikTok & Instagram Reels · Tanpa watermark</p>
    </div>
  );
}
