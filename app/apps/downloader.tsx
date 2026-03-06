"use client";
import { useState } from "react";

type Quality = "video-720" | "video-480" | "audio";

const PLATFORMS = [
  { name: "YouTube",    match: ["youtu"],               icon: "▶", color: "bg-red-100 text-red-600" },
  { name: "TikTok",     match: ["tiktok"],              icon: "♪", color: "bg-zinc-100 text-zinc-700" },
  { name: "Twitter/X",  match: ["twitter", "x.com"],   icon: "✕", color: "bg-blue-100 text-blue-600" },
  { name: "Instagram",  match: ["instagram"],           icon: "◈", color: "bg-pink-100 text-pink-600" },
  { name: "Reddit",     match: ["reddit"],              icon: "◉", color: "bg-orange-100 text-orange-600" },
  { name: "Facebook",   match: ["facebook","fb.watch"], icon: "f", color: "bg-indigo-100 text-indigo-600" },
  { name: "Vimeo",      match: ["vimeo"],               icon: "▷", color: "bg-teal-100 text-teal-600" },
];

function detectPlatform(url: string) {
  return PLATFORMS.find(p => p.match.some(m => url.includes(m))) ?? null;
}

export default function DownloaderApp() {
  const [url, setUrl]         = useState("");
  const [quality, setQuality] = useState<Quality>("video-720");
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError]     = useState("");
  const [done, setDone]       = useState(false);

  const platform = detectPlatform(url);

  const download = async () => {
    if (!url.trim()) return;
    setLoading(true); setError(""); setDone(false);
    setProgress(quality === "audio" ? "Mengunduh audio..." : "Mengunduh video...");

    try {
      const res = await fetch("/api/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim(), quality }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Download gagal");
      }

      // Stream file langsung ke browser
      const blob = await res.blob();
      const contentDisposition = res.headers.get("Content-Disposition") || "";
      const match = contentDisposition.match(/filename="?([^";\n]+)"?/);
      const filename = match
        ? decodeURIComponent(match[1])
        : quality === "audio" ? "audio.mp3" : "video.mp4";

      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(objectUrl);

      setDone(true);
      setProgress("");
      setTimeout(() => setDone(false), 5000);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Gagal");
      setProgress("");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-sm mx-auto p-4 space-y-5">

      {/* Platform chips */}
      <div className="flex flex-wrap gap-1.5">
        {PLATFORMS.map(p => (
          <span key={p.name}
            className={`text-xs px-2.5 py-1 rounded-full font-medium transition-all ${
              platform?.name === p.name
                ? p.color + " ring-1 ring-current scale-105"
                : "bg-zinc-100 text-zinc-400"
            }`}>
            {p.icon} {p.name}
          </span>
        ))}
      </div>

      {/* URL Input */}
      <div className="relative">
        <input
          value={url}
          onChange={e => { setUrl(e.target.value); setError(""); setDone(false); }}
          onKeyDown={e => e.key === "Enter" && download()}
          placeholder="Paste URL video/audio..."
          className="w-full border border-zinc-200 rounded-2xl px-4 py-3 text-sm bg-zinc-50 focus:outline-none focus:ring-2 focus:ring-zinc-300 pr-10 font-mono"
        />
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
      <div className="grid grid-cols-3 gap-2">
        {([
          { value: "video-720", label: "720p", sub: "HD",    icon: "🎬" },
          { value: "video-480", label: "480p", sub: "SD",    icon: "📹" },
          { value: "audio",     label: "MP3",  sub: "Audio", icon: "🎵" },
        ] as { value: Quality; label: string; sub: string; icon: string }[]).map(opt => (
          <button key={opt.value} onClick={() => setQuality(opt.value)}
            className={`py-3 rounded-2xl border text-center transition-all ${
              quality === opt.value
                ? "bg-zinc-800 text-white border-zinc-800 shadow-md"
                : "bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400"
            }`}>
            <div className="text-xl">{opt.icon}</div>
            <p className="text-xs font-bold mt-1">{opt.label}</p>
            <p className="text-xs opacity-50">{opt.sub}</p>
          </button>
        ))}
      </div>

      {/* Progress */}
      {loading && progress && (
        <div className="bg-zinc-50 border border-zinc-200 rounded-2xl px-4 py-3 flex items-center gap-3">
          <span className="animate-spin text-xl inline-block">⟳</span>
          <div>
            <p className="text-sm text-zinc-700 font-medium">{progress}</p>
            <p className="text-xs text-zinc-400 mt-0.5">Mohon tunggu, bisa 10–60 detik...</p>
          </div>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="bg-red-50 border border-red-100 rounded-2xl px-4 py-3">
          <p className="text-red-600 text-sm font-medium">Gagal</p>
          <p className="text-red-500 text-xs mt-1">{error}</p>
        </div>
      )}

      {/* Success */}
      {done && (
        <div className="bg-emerald-50 border border-emerald-100 rounded-2xl px-4 py-3 flex items-center gap-2">
          <span className="text-xl">✅</span>
          <div>
            <p className="text-emerald-700 text-sm font-medium">Download selesai!</p>
            <p className="text-emerald-600 text-xs">File tersimpan di folder Downloads kamu</p>
          </div>
        </div>
      )}

      {/* Download button */}
      <button
        onClick={download}
        disabled={loading || !url.trim()}
        className="w-full bg-zinc-800 text-white rounded-2xl py-4 text-sm font-semibold hover:bg-zinc-700 active:scale-[0.98] transition-all disabled:opacity-40 flex items-center justify-center gap-2 shadow-md">
        {loading
          ? <><span className="animate-spin inline-block text-lg">⟳</span> Mengunduh...</>
          : <><span className="text-lg">↓</span> Download {quality === "audio" ? "MP3" : `Video ${quality === "video-720" ? "720p" : "480p"}`}</>}
      </button>

      <p className="text-center text-xs text-zinc-300">
        File didownload langsung · Gunakan untuk keperluan pribadi
      </p>
    </div>
  );
}
