"use client";
import { useState } from "react";

function detectPlatform(url: string) {
  if (url.includes("tiktok"))    return "TikTok";
  if (url.includes("instagram")) return "Instagram";
  return null;
}

export default function DownloaderApp() {
  const [url, setUrl]       = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError]   = useState("");
  const [done, setDone]     = useState(false);

  const platform = detectPlatform(url);

  const download = async () => {
    if (!url.trim() || !platform) return;
    setLoading(true); setError(""); setDone(false);
    try {
      const res = await fetch("/api/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim(), quality: "video" }),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "Download gagal");
      }
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "download.mp4";
      document.body.appendChild(a); a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(a.href);
      setDone(true);
      setUrl("");
      setTimeout(() => setDone(false), 4000);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Gagal");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-sm mx-auto p-6 space-y-4">

      {/* Header info */}
      <div className="flex gap-2 justify-center">
        {["♪ TikTok", "◈ Instagram Reels"].map(p => (
          <span key={p} className="text-xs bg-zinc-100 text-zinc-500 px-3 py-1 rounded-full">{p}</span>
        ))}
      </div>

      {/* URL Input */}
      <div className="relative">
        <input
          value={url}
          onChange={e => { setUrl(e.target.value); setError(""); setDone(false); }}
          onKeyDown={e => e.key === "Enter" && download()}
          placeholder="Paste link TikTok atau Instagram..."
          className="w-full border border-zinc-200 rounded-2xl px-4 py-3.5 text-sm bg-zinc-50 focus:outline-none focus:ring-2 focus:ring-zinc-300 pr-10"
        />
        {url && (
          <button onClick={() => { setUrl(""); setError(""); }}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 text-xl leading-none">×</button>
        )}
      </div>

      {/* Platform detected badge */}
      {platform && (
        <div className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium ${
          platform === "TikTok" ? "bg-zinc-100 text-zinc-700" : "bg-pink-50 text-pink-600"
        }`}>
          <span>{platform === "TikTok" ? "♪" : "◈"}</span>
          <span>{platform} terdeteksi</span>
          <span className="ml-auto">✓</span>
        </div>
      )}

      {/* Wrong platform warning */}
      {url.trim() && !platform && (
        <p className="text-xs text-amber-600 text-center">⚠️ Hanya mendukung TikTok & Instagram</p>
      )}

      {/* Loading */}
      {loading && (
        <div className="flex items-center gap-3 bg-zinc-50 border border-zinc-200 rounded-2xl px-4 py-3">
          <span className="animate-spin text-xl inline-block">⟳</span>
          <div>
            <p className="text-sm font-medium text-zinc-700">Mengunduh video...</p>
            <p className="text-xs text-zinc-400">Mohon tunggu beberapa detik</p>
          </div>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="bg-red-50 border border-red-100 rounded-2xl px-4 py-3">
          <p className="text-red-500 text-sm">{error}</p>
        </div>
      )}

      {/* Success */}
      {done && (
        <div className="bg-emerald-50 border border-emerald-100 rounded-2xl px-4 py-3 flex items-center gap-2">
          <span>✅</span>
          <p className="text-emerald-700 text-sm font-medium">Video tersimpan di Downloads!</p>
        </div>
      )}

      {/* Download button */}
      <button
        onClick={download}
        disabled={loading || !platform}
        className="w-full bg-zinc-800 text-white rounded-2xl py-4 text-sm font-semibold hover:bg-zinc-700 active:scale-[0.98] transition-all disabled:opacity-40 flex items-center justify-center gap-2 shadow-md"
      >
        {loading
          ? <><span className="animate-spin inline-block">⟳</span> Mengunduh...</>
          : <>↓ Download Video</>}
      </button>

      <p className="text-center text-xs text-zinc-300">Tanpa watermark · MP4</p>
    </div>
  );
}
