import { NextRequest, NextResponse } from "next/server";

const LANG_CODES: Record<string, string> = {
  id: "id", en: "en", ar: "ar", zh: "zh-CN",
  ja: "ja", ko: "ko", fr: "fr", de: "de",
  es: "es", pt: "pt", ru: "ru", it: "it",
  nl: "nl", tr: "tr", hi: "hi", th: "th",
  vi: "vi", ms: "ms",
};

// Google Translate unofficial endpoint (sama yang dipakai banyak library)
async function googleTranslate(text: string, from: string, to: string): Promise<{ translated: string; detected: string }> {
  const sl = from === "auto" ? "auto" : (LANG_CODES[from] ?? "auto");
  const tl = LANG_CODES[to] ?? "en";

  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sl}&tl=${tl}&dt=t&dt=ld&q=${encodeURIComponent(text)}`;

  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    },
  });

  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  const data = await res.json();

  // Parse translated segments
  const segments: string[] = [];
  if (Array.isArray(data[0])) {
    for (const seg of data[0]) {
      if (seg[0]) segments.push(seg[0]);
    }
  }

  // Detected language
  const detected = data[2] ?? sl;

  return {
    translated: segments.join(""),
    detected,
  };
}

// Split text into chunks (Google Translate max ~4000 chars)
function splitText(text: string, maxLen = 3800): string[] {
  if (text.length <= maxLen) return [text];
  const chunks: string[] = [];
  const lines = text.split("\n");
  let current = "";
  for (const line of lines) {
    if ((current + "\n" + line).length > maxLen) {
      if (current) chunks.push(current);
      current = line;
    } else {
      current += (current ? "\n" : "") + line;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export async function POST(req: NextRequest) {
  const { text, from, to } = await req.json();

  if (!text?.trim()) return NextResponse.json({ error: "Teks kosong" }, { status: 400 });
  if (text.length > 10000) return NextResponse.json({ error: "Teks maksimal 10.000 karakter" }, { status: 400 });
  if (!to) return NextResponse.json({ error: "Pilih bahasa tujuan" }, { status: 400 });
  if (!LANG_CODES[to]) return NextResponse.json({ error: "Bahasa tidak didukung" }, { status: 400 });

  try {
    const chunks = splitText(text.trim());
    const results = await Promise.all(chunks.map(chunk => googleTranslate(chunk, from ?? "auto", to)));

    const translated = results.map(r => r.translated).join("\n");
    const detectedCode = results[0]?.detected ?? from;

    // Map back google lang code to our code
    const detectedLang = Object.entries(LANG_CODES).find(([, v]) => v === detectedCode)?.[0] ?? detectedCode;

    return NextResponse.json({ translated, detectedLang });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Terjemahan gagal";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
