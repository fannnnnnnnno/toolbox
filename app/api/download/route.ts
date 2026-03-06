import { NextRequest, NextResponse } from "next/server";
import { exec } from "child_process";
import { promisify } from "util";
import { tmpdir } from "os";
import { join } from "path";
import { readFile, unlink, mkdir, readdir } from "fs/promises";

const execAsync = promisify(exec);

async function findYtDlp(): Promise<string | null> {
  const candidates = ["yt-dlp", "/usr/bin/yt-dlp", "/usr/local/bin/yt-dlp", "/root/.local/bin/yt-dlp"];
  for (const bin of candidates) {
    try {
      await execAsync(`${bin} --version`, { timeout: 5000 });
      return bin;
    } catch { continue; }
  }
  return null;
}

export async function POST(req: NextRequest) {
  const { url, quality = "video-720" } = await req.json();
  if (!url?.trim()) return NextResponse.json({ error: "URL diperlukan" }, { status: 400 });

  const ytdlp = await findYtDlp();
  if (!ytdlp) {
    return NextResponse.json({
      error: "yt-dlp belum tersedia. Pastikan nixpacks.toml sudah di-push dan Railway sudah redeploy."
    }, { status: 503 });
  }

  const isAudio = quality === "audio";
  const fmt = isAudio
    ? "bestaudio[ext=m4a]/bestaudio/best"
    : quality === "video-720"
    ? "bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720][ext=mp4]/best[height<=720]"
    : "bestvideo[height<=480][ext=mp4]+bestaudio[ext=m4a]/best[height<=480][ext=mp4]/best[height<=480]";

  const tmpDir = join(tmpdir(), `toolbox-${Date.now()}`);
  await mkdir(tmpDir, { recursive: true });
  const outTemplate = join(tmpDir, "%(title).60s.%(ext)s");

  try {
    const cmd = isAudio
      ? `${ytdlp} -f "${fmt}" -x --audio-format mp3 --audio-quality 0 --no-playlist -o "${outTemplate}" "${url}"`
      : `${ytdlp} -f "${fmt}" --merge-output-format mp4 --no-playlist -o "${outTemplate}" "${url}"`;

    await execAsync(cmd, { timeout: 180000 });

    // Find output file
    const files = await readdir(tmpDir);
    const target = files.find(f => f.endsWith(isAudio ? ".mp3" : ".mp4")) || files[0];
    if (!target) throw new Error("File tidak ditemukan setelah download");

    const filePath = join(tmpDir, target);
    const fileBuffer = await readFile(filePath);
    await unlink(filePath).catch(() => {});

    return new NextResponse(fileBuffer, {
      headers: {
        "Content-Type": isAudio ? "audio/mpeg" : "video/mp4",
        "Content-Disposition": `attachment; filename="${encodeURIComponent(target)}"`,
        "Content-Length": String(fileBuffer.length),
      },
    });

  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Download gagal";
    // Clean stderr noise
    const clean = msg.replace(/\[download\].*\r/g, "").split("\n").slice(-3).join(" ").trim();
    return NextResponse.json({ error: clean || msg }, { status: 500 });
  }
}
