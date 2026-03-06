"use client";

import { useState, useCallback } from "react";
import { ipToInt, intToIp, cidrToMask } from "@/lib/ipUtils";

interface Subnet {
  name: string;
  hosts: number;
}

interface VLSMResult {
  name: string;
  needed: number;
  allocated: number;
  cidr: number;
  networkAddr: string;
  broadcast: string;
  firstHost: string;
  lastHost: string;
  mask: string;
}

export default function VLSMApp() {
  const [baseIp, setBaseIp] = useState("192.168.1.0");
  const [baseCidr, setBaseCidr] = useState(24);
  const [subnets, setSubnets] = useState<Subnet[]>([
    { name: "LAN-A", hosts: 50 },
    { name: "LAN-B", hosts: 25 },
    { name: "LAN-C", hosts: 10 },
  ]);
  const [results, setResults] = useState<VLSMResult[]>([]);
  const [error, setError] = useState("");

  const addSubnet = () =>
    setSubnets((s) => [
      ...s,
      { name: `LAN-${String.fromCharCode(65 + s.length)}`, hosts: 10 },
    ]);

  const removeSubnet = (i: number) =>
    setSubnets((s) => s.filter((_, idx) => idx !== i));

  const updateSubnet = (i: number, field: keyof Subnet, val: string) => {
    setSubnets((s) =>
      s.map((sub, idx) =>
        idx === i
          ? { ...sub, [field]: field === "hosts" ? parseInt(val) || 0 : val }
          : sub
      )
    );
  };

  const calculate = useCallback(() => {
    setError("");
    try {
      const sorted = [...subnets].sort((a, b) => b.hosts - a.hosts);
      let current = ipToInt(baseIp) & cidrToMask(baseCidr);
      const res: VLSMResult[] = [];

      for (const sub of sorted) {
        const needed = sub.hosts + 2;
        let bits = 0;
        while (1 << bits < needed) bits++;
        const cidr = 32 - bits;
        if (cidr < baseCidr) {
          setError(`Tidak cukup ruang untuk "${sub.name}" (butuh /${cidr}, base /${baseCidr})`);
          return;
        }
        const blockSize = 1 << bits;
        const mask = cidrToMask(cidr);
        const network = current >>> 0;
        const broadcast = (network | ~mask) >>> 0;
        res.push({
          name: sub.name, needed: sub.hosts,
          allocated: blockSize - 2, cidr,
          networkAddr: intToIp(network),
          broadcast: intToIp(broadcast),
          firstHost: intToIp(network + 1),
          lastHost: intToIp(broadcast - 1),
          mask: intToIp(mask),
        });
        current = (broadcast + 1) >>> 0;
      }
      setResults(res);
    } catch {
      setError("Input tidak valid. Cek format IP address.");
    }
  }, [baseIp, baseCidr, subnets]);

  return (
    <div className="p-4 space-y-5 max-w-2xl mx-auto">
      {/* Base Network */}
      <div className="bg-zinc-50 rounded-xl border border-zinc-200 p-4">
        <p className="text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-3">
          Base Network
        </p>
        <div className="flex gap-3 flex-wrap">
          <div className="flex-1 min-w-32">
            <label className="text-xs text-zinc-500 mb-1 block">IP Address</label>
            <input
              value={baseIp}
              onChange={(e) => setBaseIp(e.target.value)}
              className="w-full border border-zinc-200 rounded-lg px-3 py-2 text-sm font-mono bg-white focus:outline-none focus:ring-1 focus:ring-zinc-400"
            />
          </div>
          <div className="w-24">
            <label className="text-xs text-zinc-500 mb-1 block">CIDR</label>
            <div className="flex items-center border border-zinc-200 rounded-lg bg-white overflow-hidden">
              <span className="pl-3 text-zinc-400 text-sm">/</span>
              <input
                type="number" min={1} max={30} value={baseCidr}
                onChange={(e) => setBaseCidr(parseInt(e.target.value))}
                className="w-full px-2 py-2 text-sm font-mono bg-transparent focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Subnets */}
      <div className="bg-zinc-50 rounded-xl border border-zinc-200 p-4">
        <div className="flex items-center justify-between mb-3">
          <p className="text-xs font-semibold text-zinc-400 uppercase tracking-widest">Subnets</p>
          <button onClick={addSubnet}
            className="text-xs text-zinc-500 hover:text-zinc-800 border border-zinc-200 px-2 py-1 rounded-lg transition-colors bg-white">
            + Add
          </button>
        </div>
        <div className="space-y-2">
          {subnets.map((s, i) => (
            <div key={i} className="flex gap-2 items-center">
              <input value={s.name} onChange={(e) => updateSubnet(i, "name", e.target.value)}
                className="flex-1 border border-zinc-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-1 focus:ring-zinc-400"
                placeholder="Name" />
              <input type="number" value={s.hosts} onChange={(e) => updateSubnet(i, "hosts", e.target.value)}
                className="w-28 border border-zinc-200 rounded-lg px-3 py-2 text-sm font-mono bg-white focus:outline-none focus:ring-1 focus:ring-zinc-400"
                placeholder="Hosts" />
              <button onClick={() => removeSubnet(i)}
                className="text-zinc-300 hover:text-red-400 transition-colors text-lg leading-none px-1">
                ×
              </button>
            </div>
          ))}
        </div>
      </div>

      {error && (
        <p className="text-red-500 text-sm bg-red-50 border border-red-100 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      <button onClick={calculate}
        className="w-full bg-zinc-800 text-white rounded-xl py-3 text-sm font-medium hover:bg-zinc-700 transition-colors active:scale-[0.99]">
        Calculate VLSM
      </button>

      {results.length > 0 && (
        <div className="space-y-3">
          <p className="text-xs font-semibold text-zinc-400 uppercase tracking-widest">Results</p>
          {results.map((r, i) => (
            <div key={i} className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2 border-b border-zinc-100 bg-zinc-50">
                <span className="font-medium text-zinc-800 text-sm">{r.name}</span>
                <span className="text-xs font-mono text-zinc-500">{r.networkAddr}/{r.cidr}</span>
              </div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-1 px-4 py-3 text-xs">
                {[
                  ["Subnet Mask", r.mask],
                  ["Hosts (needed/alloc)", `${r.needed} / ${r.allocated}`],
                  ["Network Address", r.networkAddr],
                  ["Broadcast", r.broadcast],
                  ["First Host", r.firstHost],
                  ["Last Host", r.lastHost],
                ].map(([label, val]) => (
                  <div key={label} className="flex justify-between">
                    <span className="text-zinc-400">{label}</span>
                    <span className="font-mono text-zinc-700">{val}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
