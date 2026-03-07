import { NextRequest, NextResponse } from "next/server";
import { execFile } from "child_process";
import { promisify } from "util";
import { tmpdir } from "os";
import { join } from "path";
import { readFile, unlink, mkdir, readdir } from "fs/promises";

const execFileAsync = promisify(execFile);
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const { url, quality = "video" } = await req.json();
  if (!url?.trim()) return NextResponse.json({ error: "URL diperlukan" }, { status: 400 });

  const isTikTok    = url.includes("tiktok");
  const isInstagram = url.includes("instagram");

  if (!isTikTok && !isInstagram) {
    return NextResponse.json({ error: "Hanya mendukung TikTok dan Instagram" }, { status: 400 });
  }

  const isAudio = quality === "audio";
  const ytdlp   = "/usr/local/bin/yt-dlp";

  const tmpDir = join(tmpdir(), `dl-${Date.now()}`);
  await mkdir(tmpDir, { recursive: true });
  const outTemplate = join(tmpDir, "out.%(ext)s");

  const args: string[] = [];

  // Instagram needs user agent
  if (isInstagram) {
    args.push("--user-agent", "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1");
  }

  // TikTok: prefer no-watermark format
  if (isTikTok) {
    args.push("--extractor-args", "tiktok:api_hostname=api22-normal-c-useast2a.tiktokv.com");
  }

  if (isAudio) {
    args.push("-f", "bestaudio/best");
    args.push("-x", "--audio-format", "mp3", "--audio-quality", "0");
  } else {
    args.push("-f", "best[ext=mp4]/best");
  }

  args.push("--no-playlist", "--no-warnings", "--socket-timeout", "30");
  args.push("-o", outTemplate);
  args.push("--", url.trim());

  try {
    await execFileAsync(ytdlp, args, { timeout: 55000 });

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
    const raw = err instanceof Error ? err.message : String(err);
    const msg = raw.split("\n")
      .map(l => l.trim())
      .filter(l => l.includes("ERROR"))
      .slice(-2).join(" | ")
      .slice(0, 300) || raw.slice(-200);
    return NextResponse.json({ error: msg || "Download gagal" }, { status: 500 });
  }
}
