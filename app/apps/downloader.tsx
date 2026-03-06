"use client";

import { useState } from "react";

type DownloadType = "video-best" | "video-720" | "video-480" | "audio";
type Tab = "ytdlp" | "direct";

interface VideoInfo {
  title: string;
  thumbnail: string | null;
  duration: number;
  uploader: string | null;
  platform: string | null;
  hasAudio: boolean;
  formats: { height: number; ext: string; note: string }[];
}

function formatDuration(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${m}:${String(s).padStart(2, "0")}`;
}

// ─── yt-dlp Tab ──────────────────────────────────────────────────────────────

function YtDlpDownloader() {
  const [url, setUrl] = useState("");
  const [info, setInfo] = useState<VideoInfo | null>(null);
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [selectedType, setSelectedType] = useState<DownloadType>("video-best");

  const fetchInfo = async () => {
    if (!url.trim()) return;
    setError(""); setInfo(null); setLoadingInfo(true);
    try {
      const res = await fetch("/api/info", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal fetch info");
      setInfo(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setLoadingInfo(false);
    }
  };

  const download = async () => {
    if (!url.trim()) return;
    setError(""); setDownloading(true);
    setProgress(selectedType === "audio" ? "Mengunduh audio..." : "Mengunduh video...");
    try {
      const res = await fetch("/api/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim(), type: selectedType }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Download gagal");
      }

      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") || "";
      const match = disposition.match(/filename="?([^"]+)"?/);
      const filename = match ? decodeURIComponent(match[1]) : "download";

      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      URL.revokeObjectURL(a.href);
      setProgress("✓ Download selesai!");
      setTimeout(() => setProgress(""), 3000);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setDownloading(false);
    }
  };

  const downloadOptions: { value: DownloadType; label: string; icon: string }[] = [
    { value: "video-best", label: "Video Terbaik", icon: "▶" },
    { value: "video-720", label: "Video 720p", icon: "▶" },
    { value: "video-480", label: "Video 480p", icon: "▶" },
    { value: "audio", label: "Audio MP3", icon: "♪" },
  ];

  return (
    <div className="space-y-4 p-4 max-w-xl mx-auto">
      {/* Supported platforms */}
      <div className="flex flex-wrap gap-1.5">
        {["YouTube", "Twitter/X", "TikTok", "Reddit", "Facebook", "Vimeo", "1000+ lainnya"].map((p) => (
          <span key={p} className="text-xs bg-zinc-100 text-zinc-500 px-2 py-0.5 rounded-full">{p}</span>
        ))}
      </div>

      {/* URL Input */}
      <div className="flex gap-2">
        <input
          value={url}
          onChange={(e) => { setUrl(e.target.value); setInfo(null); setError(""); }}
          onKeyDown={(e) => e.key === "Enter" && fetchInfo()}
          placeholder="Paste URL video/audio..."
          className="flex-1 border border-zinc-200 rounded-xl px-4 py-2.5 text-sm bg-zinc-50 focus:outline-none focus:ring-1 focus:ring-zinc-300 font-mono"
        />
        <button
          onClick={fetchInfo}
          disabled={loadingInfo || !url.trim()}
          className="bg-zinc-800 text-white px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-zinc-700 transition-colors disabled:opacity-40"
        >
          {loadingInfo ? "..." : "Cek"}
        </button>
      </div>

      {/* Video Info */}
      {info && (
        <div className="bg-zinc-50 rounded-xl border border-zinc-200 overflow-hidden">
          <div className="flex gap-3 p-3">
            {info.thumbnail && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={info.thumbnail} alt="thumb"
                className="w-20 h-14 object-cover rounded-lg shrink-0 bg-zinc-200" />
            )}
            <div className="min-w-0">
              <p className="text-sm font-medium text-zinc-800 truncate">{info.title}</p>
              <p className="text-xs text-zinc-400 mt-0.5">
                {info.uploader && <span>{info.uploader} · </span>}
                {info.duration > 0 && <span>{formatDuration(info.duration)}</span>}
                {info.platform && <span> · {info.platform}</span>}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Download Options */}
      <div className="grid grid-cols-2 gap-2">
        {downloadOptions.map((opt) => (
          <button
            key={opt.value}
            onClick={() => setSelectedType(opt.value)}
            className={`px-3 py-2.5 rounded-xl border text-sm font-medium transition-all text-left flex items-center gap-2
              ${selectedType === opt.value
                ? "bg-zinc-800 text-white border-zinc-800"
                : "bg-white text-zinc-600 border-zinc-200 hover:border-zinc-300"
              }`}
          >
            <span className="text-base leading-none">{opt.icon}</span>
            {opt.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-3">
          <p className="text-red-600 text-sm font-medium">Error</p>
          <p className="text-red-500 text-xs mt-0.5">{error}</p>
          {error.includes("yt-dlp") && (
            <code className="text-xs bg-red-100 px-2 py-1 rounded mt-2 block">
              pip install yt-dlp
            </code>
          )}
        </div>
      )}

      {progress && (
        <p className="text-sm text-zinc-500 text-center">{progress}</p>
      )}

      <button
        onClick={download}
        disabled={downloading || !url.trim()}
        className="w-full bg-zinc-800 text-white rounded-xl py-3 text-sm font-medium hover:bg-zinc-700 transition-colors disabled:opacity-40 active:scale-[0.99] flex items-center justify-center gap-2"
      >
        {downloading ? (
          <><span className="animate-spin">⟳</span> Mengunduh...</>
        ) : (
          <>↓ Download {selectedType === "audio" ? "MP3" : "Video"}</>
        )}
      </button>

      <p className="text-xs text-zinc-300 text-center">
        Gunakan yt-dlp untuk keperluan pribadi sesuai kebijakan platform
      </p>
    </div>
  );
}

// ─── Direct URL Tab ───────────────────────────────────────────────────────────

function DirectDownloader() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const download = async () => {
    if (!url.trim()) return;
    setError(""); setLoading(true); setDone(false);
    try {
      const res = await fetch("/api/fetch-media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim() }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Gagal download");
      }

      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") || "";
      const match = disposition.match(/filename="?([^"]+)"?/);
      const filename = match ? decodeURIComponent(match[1]) : "download";

      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      URL.revokeObjectURL(a.href);
      setDone(true);
      setTimeout(() => setDone(false), 3000);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setLoading(false);
    }
  };

  const examples = [
    "https://upload.wikimedia.org/wikipedia/commons/4/47/PNG_transparency_demonstration_1.png",
    "https://www.w3schools.com/html/movie.mp4",
  ];

  return (
    <div className="space-y-4 p-4 max-w-xl mx-auto">
      <div className="bg-zinc-50 border border-zinc-200 rounded-xl px-4 py-3">
        <p className="text-xs font-semibold text-zinc-500 mb-1">Tipe yang didukung</p>
        <div className="flex gap-2 flex-wrap">
          {["JPG/PNG/WebP/GIF", "MP4/WebM/MKV", "MP3/M4A/OGG"].map((t) => (
            <span key={t} className="text-xs font-mono bg-white border border-zinc-200 px-2 py-0.5 rounded-lg text-zinc-600">{t}</span>
          ))}
        </div>
      </div>

      <div>
        <label className="text-xs text-zinc-500 mb-1.5 block">URL langsung ke file media</label>
        <textarea
          value={url}
          onChange={(e) => { setUrl(e.target.value); setError(""); }}
          rows={3}
          placeholder="https://example.com/image.jpg&#10;atau&#10;https://example.com/video.mp4"
          className="w-full border border-zinc-200 rounded-xl px-4 py-3 text-sm font-mono bg-zinc-50 focus:outline-none focus:ring-1 focus:ring-zinc-300 resize-none"
        />
      </div>

      <div>
        <p className="text-xs text-zinc-400 mb-1.5">Contoh URL:</p>
        {examples.map((ex) => (
          <button key={ex} onClick={() => setUrl(ex)}
            className="block text-xs font-mono text-zinc-400 hover:text-zinc-700 truncate max-w-full text-left transition-colors mb-1">
            {ex}
          </button>
        ))}
      </div>

      {error && (
        <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-3">
          <p className="text-red-500 text-sm">{error}</p>
        </div>
      )}

      {done && <p className="text-sm text-emerald-600 text-center">✓ Download selesai!</p>}

      <button
        onClick={download}
        disabled={loading || !url.trim()}
        className="w-full bg-zinc-800 text-white rounded-xl py-3 text-sm font-medium hover:bg-zinc-700 transition-colors disabled:opacity-40 active:scale-[0.99] flex items-center justify-center gap-2"
      >
        {loading ? <><span className="animate-spin inline-block">⟳</span> Mengunduh...</> : "↓ Download File"}
      </button>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function DownloaderApp() {
  const [tab, setTab] = useState<Tab>("ytdlp");

  return (
    <div className="max-w-xl mx-auto">
      {/* Tabs */}
      <div className="flex border-b border-zinc-100 px-4 pt-2">
        {([
          { id: "ytdlp", label: "yt-dlp (YouTube, TikTok, dll)" },
          { id: "direct", label: "URL Langsung" },
        ] as { id: Tab; label: string }[]).map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 text-xs font-medium border-b-2 transition-colors -mb-px
              ${tab === t.id
                ? "border-zinc-800 text-zinc-800"
                : "border-transparent text-zinc-400 hover:text-zinc-600"
              }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="fade-in">
        {tab === "ytdlp" ? <YtDlpDownloader /> : <DirectDownloader />}
      </div>
    </div>
  );
}
