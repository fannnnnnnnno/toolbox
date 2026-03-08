import { NextRequest, NextResponse } from "next/server";
import net from "net";

const COMMON_PORTS: { port: number; service: string }[] = [
  { port: 21,    service: "FTP" },        { port: 22,    service: "SSH" },
  { port: 23,    service: "Telnet" },     { port: 25,    service: "SMTP" },
  { port: 53,    service: "DNS" },        { port: 80,    service: "HTTP" },
  { port: 110,   service: "POP3" },       { port: 143,   service: "IMAP" },
  { port: 443,   service: "HTTPS" },      { port: 445,   service: "SMB" },
  { port: 993,   service: "IMAPS" },      { port: 995,   service: "POP3S" },
  { port: 1433,  service: "MSSQL" },      { port: 3000,  service: "Dev" },
  { port: 3306,  service: "MySQL" },      { port: 3389,  service: "RDP" },
  { port: 5432,  service: "PostgreSQL" }, { port: 5900,  service: "VNC" },
  { port: 6379,  service: "Redis" },      { port: 8080,  service: "HTTP Alt" },
  { port: 8443,  service: "HTTPS Alt" },  { port: 27017, service: "MongoDB" },
];

// Block private/loopback/link-local ranges to prevent SSRF
const BLOCKED_RANGES = [
  /^127\./,          // loopback
  /^10\./,           // RFC1918
  /^192\.168\./,     // RFC1918
  /^172\.(1[6-9]|2\d|3[01])\./,  // RFC1918
  /^169\.254\./,     // link-local
  /^::1$/,           // IPv6 loopback
  /^fc00:/i,         // IPv6 ULA
  /^fe80:/i,         // IPv6 link-local
  /^localhost$/i,
  /^0\.0\.0\.0/,
  /^metadata\.google\.internal$/i,  // GCP metadata
];

function isPrivateHost(host: string): boolean {
  return BLOCKED_RANGES.some(rx => rx.test(host));
}

function scanPort(host: string, port: number, timeout = 1200): Promise<boolean> {
  return new Promise((resolve) => {
    const sock = new net.Socket();
    let done = false;
    const finish = (open: boolean) => { if (done) return; done = true; sock.destroy(); resolve(open); };
    sock.setTimeout(timeout);
    sock.on("connect", () => finish(true));
    sock.on("timeout",  () => finish(false));
    sock.on("error",    () => finish(false));
    sock.connect(port, host);
  });
}

export async function POST(req: NextRequest) {
  const { host, ports, mode = "common" } = await req.json();
  if (!host?.trim()) return NextResponse.json({ error: "Host diperlukan" }, { status: 400 });

  const safeHost = host.trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0];

  // Block private/internal IP scanning (SSRF protection)
  if (isPrivateHost(safeHost)) {
    return NextResponse.json({ error: "Scanning IP private/lokal tidak diizinkan" }, { status: 403 });
  }

  let portsToScan: { port: number; service: string }[] = [];
  if (mode === "custom" && ports) {
    const parts = String(ports).split(",").slice(0, 50); // max 50 custom ports
    for (const p of parts) {
      const range = p.trim().match(/^(\d+)-(\d+)$/);
      if (range) {
        const from = parseInt(range[1]);
        const to   = Math.min(parseInt(range[2]), from + 100); // max 100 port range
        for (let i = from; i <= to; i++) portsToScan.push({ port: i, service: "Custom" });
      } else {
        const n = parseInt(p.trim());
        if (!isNaN(n) && n >= 1 && n <= 65535) portsToScan.push({ port: n, service: "Custom" });
      }
    }
    if (!portsToScan.length)
      return NextResponse.json({ error: "Port tidak valid" }, { status: 400 });
  } else {
    portsToScan = COMMON_PORTS;
  }

  // Scan in batches of 15 concurrent
  const results: { port: number; service: string; open: boolean }[] = [];
  for (let i = 0; i < portsToScan.length; i += 15) {
    const batch = portsToScan.slice(i, i + 15);
    const res = await Promise.all(batch.map(({ port, service }) =>
      scanPort(safeHost, port).then(open => ({ port, service, open }))
    ));
    results.push(...res);
  }

  return NextResponse.json({
    host: safeHost,
    scanned: results.length,
    open: results.filter(r => r.open).length,
    results: results.filter(r => r.open),
    closed: results.filter(r => !r.open).length,
  });
}
