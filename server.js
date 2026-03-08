const { createServer } = require("https");
const { parse } = require("url");
const next = require("next");
const fs = require("fs");
const path = require("path");

const dev = process.env.NODE_ENV !== "production";
const app = next({ dev });
const handle = app.getRequestHandler();

// Cari cert file otomatis
function findCert(pattern) {
  const files = fs.readdirSync(".").filter(f => f.match(pattern));
  return files[0] || null;
}

app.prepare().then(() => {
  const keyFile  = findCert(/localhost.*-key\.pem$/) || "localhost-key.pem";
  const certFile = findCert(/localhost.*\.pem$/) && !findCert(/localhost.*\.pem$/).includes("-key")
    ? findCert(/localhost.*\.pem$/)
    : findCert(/^localhost\+/) || "localhost.pem";

  let httpsOptions;
  try {
    httpsOptions = {
      key:  fs.readFileSync(path.join(process.cwd(), keyFile)),
      cert: fs.readFileSync(path.join(process.cwd(), certFile)),
    };
  } catch {
    console.error("❌ Cert tidak ditemukan. Jalankan dulu:");
    console.error("   mkcert -install");
    console.error("   mkcert localhost 192.168.0.19");
    process.exit(1);
  }

  const server = createServer(httpsOptions, (req, res) => {
    const parsedUrl = parse(req.url, true);
    handle(req, res, parsedUrl);
  });

  // ── Slowloris & Slow HTTP DoS mitigation ──────────────────────────────────
  // Slowloris: attacker opens many connections and sends headers very slowly
  // (1 char / 10-15s) to keep server threads busy. These timeouts kill those.
  server.headersTimeout  = 10_000;  // max 10s to receive complete headers (default=60s)
  server.requestTimeout  = 30_000;  // max 30s for entire request (default=0=infinite)
  server.keepAliveTimeout = 5_000;  // close idle keep-alive connections after 5s
  server.maxHeadersCount  = 50;     // reject requests with too many headers

  server.listen(3000, "0.0.0.0", () => {
    console.log("✅ Server HTTPS jalan di:");
    console.log("   https://localhost:3000");
    console.log("   https://192.168.0.19:3000  ← buka dari HP");
  });
});
