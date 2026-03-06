import { NextRequest, NextResponse } from "next/server";
import { exec } from "child_process";
import { promisify } from "util";
import { tmpdir } from "os";
import { join } from "path";
import { readFile, unlink, mkdir } from "fs/promises";

const execAsync = promisify(exec);

export async function POST(req: NextRequest) {
  const { url, quality = "video-720" } = await req.json();
  if (!url?.trim()) return NextResponse.json({ error: "URL diperlukan" }, { status: 400 });

  const isAudio = quality === "audio";
  const fmt = isAudio
    ? "bestaudio[ext=m4a]/bestaudio/best"
    : quality === "video-720"
    ? "bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720][ext=mp4]/best[height<=720]"
    : "bestvideo[height<=480][ext=mp4]+bestaudio[ext=m4a]/best[height<=480][ext=mp4]/best[height<=480]";

  const ext = isAudio ? "mp3" : "mp4";
  const tmpDir = join(tmpdir(), "toolbox-dl");
  await mkdir(tmpDir, { recursive: true });
  const outTemplate = join(tmpDir, `%(title).50s.%(ext)s`);

  try {
    // Check yt-dlp availability
    try {
      await execAsync("yt-dlp --version", { timeout: 5000 });
    } catch {
      return NextResponse.json({
        error: "yt-dlp belum tersedia di server. Tunggu Railway selesai redeploy dengan nixpacks.toml baru."
      }, { status: 503 });
    }

    const cmd = isAudio
      ? `yt-dlp -f "${fmt}" -x --audio-format mp3 --audio-quality 0 --no-playlist -o "${outTemplate}" "${url}"`
      : `yt-dlp -f "${fmt}" --merge-output-format mp4 --no-playlist -o "${outTemplate}" "${url}"`;

    const { stdout } = await execAsync(cmd, { timeout: 120000 });

    // Find output file
    const match = stdout.match(/\[(?:download|ExtractAudio)\] Destination: (.+)/);
    const mergeMatch = stdout.match(/\[Merger\] Merging formats into "(.+)"/);
    const destMatch = stdout.match(/\[ExtractAudio\] Destination: (.+)/);
    const filePath = mergeMatch?.[1] || destMatch?.[1] || match?.[1];

    if (!filePath) {
      // Try to find file in tmpDir
      const { stdout: lsOut } = await execAsync(`ls "${tmpDir}"`);
      const files = lsOut.trim().split("\n").filter(f => f.endsWith(`.${ext}`));
      if (!files.length) throw new Error("File hasil download tidak ditemukan");

      const fullPath = join(tmpDir, files[files.length - 1]);
      const fileBuffer = await readFile(fullPath);
      await unlink(fullPath).catch(() => {});

      return new NextResponse(fileBuffer, {
        headers: {
          "Content-Type": isAudio ? "audio/mpeg" : "video/mp4",
          "Content-Disposition": `attachment; filename="${files[files.length - 1]}"`,
          "Content-Length": String(fileBuffer.length),
        },
      });
    }

    const fileBuffer = await readFile(filePath.trim());
    const fileName = filePath.trim().split("/").pop() || `download.${ext}`;
    await unlink(filePath.trim()).catch(() => {});

    return new NextResponse(fileBuffer, {
      headers: {
        "Content-Type": isAudio ? "audio/mpeg" : "video/mp4",
        "Content-Disposition": `attachment; filename="${encodeURIComponent(fileName)}"`,
        "Content-Length": String(fileBuffer.length),
      },
    });

  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Download gagal";
    console.error("Download error:", msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
