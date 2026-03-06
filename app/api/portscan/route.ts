import { NextRequest, NextResponse } from "next/server";
import net from "net";

const COMMON_PORTS: { port: number; service: string }[] = [
  { port: 21,   service: "FTP" },
  { port: 22,   service: "SSH" },
  { port: 23,   service: "Telnet" },
  { port: 25,   service: "SMTP" },
  { port: 53,   service: "DNS" },
  { port: 80,   service: "HTTP" },
  { port: 110,  service: "POP3" },
  { port: 135,  service: "RPC" },
  { port: 139,  service: "NetBIOS" },
  { port: 143,  service: "IMAP" },
  { port: 443,  service: "HTTPS" },
  { port: 445,  service: "SMB" },
  { port: 993,  service: "IMAPS" },
  { port: 995,  service: "POP3S" },
  { port: 1433, service: "MSSQL" },
  { port: 1521, service: "Oracle" },
  { port: 3000, service: "Dev Server" },
  { port: 3306, service: "MySQL" },
  { port: 3389, service: "RDP" },
  { port: 5432, service: "PostgreSQL" },
  { port: 5900, service: "VNC" },
  { port: 6379, service: "Redis" },
  { port: 8080, service: "HTTP Alt" },
  { port: 8443, service: "HTTPS Alt" },
  { port: 27017,service: "MongoDB" },
];

function scanPort(host: string, port: number, timeout = 1500): Promise<boolean> {
  return new Promise((resolve) => {
    const sock = new net.Socket();
    let done = false;
    const finish = (open: boolean) => {
      if (done) return;
      done = true;
      sock.destroy();
      resolve(open);
    };
    sock.setTimeout(timeout);
    sock.on("connect", () => finish(true));
    sock.on("timeout", () => finish(false));
    sock.on("error", () => finish(false));
    sock.connect(port, host);
  });
}

export async function POST(req: NextRequest) {
  const { host, ports, mode = "common" } = await req.json();
  if (!host?.trim()) return NextResponse.json({ error: "Host diperlukan" }, { status: 400 });

  const safeHost = host.trim().replace(/[^a-zA-Z0-9.\-_:]/g, "");

  let portsToScan: { port: number; service: string }[] = [];

  if (mode === "custom" && ports) {
    // Parse custom ports like "80,443,8080" or "1-1024"
    const parts = String(ports).split(",");
    for (const p of parts) {
      const range = p.trim().match(/^(\d+)-(\d+)$/);
      if (range) {
        const from = parseInt(range[1]);
        const to   = Math.min(parseInt(range[2]), from + 200); // max 200 range
        for (let i = from; i <= to; i++) {
          portsToScan.push({ port: i, service: "Custom" });
        }
      } else {
        const n = parseInt(p.trim());
        if (!isNaN(n) && n > 0 && n <= 65535) {
          portsToScan.push({ port: n, service: "Custom" });
        }
      }
    }
  } else {
    portsToScan = COMMON_PORTS;
  }

  // Scan in batches of 20 concurrent
  const results: { port: number; service: string; open: boolean }[] = [];
  const BATCH = 20;

  for (let i = 0; i < portsToScan.length; i += BATCH) {
    const batch = portsToScan.slice(i, i + BATCH);
    const batchResults = await Promise.all(
      batch.map(async ({ port, service }) => ({
        port, service, open: await scanPort(safeHost, port),
      }))
    );
    results.push(...batchResults);
  }

  const open   = results.filter(r => r.open);
  const closed = results.filter(r => !r.open);

  return NextResponse.json({
    host: safeHost,
    scanned: results.length,
    open: open.length,
    results: open,    // only return open ports for brevity
    all: results,
    closed: closed.length,
  });
}
