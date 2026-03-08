import { NextRequest, NextResponse } from "next/server";

// ═══════════════════════════════════════════════════════════════════════════════
// ALFBOX DEFENSE SYSTEM — 5-Layer Free Security
// Layer 1: Threat Intelligence (IP reputation + pattern matching)
// Layer 2: Advanced Rate Limiting (sliding window + burst detection)
// Layer 3: Bot & Scanner Detection (behavioral fingerprinting)
// Layer 4: Request Validation (size, method, structure)
// Layer 5: Security Headers (browser-level protection)
// ═══════════════════════════════════════════════════════════════════════════════

// ─── LAYER 1: THREAT INTELLIGENCE ─────────────────────────────────────────────

// Known malicious ASNs & cloud providers used for botnets (check CF-Ray headers)
// IPs that have been rate-limited too many times → temporary ban
const banList = new Map<string, number>(); // ip → ban expiry timestamp
const strikeMap = new Map<string, number>(); // ip → strike count

function getBanExpiry(ip: string): number | null {
  const exp = banList.get(ip);
  if (!exp) return null;
  if (Date.now() > exp) { banList.delete(ip); strikeMap.delete(ip); return null; }
  return exp;
}

function addStrike(ip: string): void {
  const strikes = (strikeMap.get(ip) ?? 0) + 1;
  strikeMap.set(ip, strikes);
  // Progressive ban: 3 strikes=5min, 6 strikes=1hr, 10+ strikes=24hr
  if (strikes >= 10) banList.set(ip, Date.now() + 86_400_000);
  else if (strikes >= 6) banList.set(ip, Date.now() + 3_600_000);
  else if (strikes >= 3) banList.set(ip, Date.now() + 300_000);
}

// ─── LAYER 2: ADVANCED RATE LIMITING ──────────────────────────────────────────

// Sliding window: tracks timestamps of last N requests
const rlWindows = new Map<string, number[]>();

// Burst detector: penalize sudden spikes within 10s window
const burstMap = new Map<string, number[]>();

interface RateLimitConfig {
  perMin: number;   // max requests per 60s
  burst: number;    // max requests per 10s (burst protection)
}

const LIMITS: Record<string, RateLimitConfig> = {
  "/api/portscan":  { perMin: 3,  burst: 2  },  // most expensive
  "/api/download":  { perMin: 5,  burst: 3  },  // bandwidth heavy
  "/api/speedtest": { perMin: 10, burst: 4  },  // CPU heavy
  "/api/ping":      { perMin: 15, burst: 8  },
  "/api/info":      { perMin: 10, burst: 5  },
  "/api/dns":       { perMin: 25, burst: 12 },
  "/api/geoip":     { perMin: 25, burst: 12 },
  "/api/weather":   { perMin: 25, burst: 12 },
  "/api/translate": { perMin: 40, burst: 15 },
};

function getEndpointKey(path: string): string {
  return Object.keys(LIMITS).find(p => path.startsWith(p)) ?? "";
}

function checkRateLimit(ip: string, path: string): "ok" | "rate" | "burst" {
  const key = getEndpointKey(path);
  if (!key) return "ok";
  const cfg = LIMITS[key];
  const now = Date.now();

  // Sliding window (60s)
  const wKey = `${ip}:${key}`;
  const hits = (rlWindows.get(wKey) ?? []).filter(t => t > now - 60_000);
  if (hits.length >= cfg.perMin) return "rate";

  // Burst window (10s)
  const bKey = `b:${ip}:${key}`;
  const burst = (burstMap.get(bKey) ?? []).filter(t => t > now - 10_000);
  if (burst.length >= cfg.burst) return "burst";

  hits.push(now);
  burst.push(now);
  rlWindows.set(wKey, hits);
  burstMap.set(bKey, burst);
  return "ok";
}

// ─── LAYER 3: BOT & SCANNER DETECTION ─────────────────────────────────────────

// Known bad User-Agents (scanners, exploit tools, scraper bots)
const BAD_UA_PATTERNS = [
  // Security scanners / exploit tools
  "sqlmap", "nikto", "nmap", "masscan", "zgrab", "nuclei", "dirbuster",
  "gobuster", "wfuzz", "hydra", "metasploit", "burpsuite", "acunetix",
  "nessus", "openvas", "w3af", "skipfish",
  // Raw HTTP clients commonly used in attacks (exact prefix match to avoid false positives)
  "python-requests/2.2", "python-requests/2.3",
  "go-http-client/1.1",
  "libwww-perl",
  // Specific botnet patterns (NOT "mozi" — matches Mozilla!)
  "zgrab/", "masscan/", "xmrig",
  // Empty/missing UA handled separately
];

// Suspicious path patterns — directory traversal, config fishing, exploit probing
const BAD_PATH_PATTERNS = [
  /\/\.env/i,
  /\/\.git\//i,
  /\/wp-admin/i,
  /\/wp-login/i,
  /\/phpmyadmin/i,
  /\/admin\/config/i,
  /\.\.\//,                    // path traversal
  /\/etc\/passwd/i,
  /\/proc\//i,
  /\.(php|asp|aspx|jsp|cgi)$/i, // wrong file types for Next.js
  /\/xmlrpc\.php/i,
  /\/shell/i,
  /\/cmd/i,
  /\/eval/i,
  /union.*select/i,            // SQLi probe
  /script.*alert/i,            // XSS probe
  /<script/i,
];

// Honeypot paths — real users never visit these, only scanners do
const HONEYPOT_PATHS = [
  "/.env", "/.env.local", "/.env.production",
  "/wp-login.php", "/wp-admin",
  "/phpmyadmin", "/pma",
  "/admin", "/administrator",
  "/config.php", "/configuration.php",
  "/.git/config", "/.git/HEAD",
  "/etc/passwd",
  "/api/v1/users", "/api/v1/admin",  // common REST probe paths
  "/actuator/health",                 // Spring Boot probe
  "/console",                         // JBoss/Glassfish
];

// Track honeypot hits per IP — instant ban
const honeypotHits = new Map<string, number>();

function detectBot(ua: string | null, path: string, ip: string): "clean" | "scanner" | "honeypot" {
  // Honeypot check — only for non-page paths
  if (HONEYPOT_PATHS.some(p => path === p || path.startsWith(p + "/"))) {
    const hits = (honeypotHits.get(ip) ?? 0) + 1;
    honeypotHits.set(ip, hits);
    if (hits >= 3) banList.set(ip, Date.now() + 3_600_000); // 1hr ban (not 24hr)
    return "honeypot";
  }

  // Suspicious path patterns
  if (BAD_PATH_PATTERNS.some(rx => rx.test(path))) return "scanner";

  // UA check only for API routes — page loads allowed with any UA
  if (!path.startsWith("/api/")) return "clean";

  // Missing or bad User-Agent (API calls only)
  if (!ua || ua.length < 10) return "scanner";

  // Known bad UA (API calls only)
  const uaLower = ua.toLowerCase();
  if (BAD_UA_PATTERNS.some(b => uaLower.includes(b))) return "scanner";

  return "clean";
}

// ─── HELPERS ──────────────────────────────────────────────────────────────────

function getIP(req: NextRequest): string {
  // Cloudflare real IP takes priority (most reliable behind CF proxy)
  return (
    req.headers.get("cf-connecting-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}

// Cleanup old entries every 500 requests to prevent memory leak
let _tick = 0;
function periodicCleanup() {
  if (++_tick % 500 !== 0) return;
  const now = Date.now();
  const cutoff60 = now - 60_000;
  const cutoff10 = now - 10_000;
  Array.from(rlWindows.entries()).forEach(([k, v]) => {
    const fresh = v.filter(t => t > cutoff60);
    if (!fresh.length) rlWindows.delete(k);
    else rlWindows.set(k, fresh);
  });
  Array.from(burstMap.entries()).forEach(([k, v]) => {
    const fresh = v.filter(t => t > cutoff10);
    if (!fresh.length) burstMap.delete(k);
    else burstMap.set(k, fresh);
  });
  Array.from(banList.entries()).forEach(([ip, exp]) => {
    if (now > exp) { banList.delete(ip); strikeMap.delete(ip); }
  });
  Array.from(honeypotHits.entries()).forEach(([ip, exp]) => {
    if (now > exp) honeypotHits.delete(ip);
  });
}

// ─── LAYER 5: SECURITY HEADERS ────────────────────────────────────────────────

const SEC_HEADERS: Record<string, string> = {
  "X-Content-Type-Options":    "nosniff",
  "X-Frame-Options":           "SAMEORIGIN",
  "X-XSS-Protection":          "1; mode=block",
  "Referrer-Policy":           "strict-origin-when-cross-origin",
  "Permissions-Policy":        "camera=(), microphone=(), geolocation=(self), payment=(), usb=(), serial=()",
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "Content-Security-Policy": [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https: blob:",
    "connect-src 'self' https://speed.cloudflare.com https://api.open-meteo.com https://nominatim.openstreetmap.org https://translate.googleapis.com https://ip-api.com",
    "font-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "upgrade-insecure-requests",
  ].join("; "),
};

function applySecurityHeaders(res: NextResponse): NextResponse {
  for (const [k, v] of Object.entries(SEC_HEADERS)) res.headers.set(k, v);
  res.headers.delete("x-powered-by");
  res.headers.delete("server");
  return res;
}

// ─── MAIN MIDDLEWARE ──────────────────────────────────────────────────────────

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const ip  = getIP(req);
  const ua  = req.headers.get("user-agent");
  const now = Date.now();

  periodicCleanup();

  // ╔══ CVE-2025-29927: Block middleware subrequest bypass ═══════════════════╗
  if (req.headers.get("x-middleware-subrequest")) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  // ╔══ LAYER 1: Check IP Ban List (API only — don't block page loads) ════════╗
  const banExp = getBanExpiry(ip);
  if (banExp && pathname.startsWith("/api/")) {
    const retryAfter = Math.ceil((banExp - now) / 1000);
    return new NextResponse(JSON.stringify({ error: "IP temporarily blocked." }), {
      status: 403,
      headers: {
        "Retry-After": String(retryAfter),
        "Content-Type": "application/json",
      },
    });
  }

  // ╔══ LAYER 3: Bot & Scanner Detection ════════════════════════════════════╗
  const botResult = detectBot(ua, pathname, ip);
  if (botResult === "honeypot") {
    return new NextResponse("Not Found", { status: 404 });  // don't reveal honeypot
  }
  if (botResult === "scanner") {
    addStrike(ip);
    return new NextResponse("Forbidden", { status: 403 });
  }

  // ╔══ LAYER 4: Request Validation ═════════════════════════════════════════╗
  if (pathname.startsWith("/api/")) {
    // Enforce correct HTTP methods
    const methodRules: Record<string, string[]> = {
      "/api/ping":      ["POST"],
      "/api/portscan":  ["POST"],
      "/api/dns":       ["POST"],
      "/api/translate": ["POST"],
      "/api/download":  ["POST"],
      "/api/info":      ["POST"],
      "/api/weather":   ["GET"],
      "/api/geoip":     ["GET"],
      "/api/speedtest": ["GET", "POST", "OPTIONS"],
    };
    const endpoint = Object.keys(methodRules).find(p => pathname.startsWith(p));
    if (endpoint && !methodRules[endpoint].includes(req.method)) {
      return new NextResponse("Method Not Allowed", { status: 405 });
    }

    // Block oversized request bodies (Layer 4 DoS protection)
    const cl = parseInt(req.headers.get("content-length") ?? "0");
    const isSpeedUpload = pathname === "/api/speedtest" && req.method === "POST";
    if (cl > (isSpeedUpload ? 25_000_000 : 150_000)) {
      addStrike(ip);
      return NextResponse.json({ error: "Request terlalu besar" }, { status: 413 });
    }

    // ╔══ LAYER 2: Rate Limiting ═══════════════════════════════════════════╗
    const rlResult = checkRateLimit(ip, pathname);
    if (rlResult !== "ok") {
      addStrike(ip);
      const cfg = LIMITS[getEndpointKey(pathname)];
      return NextResponse.json(
        {
          error: rlResult === "burst"
            ? "Request terlalu cepat. Tunggu beberapa detik."
            : "Terlalu banyak request. Coba lagi dalam 1 menit.",
          retryAfter: rlResult === "burst" ? 10 : 60,
        },
        {
          status: 429,
          headers: {
            "Retry-After":      rlResult === "burst" ? "10" : "60",
            "X-RateLimit-Type": rlResult,
            "X-RateLimit-Limit": String(cfg?.perMin ?? 0),
          },
        }
      );
    }
  }

  // ╔══ LAYER 5: Security Headers ════════════════════════════════════════════╗
  return applySecurityHeaders(NextResponse.next());
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.svg).*)"],
};
