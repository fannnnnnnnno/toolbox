"use client";

import { useState } from "react";

export default function CalculatorApp() {
  const [display, setDisplay] = useState("0");
  const [prev, setPrev] = useState<number | null>(null);
  const [op, setOp] = useState<string | null>(null);
  const [fresh, setFresh] = useState(false);

  const press = (val: string) => {
    if (val === "C") {
      setDisplay("0"); setPrev(null); setOp(null); setFresh(false); return;
    }
    if (val === "±") { setDisplay((d) => String(parseFloat(d) * -1)); return; }
    if (val === "%") { setDisplay((d) => String(parseFloat(d) / 100)); return; }
    if (["+", "−", "×", "÷"].includes(val)) {
      setPrev(parseFloat(display)); setOp(val); setFresh(true); return;
    }
    if (val === "=") {
      if (prev === null || !op) return;
      const cur = parseFloat(display);
      const ops: Record<string, number> = {
        "+": prev + cur, "−": prev - cur, "×": prev * cur, "÷": prev / cur,
      };
      setDisplay(String(ops[op])); setPrev(null); setOp(null); setFresh(true); return;
    }
    if (val === ".") {
      if (fresh) { setDisplay("0."); setFresh(false); return; }
      if (!display.includes(".")) setDisplay((d) => d + ".");
      return;
    }
    if (fresh) { setDisplay(val); setFresh(false); }
    else setDisplay((d) => (d === "0" ? val : d.length < 12 ? d + val : d));
  };

  const buttons = [
    ["C", "±", "%", "÷"],
    ["7", "8", "9", "×"],
    ["4", "5", "6", "−"],
    ["1", "2", "3", "+"],
    ["0", ".", "="],
  ];

  const isOp = (v: string) => ["÷", "×", "−", "+", "="].includes(v);

  return (
    <div className="flex flex-col items-center gap-4 p-4">
      <div className="w-full max-w-xs bg-zinc-50 rounded-2xl border border-zinc-200 overflow-hidden shadow-sm">
        <div className="px-5 py-4 text-right">
          <div className="text-xs text-zinc-400 h-4">
            {prev !== null ? `${prev} ${op}` : ""}
          </div>
          <div className="text-4xl font-light text-zinc-800 tracking-tight truncate mt-1">
            {display}
          </div>
        </div>
        <div className="grid grid-cols-4 gap-px bg-zinc-200">
          {buttons.flat().map((btn, i) => (
            <button
              key={i}
              onClick={() => press(btn)}
              className={[
                "py-4 text-lg font-medium transition-all active:scale-95",
                btn === "0" ? "col-span-2" : "",
                isOp(btn)
                  ? "bg-zinc-800 text-white hover:bg-zinc-700"
                  : "bg-white text-zinc-700 hover:bg-zinc-50",
                ["C", "±", "%"].includes(btn) ? "text-zinc-500" : "",
              ].join(" ")}
            >
              {btn}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
