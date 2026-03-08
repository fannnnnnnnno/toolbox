# 🧰 Toolbox

Portal tools jaringan & utilitas berbasis Next.js 14 + TypeScript + Tailwind CSS.

---

## 🚀 Setup & Jalankan

### 1. Install dependencies
```bash
npm install
```

### 2. Konfigurasi API Key (untuk Translator)
Buat file `.env.local` di root folder, isi dengan API key Anthropic:
```
ANTHROPIC_API_KEY=sk-ant-api03-xxxxx...
```
Dapatkan API key di: https://console.anthropic.com/settings/keys

### 3. Jalankan development server
```bash
npm run dev
```
Buka http://localhost:3000

### 4. Build production
```bash
npm run build
npm start
```

---

## 📦 Apps Tersedia

| App | Kategori | Deskripsi |
|-----|----------|-----------|
| ◷ Jam & Tanggal | Utilitas | Jam analog retro, Masehi & Hijriah, WIB |
| ⇌ Translator | Utilitas | Terjemahan AI 18 bahasa |
| ◈ VLSM Calculator | Jaringan | Variable Length Subnet Masking |
| ⊟ Subnet Info | Jaringan | Analisis CIDR & detail subnet |
| ⊞ Calculator | Utilitas | Kalkulator aritmatika |
| ↓ Media Downloader | Utilitas | Download video/audio (butuh yt-dlp) |

### Install yt-dlp (untuk Media Downloader)
```bash
pip install yt-dlp
# atau
winget install yt-dlp
```

---

## ➕ Cara Tambah App Baru

**Langkah 1** — Buat file di `app/apps/nama-app.tsx`:
```tsx
"use client";
export default function NamaApp() {
  return <div className="p-4">Isi app kamu</div>;
}
```

**Langkah 2** — Daftarkan di `lib/registry.ts`:
```ts
// Di bagian apps:
"nama-app": dynamic(() => import("@/app/apps/nama-app")),

// Di APP_REGISTRY:
{
  id: "nama-app",
  title: "Nama App",
  description: "Deskripsi singkat",
  icon: "⊛",
  category: "network", // atau "utility" | "security"
},
```

---

## 📁 Struktur Project

```
toolbox/
├── .env.local          ← API key (jangan di-commit!)
├── app/
│   ├── api/
│   │   ├── translate/  ← API translator
│   │   ├── download/   ← API yt-dlp downloader
│   │   ├── info/       ← API video info
│   │   └── fetch-media/← API direct download
│   ├── apps/           ← Semua komponen app
│   │   ├── clock.tsx
│   │   ├── translator.tsx
│   │   ├── vlsm.tsx
│   │   ├── subnet-info.tsx
│   │   ├── calculator.tsx
│   │   └── downloader.tsx
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx        ← Dashboard utama
├── lib/
│   ├── ipUtils.ts
│   └── registry.ts     ← Daftarkan app di sini
├── next.config.js
├── tailwind.config.js
└── package.json
```
