import { NextRequest, NextResponse } from "next/server";
import { exec } from "child_process";
import { promisify } from "util";
import { tmpdir } from "os";
import { join } from "path";
import { readFile, unlink, mkdir, readdir, writeFile } from "fs/promises";

const execAsync = promisify(exec);
export const maxDuration = 60;

function detectPlatform(url: string) {
  if (url.includes("youtu"))                          return "youtube";
  if (url.includes("tiktok"))                        return "tiktok";
  if (url.includes("instagram"))                     return "instagram";
  if (url.includes("twitter") || url.includes("x.com")) return "twitter";
  if (url.includes("facebook") || url.includes("fb.watch")) return "facebook";
  return "generic";
}

export async function POST(req: NextRequest) {
  const { url, quality = "video-720" } = await req.json();
  if (!url?.trim()) return NextResponse.json({ error: "URL diperlukan" }, { status: 400 });

  const platform = detectPlatform(url.trim());
  const isAudio  = quality === "audio";
  const h        = quality === "video-720" ? 720 : 480;
  const ytdlp    = "/usr/local/bin/yt-dlp";

  const tmpDir = join(tmpdir(), `dl-${Date.now()}`);
  await mkdir(tmpDir, { recursive: true });
  const outTemplate = join(tmpDir, "out.%(ext)s");

  // Format per platform
  let fmt: string;
  if (isAudio) {
    fmt = "bestaudio[ext=m4a]/bestaudio/best";
  } else if (platform === "youtube") {
    fmt = `best[height<=${h}][ext=mp4]/best[height<=${h}]/best`;
  } else {
    fmt = `best[ext=mp4]/best`;
  }

  // YouTube bot bypass flags (yt-dlp 2025+)
  const ytBypass = platform === "youtube"
    ? [
        "--extractor-args", "youtube:player_client=web,default",
        "--user-agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "--add-header", "Accept-Language:en-US,en;q=0.9",
        "--sleep-interval", "1",
      ].join(" ")
    : "";

  const baseFlags = `--no-playlist --no-warnings --socket-timeout 30`;

  try {
    let cmd: string;
    if (isAudio) {
      cmd = `${ytdlp} ${ytBypass} ${baseFlags} -f "${fmt}" -x --audio-format mp3 --audio-quality 5 -o "${outTemplate}" -- "${url}"`;
    } else {
      cmd = `${ytdlp} ${ytBypass} ${baseFlags} -f "${fmt}" -o "${outTemplate}" -- "${url}"`;
    }

    console.log(`[${platform}] Running download...`);
    await execAsync(cmd, { timeout: 55000 });

    const files = await readdir(tmpDir);
    if (!files.length) throw new Error("File tidak ditemukan setelah download");

    const target   = files[0];
    const filePath = join(tmpDir, target);
    const buf      = await readFile(filePath);
    await unlink(filePath).catch(() => {});

    const ext = target.split(".").pop()?.toLowerCase() ?? "mp4";
    const mime: Record<string, string> = {
      mp4: "video/mp4", webm: "video/webm",
      mp3: "audio/mpeg", m4a: "audio/mp4",
    };

    return new NextResponse(buf, {
      headers: {
        "Content-Type":        mime[ext] ?? "application/octet-stream",
        "Content-Disposition": `attachment; filename="download.${ext}"`,
        "Content-Length":      String(buf.length),
      },
    });

  } catch (err: unknown) {
    const raw  = err instanceof Error ? err.message : String(err);

    // Detect bot-block specifically
    if (raw.includes("Sign in to confirm") || raw.includes("not a bot")) {
      return NextResponse.json({
        error: "YouTube memblokir download dari server cloud. Coba gunakan video dari platform lain (TikTok, Instagram, Twitter/X, Facebook), atau download MP3 saja."
      }, { status: 403 });
    }

    const msg = raw.split("\n")
      .map(l => l.trim())
      .filter(l => l && l.includes("ERROR"))
      .slice(-2).join(" | ")
      .slice(0, 300) || raw.slice(-200);

    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
