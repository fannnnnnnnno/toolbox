import { NextRequest, NextResponse } from "next/server";

// Simple in-memory rate limiter per IP
// Resets every minute
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

const LIMITS: Record<string, number> = {
  "/api/portscan":  3,   // max 3/min — expensive, abuse-prone
  "/api/ping":      10,  // max 10/min
  "/api/dns":       20,  // max 20/min
  "/api/download":  5,   // max 5/min
  "/api/speedtest": 10,  // max 10/min
  "/api/translate": 30,  // max 30/min
  "/api/weather":   20,  // max 20/min
  "/api/geoip":     20,  // max 20/min
};

function getIP(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}

function isRateLimited(ip: string, path: string): boolean {
  const limit = Object.entries(LIMITS).find(([p]) => path.startsWith(p))?.[1];
  if (!limit) return false;

  const key = `${ip}:${path.split("/").slice(0, 3).join("/")}`;
  const now  = Date.now();
  const entry = rateLimitMap.get(key);

  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(key, { count: 1, resetAt: now + 60_000 });
    return false;
  }

  if (entry.count >= limit) return true;
  entry.count++;
  return false;
}

// Clean up old entries every 100 requests
let cleanupCounter = 0;
function maybeCleanup() {
  if (++cleanupCounter % 100 !== 0) return;
  const now = Date.now();
  for (const [k, v] of rateLimitMap.entries()) {
    if (now > v.resetAt) rateLimitMap.delete(k);
  }
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const ip = getIP(req);

  maybeCleanup();

  // Rate limiting
  if (pathname.startsWith("/api/") && isRateLimited(ip, pathname)) {
    return NextResponse.json(
      { error: "Terlalu banyak request. Coba lagi dalam 1 menit." },
      { status: 429, headers: { "Retry-After": "60" } }
    );
  }

  const res = NextResponse.next();

  // Security headers on all responses
  res.headers.set("X-Content-Type-Options",    "nosniff");
  res.headers.set("X-Frame-Options",           "SAMEORIGIN");
  res.headers.set("X-XSS-Protection",          "1; mode=block");
  res.headers.set("Referrer-Policy",           "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy",        "camera=(), microphone=(), geolocation=(self)");
  res.headers.set("Content-Security-Policy",
    "default-src 'self'; " +
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'; " +   // Next.js needs these
    "style-src 'self' 'unsafe-inline'; " +
    "img-src 'self' data: https:; " +
    "connect-src 'self' https://speed.cloudflare.com https://api.open-meteo.com https://nominatim.openstreetmap.org https://translate.googleapis.com https://ip-api.com; " +
    "font-src 'self'; " +
    "frame-ancestors 'none';"
  );

  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon).*)"],
};
