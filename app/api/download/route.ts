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
  const height  = quality === "video-720" ? 720 : 480;

  /*
   * Format strategy — avoid ffmpeg merge (too slow):
   *   [vcodec^=avc1]  = H.264 video (always muxed with audio in mp4)
   *   [acodec!=none]  = must have audio track
   *   /worst          = absolute fallback
   */
  const fmt = isAudio
    ? "bestaudio[ext=m4a]/bestaudio"
    : `bestvideo[height<=${height}][ext=mp4][vcodec^=avc][acodec!=none]/best[height<=${height}][ext=mp4]/best[height<=${height}]/worst`;

  const tmpDir = join(tmpdir(), `dl-${Date.now()}`);
  await mkdir(tmpDir, { recursive: true });
  const outTemplate = join(tmpDir, "out.%(ext)s");
  const ytdlp = "/usr/local/bin/yt-dlp";

  try {
    let cmd: string;
    if (isAudio) {
      cmd = `${ytdlp} -f "${fmt}" -x --audio-format mp3 --audio-quality 5 --no-playlist --no-warnings -o "${outTemplate}" -- "${url}"`;
    } else {
      // --recode-video mp4 hanya jika bukan mp4, tapi kita sudah filter ext=mp4
      cmd = `${ytdlp} -f "${fmt}" --no-playlist --no-warnings -o "${outTemplate}" -- "${url}"`;
    }

    console.log("[download] cmd:", cmd);
    await execAsync(cmd, { timeout: 55000 });

    const files = await readdir(tmpDir);
    console.log("[download] files:", files);
    if (!files.length) throw new Error("Tidak ada file hasil download");

    const target   = files[0];
    const filePath = join(tmpDir, target);
    const buf      = await readFile(filePath);
    await unlink(filePath).catch(() => {});

    const ext = target.split(".").pop()?.toLowerCase() ?? "mp4";
    const mime: Record<string, string> = {
      mp4: "video/mp4", webm: "video/webm", mkv: "video/x-matroska",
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
    // Show last meaningful line
    const msg = raw.split("\n")
      .map(l => l.trim())
      .filter(l => l && !l.startsWith("Usage:"))
      .slice(-3).join(" | ")
      .slice(0, 400);
    console.error("[download] error:", msg);
    return NextResponse.json({ error: msg || "Download gagal" }, { status: 500 });
  }
}
