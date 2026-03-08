import { NextRequest, NextResponse } from "next/server";
import net from "net";

// Block private/loopback ranges (SSRF protection)
const BLOCKED = [
  /^127\./, /^10\./, /^192\.168\./, /^172\.(1[6-9]|2\d|3[01])\./,
  /^169\.254\./, /^0\.0\.0\.0/, /^::1$/, /^fc00:/i, /^fe80:/i,
  /^localhost$/i, /^metadata\.google\.internal$/i,
];

function isPrivate(host: string) { return BLOCKED.some(r => r.test(host)); }

function tcpPing(host: string, port = 80, timeout = 3000): Promise<number | null> {
  return new Promise((resolve) => {
    const start = Date.now();
    const sock  = new net.Socket();
    let done    = false;
    const fin   = (ok: boolean) => { if (done) return; done = true; sock.destroy(); resolve(ok ? Date.now()-start : null); };
    sock.setTimeout(timeout);
    sock.on("connect", () => fin(true));
    sock.on("timeout",  () => fin(false));
    sock.on("error",    () => fin(false));
    sock.connect(port, host);
  });
}

async function httpPing(host: string, timeout = 4000): Promise<number | null> {
  const start = Date.now();
  try {
    const ctrl  = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    const url   = host.startsWith("http") ? host : `https://${host}`;
    await fetch(url, { method: "HEAD", signal: ctrl.signal, redirect: "follow" });
    clearTimeout(timer);
    return Date.now() - start;
  } catch { return null; }
}

const PORTS = [80, 443, 22, 53, 8080];

export async function POST(req: NextRequest) {
  const body = await req.json();
  const host  = String(body?.host ?? "").trim();
  const count = Math.min(Math.max(parseInt(body?.count ?? "4"), 1), 10); // max 10 pings

  if (!host) return NextResponse.json({ error: "Host diperlukan" }, { status: 400 });
  if (host.length > 253) return NextResponse.json({ error: "Host terlalu panjang" }, { status: 400 });

  const safeHost = host.replace(/[^a-zA-Z0-9.\-_:]/g, "");
  if (!safeHost) return NextResponse.json({ error: "Host tidak valid" }, { status: 400 });
  if (isPrivate(safeHost)) return NextResponse.json({ error: "Host private/lokal tidak diizinkan" }, { status: 403 });

  let openPort = 80;
  for (const p of PORTS) {
    const t = await tcpPing(safeHost, p, 1200);
    if (t !== null) { openPort = p; break; }
  }

  const times: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = await tcpPing(safeHost, openPort, 3000);
    if (t !== null) times.push(t);
    await new Promise(r => setTimeout(r, 200));
  }

  if (times.length === 0) {
    for (let i = 0; i < count; i++) {
      const t = await httpPing(safeHost);
      if (t !== null) times.push(t);
    }
  }

  const alive = times.length > 0;
  return NextResponse.json({
    host: safeHost,
    method: `TCP :${openPort}`,
    sent: count, recv: times.length,
    loss: Math.round(((count - times.length) / count) * 100),
    times,
    avg:   alive ? parseFloat((times.reduce((a,b)=>a+b,0)/times.length).toFixed(2)) : null,
    min:   alive ? Math.min(...times) : null,
    max:   alive ? Math.max(...times) : null,
    alive,
  });
}
