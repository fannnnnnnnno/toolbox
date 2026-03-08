import { NextRequest, NextResponse } from "next/server";

export const dynamic   = "force-dynamic";
export const maxDuration = 60; // allow long upload/download sessions

// Pre-generate incompressible 25MB pool at module load (zero runtime cost)
const MB25 = 25 * 1024 * 1024;
const pool = Buffer.allocUnsafe(MB25);
for (let i = 0; i < MB25; i++) {
  pool[i] = ((i * 1664525 + 1013904223) >>> 0) ^ (i >> 5) ^ 0xA5;
}

const CORS_HEADERS = {
  "Access-Control-Allow-Origin":  "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control":                "no-store, no-cache",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type");
  const size = Math.min(parseInt(searchParams.get("size") ?? "10485760"), MB25);

  if (type === "ping") {
    return NextResponse.json({ ts: Date.now() }, { headers: CORS_HEADERS });
  }

  if (type === "download") {
    return new NextResponse(pool.subarray(0, size), {
      headers: {
        ...CORS_HEADERS,
        "Content-Type":   "application/octet-stream",
        "Content-Length": String(size),
      },
    });
  }

  return NextResponse.json({ error: "bad request" }, { status: 400, headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  // Stream-drain without buffering — supports uploads of any size
  let bytes = 0;
  try {
    const reader = req.body?.getReader();
    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value?.length ?? 0;
      }
    }
  } catch { /* client disconnected */ }
  return NextResponse.json({ received: bytes, ts: Date.now() }, { headers: CORS_HEADERS });
}
