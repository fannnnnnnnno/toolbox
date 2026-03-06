"use client";
import { useState, useEffect, useRef } from "react";

const PRESETS = [
  { label: "URL", value: "https://", icon: "🌐" },
  { label: "WiFi", value: "WIFI:T:WPA;S:NamaWiFi;P:Password;;", icon: "📶" },
  { label: "Email", value: "mailto:email@example.com", icon: "📧" },
  { label: "Telp", value: "tel:+628123456789", icon: "📞" },
  { label: "WhatsApp", value: "https://wa.me/628123456789", icon: "💬" },
];

export default function QRCodeApp() {
  const [text, setText]       = useState("https://");
  const [size, setSize]       = useState(256);
  const [fgColor, setFgColor] = useState("#000000");
  const [bgColor, setBgColor] = useState("#ffffff");
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!text.trim()) { setQrDataUrl(null); return; }
    generateQR();
  }, [text, size, fgColor, bgColor]); // eslint-disable-line

  const generateQR = async () => {
    if (!text.trim()) return;
    setLoading(true);
    try {
      // Use QRServer API - free, no key needed
      const url = `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(text)}&color=${fgColor.replace("#","")}&bgcolor=${bgColor.replace("#","")}&format=png&margin=10`;
      setQrDataUrl(url);
    } finally {
      setLoading(false);
    }
  };

  const download = () => {
    if (!qrDataUrl) return;
    const a = document.createElement("a");
    a.href = qrDataUrl;
    a.download = "qrcode.png";
    a.target = "_blank";
    a.click();
  };

  const copyUrl = () => {
    if (!qrDataUrl) return;
    navigator.clipboard.writeText(qrDataUrl);
  };

  return (
    <div className="p-4 max-w-sm mx-auto space-y-4">
      {/* Preset buttons */}
      <div className="flex gap-1.5 flex-wrap">
        {PRESETS.map(p => (
          <button key={p.label} onClick={() => setText(p.value)}
            className="text-xs px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white text-zinc-600 hover:border-zinc-400 transition-all flex items-center gap-1">
            <span>{p.icon}</span>{p.label}
          </button>
        ))}
      </div>

      {/* Text input */}
      <div>
        <label className="text-xs text-zinc-500 mb-1.5 block">Teks / URL / Data</label>
        <textarea value={text} onChange={e => setText(e.target.value)}
          rows={3}
          placeholder="Ketik teks, URL, atau data lainnya..."
          className="w-full border border-zinc-200 rounded-xl px-4 py-3 text-sm bg-zinc-50 focus:outline-none focus:ring-1 focus:ring-zinc-400 resize-none font-mono" />
        <p className="text-xs text-zinc-400 mt-1 text-right">{text.length} karakter</p>
      </div>

      {/* Options */}
      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className="text-xs text-zinc-500 mb-1.5 block">Ukuran</label>
          <select value={size} onChange={e => setSize(parseInt(e.target.value))}
            className="w-full border border-zinc-200 rounded-lg px-2 py-2 text-xs bg-zinc-50 focus:outline-none">
            {[128, 256, 512, 1024].map(s => (
              <option key={s} value={s}>{s}px</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs text-zinc-500 mb-1.5 block">Warna QR</label>
          <div className="flex items-center gap-2 border border-zinc-200 rounded-lg px-2 py-1.5 bg-zinc-50">
            <input type="color" value={fgColor} onChange={e => setFgColor(e.target.value)}
              className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent" />
            <span className="text-xs font-mono text-zinc-600">{fgColor}</span>
          </div>
        </div>
        <div>
          <label className="text-xs text-zinc-500 mb-1.5 block">Background</label>
          <div className="flex items-center gap-2 border border-zinc-200 rounded-lg px-2 py-1.5 bg-zinc-50">
            <input type="color" value={bgColor} onChange={e => setBgColor(e.target.value)}
              className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent" />
            <span className="text-xs font-mono text-zinc-600">{bgColor}</span>
          </div>
        </div>
      </div>

      {/* QR Preview */}
      {text.trim() && (
        <div className="flex flex-col items-center gap-3">
          <div className="border border-zinc-200 rounded-2xl p-4 bg-white shadow-sm">
            {loading ? (
              <div className="w-48 h-48 flex items-center justify-center text-zinc-300">
                <span className="text-3xl animate-spin">⟳</span>
              </div>
            ) : qrDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qrDataUrl} alt="QR Code" width={size > 256 ? 256 : size}
                className="rounded-lg" style={{ imageRendering: "pixelated" }} />
            ) : null}
          </div>

          <canvas ref={canvasRef} className="hidden" />

          <div className="flex gap-2 w-full">
            <button onClick={download}
              className="flex-1 bg-zinc-800 text-white rounded-xl py-2.5 text-sm font-medium hover:bg-zinc-700 transition-colors">
              ↓ Download PNG
            </button>
            <button onClick={copyUrl}
              className="px-4 border border-zinc-200 rounded-xl text-sm text-zinc-600 hover:bg-zinc-50 transition-colors">
              Copy URL
            </button>
          </div>
        </div>
      )}

      {!text.trim() && (
        <div className="flex items-center justify-center py-12 text-zinc-200">
          <div className="text-center space-y-2">
            <div className="text-6xl">▣</div>
            <p className="text-xs">Ketik teks untuk generate QR</p>
          </div>
        </div>
      )}
    </div>
  );
}
