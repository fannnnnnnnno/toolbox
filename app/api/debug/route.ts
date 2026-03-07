import { NextResponse } from "next/server";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

export async function GET() {
  const checks: Record<string, string> = {};
  for (const cmd of ["yt-dlp --version", "ffmpeg -version", "which yt-dlp", "ls /usr/local/bin/"]) {
    try {
      const { stdout } = await execAsync(cmd, { timeout: 5000 });
      checks[cmd] = stdout.trim().slice(0, 200);
    } catch (e: unknown) {
      checks[cmd] = "ERROR: " + (e instanceof Error ? e.message : String(e)).slice(0, 200);
    }
  }
  return NextResponse.json(checks);
}
