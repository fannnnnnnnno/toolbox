import { NextRequest, NextResponse } from "next/server";
import dns from "dns/promises";

const RECORD_TYPES = ["A", "AAAA", "MX", "NS", "TXT", "CNAME", "SOA"] as const;

export async function POST(req: NextRequest) {
  const { domain, types } = await req.json();
  if (!domain?.trim()) return NextResponse.json({ error: "Domain diperlukan" }, { status: 400 });

  const safeDomain = domain.trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0];
  // Block local/metadata domains
  if (/^(localhost|127\.0\.0\.1|0\.0\.0\.0|metadata\.google\.internal)$/i.test(safeDomain)) {
    return NextResponse.json({ error: "Domain tidak valid" }, { status: 400 });
  }
  if (safeDomain.length > 253 || !/^[a-z0-9.-]+$/.test(safeDomain)) {
    return NextResponse.json({ error: "Format domain tidak valid" }, { status: 400 });
  }
  const queryTypes = types?.length ? types : RECORD_TYPES;
  const results: Record<string, unknown> = {};

  await Promise.all(
    queryTypes.map(async (type: string) => {
      try {
        switch (type) {
          case "A":    results.A    = await dns.resolve4(safeDomain); break;
          case "AAAA": results.AAAA = await dns.resolve6(safeDomain); break;
          case "MX":   results.MX   = await dns.resolveMx(safeDomain); break;
          case "NS":   results.NS   = await dns.resolveNs(safeDomain); break;
          case "TXT":  results.TXT  = (await dns.resolveTxt(safeDomain)).map(r => r.join("")); break;
          case "CNAME":results.CNAME= await dns.resolveCname(safeDomain); break;
          case "SOA":  results.SOA  = await dns.resolveSoa(safeDomain); break;
        }
      } catch {
        results[type] = null; // record not found
      }
    })
  );

  return NextResponse.json({ domain: safeDomain, records: results });
}
