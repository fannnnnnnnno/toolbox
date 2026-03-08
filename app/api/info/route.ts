import { NextRequest, NextResponse } from "next/server";
import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

export async function POST(req: NextRequest) {
  const body = await req.json();
  const url  = body?.url;
  if (!url || typeof url !== "string")
    return NextResponse.json({ error: "URL diperlukan" }, { status: 400 });

  // Validate URL format — prevent arbitrary shell injection
  try { new URL(url); } catch {
    return NextResponse.json({ error: "URL tidak valid" }, { status: 400 });
  }
  if (!url.startsWith("http://") && !url.startsWith("https://"))
    return NextResponse.json({ error: "Hanya URL http/https" }, { status: 400 });

  try {
    // Use execFile (array args) — NO shell interpolation, safe against injection
    const { stdout } = await execFileAsync(
      "/usr/local/bin/yt-dlp",
      ["--dump-json", "--no-playlist", "--", url],
      { timeout: 30000 }
    );
    const info = JSON.parse(stdout);
    return NextResponse.json({
      title:     info.title ?? "Unknown",
      thumbnail: info.thumbnail ?? null,
      duration:  info.duration ?? 0,
      uploader:  info.uploader ?? info.channel ?? null,
      platform:  info.extractor_key ?? null,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Gagal";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
