"use client";
import { useState } from "react";

type Quality = "video-720" | "video-480" | "audio";
type Tab = "cobalt" | "direct";

const PLATFORMS = ["YouTube", "TikTok", "Twitter/X", "Instagram", "Reddit", "Vimeo", "SoundCloud"];

// ─── Cobalt Downloader ────────────────────────────────────────────────────────
function CobaltDownloader() {
  const [url, setUrl]         = useState("");
  const [quality, setQuality] = useState<Quality>("video-720");
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState("");
  const [done, setDone]       = useState(false);

  const download = async () => {
    if (!url.trim()) return;
    setLoading(true); setError(""); setDone(false);
    try {
      // Cobalt API - free, no key, no install needed
      const isAudio = quality === "audio";
      const res = await fetch("https://cobalt.tools/api/json", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
        },
        body: JSON.stringify({
          url: url.trim(),
          vQuality: quality === "video-720" ? "720" : "480",
          aFormat: "mp3",
          isAudioOnly: isAudio,
          disableMetadata: false,
        }),
      });

      const data = await res.json();

      if (data.status === "error" || data.status === "rate-limit") {
        throw new Error(data.text || "Gagal memproses URL");
      }

      // Get download URL
      const downloadUrl = data.url || data.audio || data.stream;
      if (!downloadUrl) throw new Error("URL download tidak ditemukan");

      // Open in new tab (cobalt returns direct download link)
      window.open(downloadUrl, "_blank");
      setDone(true);
      setTimeout(() => setDone(false), 4000);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Error";
      // Fallback error messages
      if (msg.includes("fetch") || msg.includes("network")) {
        setError("Gagal koneksi ke server. Coba lagi.");
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const options: { value: Quality; label: string; icon: string; desc: string }[] = [
    { value: "video-720", label: "Video 720p",  icon: "▶", desc: "HD" },
    { value: "video-480", label: "Video 480p",  icon: "▶", desc: "SD" },
    { value: "audio",     label: "Audio MP3",   icon: "♪", desc: "Music" },
  ];

  return (
    <div className="space-y-4 p-4 max-w-xl mx-auto">
      {/* Platforms */}
      <div className="flex flex-wrap gap-1.5">
        {PLATFORMS.map(p => (
          <span key={p} className="text-xs bg-zinc-100 text-zinc-500 px-2 py-0.5 rounded-full">{p}</span>
        ))}
        <span className="text-xs bg-zinc-100 text-zinc-400 px-2 py-0.5 rounded-full">& banyak lagi</span>
      </div>

      {/* URL input */}
      <div className="flex gap-2">
        <input value={url} onChange={e => { setUrl(e.target.value); setError(""); setDone(false); }}
          onKeyDown={e => e.key === "Enter" && download()}
          placeholder="Paste URL video/audio..."
          className="flex-1 border border-zinc-200 rounded-xl px-4 py-2.5 text-sm bg-zinc-50 focus:outline-none focus:ring-1 focus:ring-zinc-300 font-mono" />
        {url && (
          <button onClick={() => { setUrl(""); setError(""); setDone(false); }}
            className="text-zinc-400 hover:text-zinc-600 px-2 transition-colors text-lg">×</button>
        )}
      </div>

      {/* Quality options — 3 cards */}
      <div className="grid grid-cols-3 gap-2">
        {options.map(opt => (
          <button key={opt.value} onClick={() => setQuality(opt.value)}
            className={`py-3 px-2 rounded-xl border text-center transition-all ${
              quality === opt.value
                ? "bg-zinc-800 text-white border-zinc-800 shadow-sm"
                : "bg-white text-zinc-600 border-zinc-200 hover:border-zinc-300"
            }`}>
            <div className="text-lg mb-1">{opt.icon}</div>
            <p className="text-xs font-semibold">{opt.label}</p>
            <p className={`text-xs mt-0.5 ${quality === opt.value ? "text-zinc-400" : "text-zinc-400"}`}>{opt.desc}</p>
          </button>
        ))}
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-3">
          <p className="text-red-500 text-sm">{error}</p>
        </div>
      )}

      {/* Success */}
      {done && (
        <div className="bg-emerald-50 border border-emerald-100 rounded-xl px-4 py-3 flex items-center gap-2">
          <span className="text-emerald-600">✓</span>
          <p className="text-emerald-700 text-sm">Tab download terbuka! Simpan file dari tab tersebut.</p>
        </div>
      )}

      {/* Download button */}
      <button onClick={download} disabled={loading || !url.trim()}
        className="w-full bg-zinc-800 text-white rounded-xl py-3 text-sm font-medium hover:bg-zinc-700 transition-colors disabled:opacity-40 active:scale-[0.99] flex items-center justify-center gap-2">
        {loading
          ? <><span className="animate-spin inline-block">⟳</span> Memproses...</>
          : <>↓ Download {quality === "audio" ? "MP3" : "Video"}</>}
      </button>

      <p className="text-xs text-zinc-300 text-center">
        Powered by Cobalt · Gunakan untuk keperluan pribadi
      </p>
    </div>
  );
}

// ─── Direct URL Tab ───────────────────────────────────────────────────────────
function DirectDownloader() {
  const [url, setUrl]     = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone]   = useState(false);

  const download = async () => {
    if (!url.trim()) return;
    setError(""); setLoading(true); setDone(false);
    try {
      const res = await fetch("/api/fetch-media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim() }),
      });
      if (!res.ok) { const d = await res.json(); throw new Error(d.error || "Gagal"); }
      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") || "";
      const match = disposition.match(/filename="?([^"]+)"?/);
      const filename = match ? decodeURIComponent(match[1]) : "download";
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      URL.revokeObjectURL(a.href);
      setDone(true); setTimeout(() => setDone(false), 3000);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 p-4 max-w-xl mx-auto">
      <div className="bg-zinc-50 border border-zinc-200 rounded-xl px-4 py-3">
        <p className="text-xs font-semibold text-zinc-500 mb-1.5">Format didukung</p>
        <div className="flex gap-2 flex-wrap">
          {["JPG/PNG/WebP", "MP4/WebM", "MP3/M4A"].map(t => (
            <span key={t} className="text-xs font-mono bg-white border border-zinc-200 px-2 py-0.5 rounded-lg text-zinc-600">{t}</span>
          ))}
        </div>
      </div>
      <div>
        <label className="text-xs text-zinc-500 mb-1.5 block">URL langsung ke file media</label>
        <textarea value={url} onChange={e => { setUrl(e.target.value); setError(""); }}
          rows={3} placeholder="https://example.com/video.mp4"
          className="w-full border border-zinc-200 rounded-xl px-4 py-3 text-sm font-mono bg-zinc-50 focus:outline-none focus:ring-1 focus:ring-zinc-300 resize-none" />
      </div>
      {error && <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-3"><p className="text-red-500 text-sm">{error}</p></div>}
      {done && <p className="text-sm text-emerald-600 text-center">✓ Download selesai!</p>}
      <button onClick={download} disabled={loading || !url.trim()}
        className="w-full bg-zinc-800 text-white rounded-xl py-3 text-sm font-medium hover:bg-zinc-700 transition-colors disabled:opacity-40 active:scale-[0.99] flex items-center justify-center gap-2">
        {loading ? <><span className="animate-spin inline-block">⟳</span> Mengunduh...</> : "↓ Download File"}
      </button>
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────
export default function DownloaderApp() {
  const [tab, setTab] = useState<Tab>("cobalt");
  return (
    <div className="max-w-xl mx-auto">
      <div className="flex border-b border-zinc-100 px-4 pt-2">
        {([
          { id: "cobalt", label: "YouTube, TikTok, dll" },
          { id: "direct", label: "URL Langsung" },
        ] as { id: Tab; label: string }[]).map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 text-xs font-medium border-b-2 transition-colors -mb-px ${
              tab === t.id ? "border-zinc-800 text-zinc-800" : "border-transparent text-zinc-400 hover:text-zinc-600"
            }`}>
            {t.label}
          </button>
        ))}
      </div>
      <div>{tab === "cobalt" ? <CobaltDownloader /> : <DirectDownloader />}</div>
    </div>
  );
}
