import { NextRequest, NextResponse } from "next/server";
import { exec } from "child_process";
import { promisify } from "util";
import { tmpdir } from "os";
import { join } from "path";
import { readFile, unlink, mkdir, readdir } from "fs/promises";

const execAsync = promisify(exec);
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const { url, quality = "video-720" } = await req.json();
  if (!url?.trim()) return NextResponse.json({ error: "URL diperlukan" }, { status: 400 });

  const isAudio = quality === "audio";
  const height = quality === "video-720" ? 720 : 480;

  // Key: use format that's already muxed (no ffmpeg merge needed = much faster)
  // b[height<=X] picks best single-file format with audio+video combined
  const fmt = isAudio
    ? "bestaudio[ext=m4a]/bestaudio"
    : `b[height<=${height}][ext=mp4]/b[height<=${height}]/w`;

  const tmpDir = join(tmpdir(), `dl-${Date.now()}`);
  await mkdir(tmpDir, { recursive: true });
  const outTemplate = join(tmpDir, "video.%(ext)s");

  try {
    const ytdlp = "/usr/local/bin/yt-dlp";
    const cmd = isAudio
      ? `${ytdlp} -f "${fmt}" -x --audio-format mp3 --audio-quality 5 --no-playlist --no-warnings -o "${outTemplate}" "${url}"`
      : `${ytdlp} -f "${fmt}" --no-playlist --no-warnings --no-merge -o "${outTemplate}" "${url}"`;

    await execAsync(cmd, { timeout: 55000 });

    const files = await readdir(tmpDir);
    const target = files[0];
    if (!target) throw new Error("File tidak ditemukan");

    const filePath = join(tmpDir, target);
    const fileBuffer = await readFile(filePath);
    await unlink(filePath).catch(() => {});

    const ext = target.split(".").pop() || "mp4";
    const mimeMap: Record<string, string> = {
      mp4: "video/mp4", webm: "video/webm",
      mp3: "audio/mpeg", m4a: "audio/mp4", ogg: "audio/ogg"
    };

    return new NextResponse(fileBuffer, {
      headers: {
        "Content-Type": mimeMap[ext] || "application/octet-stream",
        "Content-Disposition": `attachment; filename="video.${ext}"`,
        "Content-Length": String(fileBuffer.length),
      },
    });

  } catch (err: unknown) {
    const raw = err instanceof Error ? err.message : String(err);
    const msg = raw.split("\n").filter(l => l.trim()).slice(-2).join(" ").slice(0, 300);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
