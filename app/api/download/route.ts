import { NextRequest, NextResponse } from "next/server";
import { exec } from "child_process";
import { promisify } from "util";
import { tmpdir } from "os";
import { join } from "path";
import { readFile, unlink, mkdir, readdir } from "fs/promises";

const execAsync = promisify(exec);

export const maxDuration = 60; // 60s max for Vercel/Railway

export async function POST(req: NextRequest) {
  const { url, quality = "video-720" } = await req.json();
  if (!url?.trim()) return NextResponse.json({ error: "URL diperlukan" }, { status: 400 });

  const isAudio = quality === "audio";

  // For audio: use fast mp3 extraction
  // For video: limit to smaller format to reduce time
  const fmt = isAudio
    ? "bestaudio[ext=m4a]/bestaudio/best"
    : quality === "video-720"
    ? "best[height<=720][ext=mp4]/best[height<=720]/best"
    : "best[height<=480][ext=mp4]/best[height<=480]/best";

  const tmpDir = join(tmpdir(), `dl-${Date.now()}`);
  await mkdir(tmpDir, { recursive: true });
  const outTemplate = join(tmpDir, "%(title).50s.%(ext)s");

  try {
    const cmd = isAudio
      ? `/usr/local/bin/yt-dlp -f "${fmt}" -x --audio-format mp3 --audio-quality 5 --no-playlist --no-warnings -o "${outTemplate}" "${url}"`
      : `/usr/local/bin/yt-dlp -f "${fmt}" --no-playlist --no-warnings --merge-output-format mp4 -o "${outTemplate}" "${url}"`;

    console.log("Running:", cmd);
    const { stdout, stderr } = await execAsync(cmd, { timeout: 55000 });
    console.log("stdout:", stdout.slice(-300));
    if (stderr) console.log("stderr:", stderr.slice(-300));

    const files = await readdir(tmpDir);
    console.log("Files in tmpDir:", files);

    const ext = isAudio ? ".mp3" : ".mp4";
    const target = files.find(f => f.endsWith(ext)) 
      || files.find(f => f.endsWith(".m4a"))
      || files.find(f => f.endsWith(".webm"))
      || files[0];

    if (!target) throw new Error("File tidak ditemukan setelah download");

    const filePath = join(tmpDir, target);
    const fileBuffer = await readFile(filePath);
    await unlink(filePath).catch(() => {});

    const mimeType = isAudio ? "audio/mpeg" : "video/mp4";
    const safeFilename = target.replace(/[^\w\s.\-]/g, "_");

    return new NextResponse(fileBuffer, {
      headers: {
        "Content-Type": mimeType,
        "Content-Disposition": `attachment; filename="${encodeURIComponent(safeFilename)}"`,
        "Content-Length": String(fileBuffer.length),
      },
    });

  } catch (err: unknown) {
    const raw = err instanceof Error ? err.message : String(err);
    // Extract meaningful error
    const lines = raw.split("\n").filter(l => l.includes("ERROR") || l.includes("error"));
    const msg = lines[0] || raw.slice(-200);
    console.error("Download error:", msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
