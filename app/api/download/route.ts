import { NextRequest, NextResponse } from "next/server";

// Install yt-dlp on Railway via nixpacks
// Add to railway.json or use exec approach

async function tryYtDlp(url: string, quality: string): Promise<string | null> {
  const { execFile } = await import("child_process");
  const { promisify } = await import("util");
  const execFileAsync = promisify(execFile);

  const isAudio = quality === "audio";
  const fmt = isAudio
    ? "bestaudio[ext=m4a]/bestaudio"
    : quality === "video-720"
    ? "bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720][ext=mp4]/best[height<=720]"
    : "bestvideo[height<=480][ext=mp4]+bestaudio[ext=m4a]/best[height<=480][ext=mp4]/best[height<=480]";

  try {
    const { stdout } = await execFileAsync("yt-dlp", [
      "--get-url",
      "-f", fmt,
      "--no-playlist",
      url,
    ], { timeout: 30000 });
    return stdout.trim().split("\n")[0] || null;
  } catch {
    return null;
  }
}

async function tryCobalt(url: string, quality: string): Promise<string | null> {
  const isAudio = quality === "audio";
  const endpoints = [
    "https://cobalt.tools/api/json",
    "https://co.wuk.sh/api/json",
  ];
  for (const ep of endpoints) {
    try {
      const res = await fetch(ep, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({
          url,
          vQuality: quality === "video-720" ? "720" : "480",
          aFormat: "mp3",
          isAudioOnly: isAudio,
        }),
      });
      if (!res.ok) continue;
      const data = await res.json();
      if (data.url) return data.url;
    } catch { continue; }
  }
  return null;
}

function getFallbackUrl(url: string, quality: string): string {
  const enc = encodeURIComponent(url);
  const isAudio = quality === "audio";

  if (url.includes("youtu"))
    return isAudio ? `https://ytmp3.cc/en13/youtube-mp3/?url=${enc}` : `https://yt1s.com/youtube-downloader?q=${enc}`;
  if (url.includes("tiktok"))     return `https://ssstik.io/en?url=${enc}`;
  if (url.includes("instagram"))  return `https://snapinsta.app/?url=${enc}`;
  if (url.includes("twitter") || url.includes("x.com"))
    return `https://twittervideodownloader.com/?url=${enc}`;
  if (url.includes("reddit"))     return `https://rapidsave.com/info?url=${enc}`;
  if (url.includes("facebook") || url.includes("fb.watch"))
    return `https://fdown.net/?q=${enc}`;
  if (url.includes("vimeo"))      return `https://vimeodownloader.net/?url=${enc}`;

  return `https://cobalt.tools/#${enc}`;
}

export async function POST(req: NextRequest) {
  const { url, quality = "video-720" } = await req.json();
  if (!url?.trim()) return NextResponse.json({ error: "URL diperlukan" }, { status: 400 });

  // 1. Try yt-dlp (if installed)
  const ytdlpUrl = await tryYtDlp(url, quality);
  if (ytdlpUrl) {
    return NextResponse.json({ downloadUrl: ytdlpUrl, method: "ytdlp" });
  }

  // 2. Try Cobalt API
  const cobaltUrl = await tryCobalt(url, quality);
  if (cobaltUrl) {
    return NextResponse.json({ downloadUrl: cobaltUrl, method: "cobalt" });
  }

  // 3. Fallback to external service
  const fallback = getFallbackUrl(url, quality);
  return NextResponse.json({ downloadUrl: fallback, method: "fallback", isExternal: true });
}
