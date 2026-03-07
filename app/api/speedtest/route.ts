import { NextRequest, NextResponse } from "next/server";

// Download test: serve a chunk of random bytes
// Upload test: receive bytes and discard
// Ping test: measure RTT

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type");

  if (type === "ping") {
    return NextResponse.json({ pong: true, ts: Date.now() });
  }

  if (type === "download") {
    // Send 5MB of random-ish data
    const size = 5 * 1024 * 1024;
    const buf = Buffer.alloc(size);
    // Fill with pseudo-random to prevent compression
    for (let i = 0; i < size; i += 4) {
      buf.writeUInt32LE(Math.floor(Math.random() * 0xFFFFFFFF), i);
    }
    return new NextResponse(buf, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Length": String(size),
        "Cache-Control": "no-store",
      },
    });
  }

  return NextResponse.json({ error: "Unknown type" }, { status: 400 });
}

export async function POST(req: NextRequest) {
  // Upload test: just consume the body
  const buf = await req.arrayBuffer();
  return NextResponse.json({ received: buf.byteLength, ts: Date.now() });
}
