/**
 * Production server for Railway — wraps Next.js with security-hardened HTTP timeouts
 * Mitigates: Slowloris, R.U.D.Y. (Slow POST), connection exhaustion
 * 
 * Usage: node server-prod.js (instead of next start)
 * Set in railway.json: "startCommand": "node server-prod.js"
 */

const { createServer } = require("http");
const { parse }        = require("url");
const next             = require("next");

const dev  = process.env.NODE_ENV !== "production";
const port = parseInt(process.env.PORT || "3000", 10);
const app  = next({ dev });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const server = createServer((req, res) => {
    const parsedUrl = parse(req.url, true);
    handle(req, res, parsedUrl);
  });

  // ── Anti-Slowloris / Slow HTTP DoS timeouts ──────────────────────────────
  server.headersTimeout   = 10_000;  // 10s to send complete request headers
  server.requestTimeout   = 60_000;  // 60s max for full request (portscan/speedtest need more)
  server.keepAliveTimeout = 5_000;   // close idle connections after 5s
  server.maxHeadersCount  = 50;      // reject requests with excessive headers

  server.listen(port, "0.0.0.0", () => {
    console.log(`✅ AlfBox running on port ${port}`);
    console.log(`   headersTimeout:   ${server.headersTimeout}ms`);
    console.log(`   requestTimeout:   ${server.requestTimeout}ms`);
    console.log(`   keepAliveTimeout: ${server.keepAliveTimeout}ms`);
  });
});
