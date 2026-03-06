"use client";

import { useState, useCallback, useRef, useEffect } from "react";

const LANGUAGES = [
  { code: "id", name: "Indonesia" },
  { code: "en", name: "Inggris" },
  { code: "ar", name: "Arab" },
  { code: "zh", name: "Mandarin" },
  { code: "ja", name: "Jepang" },
  { code: "ko", name: "Korea" },
  { code: "fr", name: "Prancis" },
  { code: "de", name: "Jerman" },
  { code: "es", name: "Spanyol" },
  { code: "pt", name: "Portugis" },
  { code: "ru", name: "Rusia" },
  { code: "it", name: "Italia" },
  { code: "nl", name: "Belanda" },
  { code: "tr", name: "Turki" },
  { code: "hi", name: "Hindi" },
  { code: "th", name: "Thailand" },
  { code: "vi", name: "Vietnam" },
  { code: "ms", name: "Melayu" },
];

const QUICK_LANGS = ["id", "en", "ar", "ja", "zh", "ko"];

function LangSelect({
  value,
  onChange,
  includeAuto = false,
  exclude,
}: {
  value: string;
  onChange: (v: string) => void;
  includeAuto?: boolean;
  exclude?: string;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="text-xs bg-transparent border-none outline-none text-zinc-600 cursor-pointer pr-1 font-medium"
      style={{ fontFamily: "inherit" }}
    >
      {includeAuto && <option value="auto">Deteksi Otomatis</option>}
      {LANGUAGES.filter((l) => l.code !== exclude).map((l) => (
        <option key={l.code} value={l.code}>{l.name}</option>
      ))}
    </select>
  );
}

export default function TranslatorApp() {
  const [source, setSource] = useState("");
  const [result, setResult] = useState("");
  const [fromLang, setFromLang] = useState("auto");
  const [toLang, setToLang]     = useState("en");
  const [detectedLang, setDetectedLang] = useState<string | null>(null);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState("");
  const [copied, setCopied]     = useState(false);
  const [charCount, setCharCount] = useState(0);
  const MAX_CHARS = 3000;

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const translate = useCallback(async (text: string, from: string, to: string) => {
    if (!text.trim()) { setResult(""); return; }
    setLoading(true); setError("");
    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, from, to }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menerjemahkan");
      setResult(data.translated);
      if (data.detectedLang) setDetectedLang(data.detectedLang);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setLoading(false);
    }
  }, []);

  // Debounced auto-translate
  useEffect(() => {
    if (!source.trim()) { setResult(""); setDetectedLang(null); return; }
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      translate(source, fromLang, toLang);
    }, 700);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [source, fromLang, toLang, translate]);

  const handleSource = (v: string) => {
    if (v.length > MAX_CHARS) return;
    setSource(v);
    setCharCount(v.length);
    setDetectedLang(null);
  };

  const swapLangs = () => {
    if (fromLang === "auto") return;
    const tmp = fromLang;
    setFromLang(toLang);
    setToLang(tmp);
    setSource(result);
    setResult(source);
  };

  const copyResult = () => {
    navigator.clipboard.writeText(result);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const detectedName = detectedLang
    ? LANGUAGES.find((l) => l.code === detectedLang)?.name
    : null;

  return (
    <div className="max-w-2xl mx-auto p-4 space-y-3">

      {/* Language bar */}
      <div className="flex items-center gap-2 bg-zinc-50 border border-zinc-200 rounded-2xl px-4 py-2.5">
        {/* Source lang */}
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <LangSelect value={fromLang} onChange={(v) => { setFromLang(v); setDetectedLang(null); }} includeAuto />
          {detectedName && fromLang === "auto" && (
            <span className="text-xs text-zinc-400 truncate">· {detectedName} terdeteksi</span>
          )}
        </div>

        {/* Swap */}
        <button
          onClick={swapLangs}
          disabled={fromLang === "auto"}
          className="w-7 h-7 flex items-center justify-center rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 transition-colors disabled:opacity-30 shrink-0 text-zinc-500 text-sm"
        >
          ⇄
        </button>

        {/* Target lang */}
        <div className="flex-1 flex justify-end">
          <LangSelect value={toLang} onChange={setToLang} exclude={fromLang !== "auto" ? fromLang : undefined} />
        </div>
      </div>

      {/* Quick language buttons */}
      <div className="flex gap-1.5 flex-wrap">
        <span className="text-xs text-zinc-400 self-center mr-1">Ke:</span>
        {QUICK_LANGS.filter((c) => c !== (fromLang !== "auto" ? fromLang : "")).map((code) => {
          const lang = LANGUAGES.find((l) => l.code === code);
          return (
            <button
              key={code}
              onClick={() => setToLang(code)}
              className={`text-xs px-2.5 py-1 rounded-lg border transition-all ${
                toLang === code
                  ? "bg-zinc-800 text-white border-zinc-800"
                  : "bg-white text-zinc-500 border-zinc-200 hover:border-zinc-300"
              }`}
            >
              {lang?.name}
            </button>
          );
        })}
      </div>

      {/* Translation panels */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Source panel */}
        <div className="relative bg-white border border-zinc-200 rounded-2xl overflow-hidden">
          <div className="px-3 pt-1 pb-0.5 border-b border-zinc-100 flex justify-between items-center">
            <span className="text-xs text-zinc-400 font-medium">
              {fromLang === "auto" ? "Teks asli" : LANGUAGES.find(l => l.code === fromLang)?.name}
            </span>
            {source && (
              <button onClick={() => { setSource(""); setResult(""); setCharCount(0); setDetectedLang(null); }}
                className="text-zinc-300 hover:text-zinc-500 text-lg leading-none transition-colors">
                ×
              </button>
            )}
          </div>
          <textarea
            value={source}
            onChange={(e) => handleSource(e.target.value)}
            placeholder="Ketik atau tempel teks di sini..."
            rows={8}
            className="w-full px-4 py-3 text-sm text-zinc-800 bg-transparent resize-none focus:outline-none leading-relaxed"
            style={{ fontFamily: "inherit" }}
          />
          <div className="px-4 pb-2 flex justify-end">
            <span className={`text-xs font-mono ${charCount > MAX_CHARS * 0.9 ? "text-amber-500" : "text-zinc-300"}`}>
              {charCount}/{MAX_CHARS}
            </span>
          </div>
        </div>

        {/* Result panel */}
        <div className={`relative border rounded-2xl overflow-hidden transition-colors ${
          loading ? "bg-zinc-50 border-zinc-100" : result ? "bg-zinc-50 border-zinc-200" : "bg-zinc-50 border-zinc-100"
        }`}>
          <div className="px-3 pt-1 pb-0.5 border-b border-zinc-100 flex justify-between items-center">
            <span className="text-xs text-zinc-400 font-medium">
              {LANGUAGES.find(l => l.code === toLang)?.name}
            </span>
            {result && (
              <button onClick={copyResult}
                className="text-xs text-zinc-400 hover:text-zinc-700 transition-colors flex items-center gap-1">
                {copied ? "✓ Disalin" : "Salin"}
              </button>
            )}
          </div>

          <div className="px-4 py-3 min-h-[172px] relative">
            {loading ? (
              <div className="flex items-center gap-2 text-zinc-400 text-sm mt-2">
                <span className="flex gap-1">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="w-1.5 h-1.5 bg-zinc-300 rounded-full inline-block"
                      style={{ animation: `bounce 1s ease infinite`, animationDelay: `${i * 0.15}s` }} />
                  ))}
                </span>
                <span>Menerjemahkan...</span>
              </div>
            ) : error ? (
              <p className="text-red-400 text-sm mt-2">{error}</p>
            ) : result ? (
              <p className="text-sm text-zinc-800 leading-relaxed whitespace-pre-wrap">{result}</p>
            ) : (
              <p className="text-zinc-300 text-sm mt-2">Terjemahan akan muncul di sini</p>
            )}
          </div>

          {/* Copy button bottom */}
          {result && (
            <div className="px-4 pb-3">
              <button
                onClick={copyResult}
                className="w-full text-xs text-zinc-400 hover:text-zinc-700 border border-zinc-200 hover:border-zinc-300 bg-white rounded-xl py-2 transition-all"
              >
                {copied ? "✓ Teks disalin!" : "Salin terjemahan"}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <p className="text-center text-xs text-zinc-300">
        Powered by Claude AI · 18 bahasa didukung
      </p>

      <style>{`
        @keyframes bounce {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-4px); }
        }
      `}</style>
    </div>
  );
}
