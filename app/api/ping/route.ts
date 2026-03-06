import { NextRequest, NextResponse } from "next/server";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

export async function POST(req: NextRequest) {
  const { host, count = 4 } = await req.json();
  if (!host?.trim()) return NextResponse.json({ error: "Host diperlukan" }, { status: 400 });

  const safeHost = host.trim().replace(/[^a-zA-Z0-9.\-_:]/g, "");
  if (!safeHost) return NextResponse.json({ error: "Host tidak valid" }, { status: 400 });

  const isWin = process.platform === "win32";
  const cmd = isWin
    ? `ping -n ${count} ${safeHost}`
    : `ping -c ${count} -W 2 ${safeHost}`;

  try {
    const { stdout } = await execAsync(cmd, { timeout: 20000 });

    // Parse results
    const lines = stdout.split("\n");
    const times: number[] = [];

    for (const line of lines) {
      const m = line.match(/[Tt]ime[=<](\d+\.?\d*)\s*ms/) ||
                line.match(/waktu[=<](\d+\.?\d*)\s*md/i);
      if (m) times.push(parseFloat(m[1]));
    }

    // Parse packet stats
    const statsLine = lines.find(l =>
      l.includes("packets transmitted") || l.includes("Packets:") || l.includes("paket")
    ) || "";

    const sentMatch   = statsLine.match(/(\d+)\s+packets? transmitted/) ||
                        stdout.match(/Sent\s*=\s*(\d+)/i);
    const recvMatch   = statsLine.match(/(\d+)\s+received/) ||
                        stdout.match(/Received\s*=\s*(\d+)/i);
    const lossMatch   = statsLine.match(/(\d+)%\s+packet loss/) ||
                        stdout.match(/Lost\s*=\s*\d+\s*\((\d+)%/i);

    const sent = sentMatch ? parseInt(sentMatch[1]) : count;
    const recv = recvMatch ? parseInt(recvMatch[1]) : times.length;
    const loss = lossMatch ? parseInt(lossMatch[1]) : Math.round(((sent - recv) / sent) * 100);

    const avg = times.length ? times.reduce((a, b) => a + b, 0) / times.length : null;
    const min = times.length ? Math.min(...times) : null;
    const max = times.length ? Math.max(...times) : null;

    return NextResponse.json({
      host: safeHost,
      sent, recv, loss,
      times,
      avg: avg !== null ? parseFloat(avg.toFixed(2)) : null,
      min, max,
      raw: stdout,
      alive: recv > 0,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Ping gagal";
    const timeout = msg.includes("timeout") || msg.includes("ETIMEDOUT");
    return NextResponse.json({
      host: safeHost, sent: count, recv: 0, loss: 100,
      times: [], avg: null, min: null, max: null,
      raw: msg, alive: false,
      error: timeout ? "Host tidak merespons (timeout)" : msg,
    });
  }
}
