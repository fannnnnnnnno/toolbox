import { NextRequest, NextResponse } from "next/server";

// ─── Rate Limiter (sliding window per IP+path) ────────────────────────────────
const rlMap = new Map<string, number[]>();

function rateLimit(ip: string, path: string, limitPerMin: number): boolean {
  const key = `${ip}:${path.split("/").slice(0, 3).join("/")}`;
  const now  = Date.now();
  const cutoff = now - 60_000;
  const hits = (rlMap.get(key) ?? []).filter(t => t > cutoff);
  if (hits.length >= limitPerMin) return true; // blocked
  hits.push(now);
  rlMap.set(key, hits);
  return false;
}

// Cleanup every ~200 requests to avoid memory leak
let reqCount = 0;
function maybeCleanup() {
  if (++reqCount % 200 !== 0) return;
  const cutoff = Date.now() - 120_000;
  for (const [k, v] of rlMap.entries()) {
    const fresh = v.filter(t => t > cutoff);
    if (fresh.length === 0) rlMap.delete(k);
    else rlMap.set(k, fresh);
  }
}

const LIMITS: [string, number][] = [
  ["/api/portscan",  3 ],  // very expensive + abuse-prone
  ["/api/download",  5 ],  // heavy bandwidth
  ["/api/ping",      10],
  ["/api/speedtest", 15],
  ["/api/dns",       20],
  ["/api/geoip",     20],
  ["/api/weather",   20],
  ["/api/translate", 30],
  ["/api/info",      10],
];

function getLimit(path: string): number | null {
  const entry = LIMITS.find(([p]) => path.startsWith(p));
  return entry ? entry[1] : null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function getIP(req: NextRequest): string {
  return (
    req.headers.get("cf-connecting-ip") ??   // Cloudflare real IP
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}

function isSuspiciousBot(ua: string | null): boolean {
  if (!ua) return true;
  const bots = ["sqlmap", "nikto", "nmap", "masscan", "zgrab", "python-requests/2.2", "go-http-client/1.1", "libwww-perl"];
  return bots.some(b => ua.toLowerCase().includes(b));
}

// ─── Security Headers ─────────────────────────────────────────────────────────
const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options":    "nosniff",
  "X-Frame-Options":           "SAMEORIGIN",
  "X-XSS-Protection":          "1; mode=block",
  "Referrer-Policy":           "strict-origin-when-cross-origin",
  "Permissions-Policy":        "camera=(), microphone=(), geolocation=(self), payment=()",
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  // CSP: allow Cloudflare for speedtest, Open-Meteo for weather, etc.
  "Content-Security-Policy": [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'",  // Next.js requires these
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https: blob:",
    "connect-src 'self' https://speed.cloudflare.com https://api.open-meteo.com https://nominatim.openstreetmap.org https://translate.googleapis.com https://ip-api.com",
    "font-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; "),
};

// ─── Middleware ───────────────────────────────────────────────────────────────
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const ip  = getIP(req);
  const ua  = req.headers.get("user-agent");

  maybeCleanup();

  // ── CVE-2025-29927: Block middleware subrequest bypass ─────────────────────
  // Attackers send x-middleware-subrequest header to skip middleware execution
  if (req.headers.get("x-middleware-subrequest")) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  // ── Block obviously malicious scanners / exploit bots ─────────────────────
  if (pathname.startsWith("/api/") && isSuspiciousBot(ua)) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  // ── Rate limiting ──────────────────────────────────────────────────────────
  if (pathname.startsWith("/api/")) {
    const limit = getLimit(pathname);
    if (limit && rateLimit(ip, pathname, limit)) {
      return NextResponse.json(
        { error: "Terlalu banyak request. Coba lagi dalam 1 menit." },
        {
          status: 429,
          headers: {
            "Retry-After": "60",
            "X-RateLimit-Limit": String(limit),
          },
        }
      );
    }
  }

  // ── Block oversized requests to API (basic DoS protection) ────────────────
  const contentLength = parseInt(req.headers.get("content-length") ?? "0");
  const isUpload = pathname === "/api/speedtest" && req.method === "POST";
  const maxBytes = isUpload ? 20 * 1024 * 1024 : 100 * 1024; // 20MB upload, 100KB others
  if (contentLength > maxBytes && !isUpload) {
    return NextResponse.json({ error: "Request terlalu besar" }, { status: 413 });
  }

  // ── Apply security headers ─────────────────────────────────────────────────
  const res = NextResponse.next();
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    res.headers.set(k, v);
  }

  // Remove fingerprinting headers
  res.headers.delete("x-powered-by");
  res.headers.delete("server");

  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.svg).*)"],
};
