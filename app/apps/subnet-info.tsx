"use client";

import { useState } from "react";
import { ipToInt, intToIp, cidrToMask } from "@/lib/ipUtils";

export default function SubnetInfoApp() {
  const [input, setInput] = useState("192.168.1.0/24");
  const [result, setResult] = useState<Record<string, string> | null>(null);
  const [error, setError] = useState("");

  const calculate = () => {
    setError(""); setResult(null);
    try {
      const [ip, cidrStr] = input.trim().split("/");
      const cidr = parseInt(cidrStr);
      if (!ip || isNaN(cidr) || cidr < 0 || cidr > 32) throw new Error();
      const mask = cidrToMask(cidr);
      const net = (ipToInt(ip) & mask) >>> 0;
      const bcast = (net | ~mask) >>> 0;
      const hosts = cidr >= 31
        ? cidr === 31 ? 2 : 1
        : Math.pow(2, 32 - cidr) - 2;
      setResult({
        "Network":       intToIp(net),
        "Subnet Mask":   intToIp(mask),
        "Wildcard":      intToIp((~mask) >>> 0),
        "Broadcast":     intToIp(bcast),
        "First Host":    intToIp(net + 1),
        "Last Host":     intToIp(bcast - 1),
        "Total Hosts":   String(Math.pow(2, 32 - cidr)),
        "Usable Hosts":  String(Math.max(0, hosts)),
        "CIDR":          `/${cidr}`,
        "Class":         cidr <= 8 ? "A" : cidr <= 16 ? "B" : cidr <= 24 ? "C" : "D/E",
      });
    } catch {
      setError("Format tidak valid. Gunakan CIDR, contoh: 192.168.1.0/24");
    }
  };

  return (
    <div className="p-4 space-y-4 max-w-md mx-auto">
      <div className="flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && calculate()}
          className="flex-1 border border-zinc-200 rounded-xl px-4 py-2.5 text-sm font-mono bg-zinc-50 focus:outline-none focus:ring-1 focus:ring-zinc-400"
          placeholder="e.g. 10.0.0.0/8"
        />
        <button
          onClick={calculate}
          className="bg-zinc-800 text-white px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-zinc-700 transition-colors"
        >
          Info
        </button>
      </div>
      {error && <p className="text-red-500 text-sm">{error}</p>}
      {result && (
        <div className="bg-zinc-50 rounded-xl border border-zinc-200 overflow-hidden">
          {Object.entries(result).map(([k, v]) => (
            <div key={k} className="flex justify-between items-center px-4 py-2.5 border-b border-zinc-100 last:border-0">
              <span className="text-xs text-zinc-400">{k}</span>
              <span className="font-mono text-sm text-zinc-800">{v}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
