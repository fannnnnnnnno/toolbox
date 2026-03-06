import { NextRequest, NextResponse } from "next/server";
import { exec } from "child_process";
import { promisify } from "util";
import path from "path";
import fs from "fs";
import os from "os";

const execAsync = promisify(exec);

export async function POST(req: NextRequest) {
  const { url, type } = await req.json();

  if (!url) return NextResponse.json({ error: "URL diperlukan" }, { status: 400 });

  // Check yt-dlp installed
  try {
    await execAsync("yt-dlp --version");
  } catch {
    return NextResponse.json({
      error: "yt-dlp tidak ditemukan. Install dulu: pip install yt-dlp",
      install: true,
    }, { status: 500 });
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "toolbox-"));
  const outTemplate = path.join(tmpDir, "%(title)s.%(ext)s");

  try {
    // Build yt-dlp command based on type
    let cmd = "";
    if (type === "audio") {
      cmd = `yt-dlp -x --audio-format mp3 --audio-quality 0 -o "${outTemplate}" "${url}"`;
    } else if (type === "video-best") {
      cmd = `yt-dlp -f "bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best" -o "${outTemplate}" "${url}"`;
    } else if (type === "video-720") {
      cmd = `yt-dlp -f "bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720][ext=mp4]/best" -o "${outTemplate}" "${url}"`;
    } else if (type === "video-480") {
      cmd = `yt-dlp -f "bestvideo[height<=480][ext=mp4]+bestaudio[ext=m4a]/best[height<=480][ext=mp4]/best" -o "${outTemplate}" "${url}"`;
    } else {
      cmd = `yt-dlp -o "${outTemplate}" "${url}"`;
    }

    await execAsync(cmd, { timeout: 120000 });

    // Find output file
    const files = fs.readdirSync(tmpDir);
    if (files.length === 0) throw new Error("File tidak ditemukan setelah download");

    const filePath = path.join(tmpDir, files[0]);
    const fileBuffer = fs.readFileSync(filePath);
    const ext = path.extname(files[0]).toLowerCase();

    const mimeMap: Record<string, string> = {
      ".mp4": "video/mp4", ".webm": "video/webm", ".mkv": "video/x-matroska",
      ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".ogg": "audio/ogg",
      ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp",
    };

    const mime = mimeMap[ext] || "application/octet-stream";

    // Cleanup
    fs.rmSync(tmpDir, { recursive: true, force: true });

    return new NextResponse(fileBuffer, {
      headers: {
        "Content-Type": mime,
        "Content-Disposition": `attachment; filename="${encodeURIComponent(files[0])}"`,
        "Content-Length": String(fileBuffer.length),
      },
    });
  } catch (err: unknown) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    const message = err instanceof Error ? err.message : "Download gagal";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
