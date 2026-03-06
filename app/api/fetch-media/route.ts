import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const { url } = await req.json();
  if (!url) return NextResponse.json({ error: "URL diperlukan" }, { status: 400 });

  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
    });

    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const contentType = response.headers.get("content-type") || "application/octet-stream";
    const contentLength = response.headers.get("content-length");

    // Only allow media types
    const allowed = ["image/", "video/", "audio/"];
    if (!allowed.some((t) => contentType.startsWith(t))) {
      return NextResponse.json({ error: "URL bukan file media (image/video/audio)" }, { status: 400 });
    }

    const buffer = await response.arrayBuffer();

    // Guess filename from URL
    const urlPath = new URL(url).pathname;
    const filename = urlPath.split("/").pop() || "download";

    return new NextResponse(buffer, {
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${filename}"`,
        ...(contentLength ? { "Content-Length": contentLength } : {}),
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Download gagal";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
