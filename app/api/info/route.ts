import { NextRequest, NextResponse } from "next/server";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

export async function POST(req: NextRequest) {
  const { url } = await req.json();
  if (!url) return NextResponse.json({ error: "URL diperlukan" }, { status: 400 });

  try {
    await execAsync("yt-dlp --version");
  } catch {
    return NextResponse.json({
      error: "yt-dlp tidak ditemukan. Install dulu: pip install yt-dlp",
      install: true,
    }, { status: 500 });
  }

  try {
    const { stdout } = await execAsync(
      `yt-dlp --dump-json --no-playlist "${url}"`,
      { timeout: 30000 }
    );
    const info = JSON.parse(stdout);
    return NextResponse.json({
      title: info.title || "Unknown",
      thumbnail: info.thumbnail || null,
      duration: info.duration || 0,
      uploader: info.uploader || info.channel || null,
      platform: info.extractor_key || null,
      formats: (info.formats || [])
        .filter((f: { height?: number; vcodec?: string; acodec?: string }) =>
          f.height && f.vcodec !== "none"
        )
        .map((f: { height?: number; ext?: string; format_note?: string }) => ({
          height: f.height,
          ext: f.ext,
          note: f.format_note,
        }))
        .filter(
          (f: { height: number }, i: number, arr: { height: number }[]) =>
            arr.findIndex((x) => x.height === f.height) === i
        )
        .sort((a: { height: number }, b: { height: number }) => b.height - a.height)
        .slice(0, 5),
      hasAudio: info.formats?.some(
        (f: { acodec?: string; vcodec?: string }) =>
          f.acodec !== "none" && f.vcodec === "none"
      ) ?? true,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Gagal mengambil info";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
