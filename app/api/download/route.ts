import { NextRequest, NextResponse } from "next/server";
import { execFile } from "child_process";
import { promisify } from "util";
import { tmpdir } from "os";
import { join } from "path";
import { readFile, unlink, mkdir, readdir, stat } from "fs/promises";

const execFileAsync = promisify(execFile);
export const maxDuration = 60;

// Only allow known-safe platforms
const ALLOWED_PLATFORMS = ["tiktok.com", "vm.tiktok.com", "vt.tiktok.com", "instagram.com"];
const MAX_FILE_SIZE = 200 * 1024 * 1024; // 200MB limit

function isSafeUrl(url: string): boolean {
  try {
    const u = new URL(url);
    // Must be https
    if (u.protocol !== "https:") return false;
    // Must be from allowed platform
    if (!ALLOWED_PLATFORMS.some(p => u.hostname === p || u.hostname.endsWith("." + p))) return false;
    return true;
  } catch { return false; }
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const url  = body?.url;

  if (!url || typeof url !== "string")
    return NextResponse.json({ error: "URL diperlukan" }, { status: 400 });

  // Strict URL validation — only allow TikTok & Instagram
  if (!isSafeUrl(url))
    return NextResponse.json({ error: "Hanya mendukung TikTok dan Instagram (https)" }, { status: 400 });

  const isTikTok    = url.includes("tiktok.com");
  const isInstagram = url.includes("instagram.com");
  const ytdlp       = "/usr/local/bin/yt-dlp";

  // Unique isolated temp dir per request
  const tmpDir = join(tmpdir(), `dl-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  await mkdir(tmpDir, { recursive: true });
  const outTemplate = join(tmpDir, "out.%(ext)s");

  const args: string[] = [];

  if (isInstagram) {
    args.push("--user-agent", "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1");
  }
  if (isTikTok) {
    args.push("--extractor-args", "tiktok:api_hostname=api22-normal-c-useast2a.tiktokv.com");
  }

  args.push(
    "-f", "best[ext=mp4]/best",
    "--recode-video", "mp4",
    "--postprocessor-args", "ffmpeg:-vcodec libx264 -acodec aac -crf 23 -preset fast -pix_fmt yuv420p",
    "--no-playlist",
    "--no-warnings",
    "--socket-timeout", "30",
    "--max-filesize", "200m",  // reject oversized files before download
    "-o", outTemplate,
    "--", url.trim()   // "--" prevents URL from being parsed as arg
  );

  try {
    await execFileAsync(ytdlp, args, { timeout: 55000, maxBuffer: 10 * 1024 * 1024 });

    const files = await readdir(tmpDir);
    if (!files.length) throw new Error("File tidak ditemukan setelah download");

    const target   = files.find(f => f.endsWith(".mp4")) ?? files[0];
    const filePath = join(tmpDir, target);

    // Safety check: ensure path is inside our tmpDir (path traversal prevention)
    if (!filePath.startsWith(tmpDir)) throw new Error("Path tidak valid");

    // Check file size
    const { size } = await stat(filePath);
    if (size > MAX_FILE_SIZE) {
      await unlink(filePath).catch(() => {});
      return NextResponse.json({ error: "File terlalu besar (maks 200MB)" }, { status: 413 });
    }

    const buf = await readFile(filePath);
    await unlink(filePath).catch(() => {});

    const ext = target.split(".").pop()?.toLowerCase() ?? "mp4";
    const MIME: Record<string, string> = { mp4: "video/mp4", mp3: "audio/mpeg", m4a: "audio/mp4" };

    return new NextResponse(buf, {
      headers: {
        "Content-Type":        MIME[ext] ?? "application/octet-stream",
        "Content-Disposition": `attachment; filename="download.${ext}"`,
        "Content-Length":      String(buf.length),
        // Prevent browsers from caching downloaded files
        "Cache-Control":       "no-store",
      },
    });

  } catch (err: unknown) {
    const raw = err instanceof Error ? err.message : String(err);
    // Don't leak internal error details to client
    const isPrivate = raw.includes("tmpdir") || raw.includes("/usr/") || raw.includes("execFile");
    return NextResponse.json(
      { error: isPrivate ? "Download gagal. Coba lagi." : raw.slice(0, 200) },
      { status: 500 }
    );
  }
}
