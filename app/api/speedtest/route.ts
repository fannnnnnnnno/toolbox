import { NextRequest, NextResponse } from "next/server";

// Pre-generate incompressible buffer at module load (zero runtime overhead)
const MB10 = 10 * 1024 * 1024;
const pool = Buffer.allocUnsafe(MB10);
// LCG + XOR — compressors can't reduce this
for (let i = 0; i < MB10; i++) {
  pool[i] = ((i * 1664525 + 1013904223) >>> 0) ^ (i >> 5) ^ 0xA5;
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type");
  const size = Math.min(parseInt(searchParams.get("size") ?? "10485760"), MB10);

  if (type === "ping") {
    return NextResponse.json({ ts: Date.now() }, {
      headers: { "Cache-Control": "no-store" }
    });
  }

  if (type === "download") {
    return new NextResponse(pool.subarray(0, size), {
      headers: {
        "Content-Type":   "application/octet-stream",
        "Content-Length": String(size),
        "Cache-Control":  "no-store, no-cache, must-revalidate",
        "X-Ts":           String(Date.now()),
      },
    });
  }

  return NextResponse.json({ error: "bad request" }, { status: 400 });
}

export async function POST(req: NextRequest) {
  const t0 = Date.now();
  // Stream-drain the body without buffering into memory
  const reader = req.body?.getReader();
  let bytes = 0;
  if (reader) {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value?.length ?? 0;
    }
  }
  return NextResponse.json({
    received:  bytes,
    serverMs:  Date.now() - t0,
  }, { headers: { "Cache-Control": "no-store" } });
}
