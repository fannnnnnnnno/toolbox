import { ComponentType } from "react";
import dynamic from "next/dynamic";

export interface AppMeta {
  id: string;
  title: string;
  description: string;
  icon: string;
  category: "network" | "utility" | "security";
}

const apps: Record<string, ComponentType> = {
  weather:       dynamic(() => import("@/app/apps/weather")),
  clock:         dynamic(() => import("@/app/apps/clock")),
  translator:    dynamic(() => import("@/app/apps/translator")),
  calculator:    dynamic(() => import("@/app/apps/calculator")),

  vlsm:          dynamic(() => import("@/app/apps/vlsm")),
  "subnet-info": dynamic(() => import("@/app/apps/subnet-info")),
  ping:          dynamic(() => import("@/app/apps/ping")),
  portscan:      dynamic(() => import("@/app/apps/portscan")),
  dns:           dynamic(() => import("@/app/apps/dns")),
  downloader:    dynamic(() => import("@/app/apps/downloader")),
  speedtest:     dynamic(() => import("@/app/apps/speedtest")),
  qrcode:        dynamic(() => import("@/app/apps/qrcode")),
  // 👇 DAFTARKAN APP BARU DI SINI
};

export const APP_REGISTRY: AppMeta[] = [
  // ── Utilitas ──
  {
    id: "weather",
    title: "Cuaca",
    description: "Cuaca real-time & prakiraan 7 hari",
    icon: "🌤",
    category: "utility",
  },
  {
    id: "clock",
    title: "Jam & Tanggal",
    description: "Waktu WIB, Masehi & Hijriah",
    icon: "◷",
    category: "utility",
  },
  {
    id: "translator",
    title: "Translator",
    description: "Terjemahkan teks ke 18 bahasa",
    icon: "⇌",
    category: "utility",
  },
  {
    id: "calculator",
    title: "Calculator",
    description: "Kalkulator aritmatika standar",
    icon: "⊞",
    category: "utility",
  },

  {
    id: "downloader",
    title: "TikTok & Reels",
    description: "Download video TikTok & Instagram Reels tanpa watermark",
    icon: "↓",
    category: "utility",
  },
  {
    id: "speedtest",
    title: "Speed Test",
    description: "Test kecepatan internet: ping, download & upload",
    icon: "⚡",
    category: "network",
  },
  {
    id: "qrcode",
    title: "QR Code Generator",
    description: "Buat QR dari teks, URL, WiFi, WhatsApp",
    icon: "▣",
    category: "utility",
  },
  // ── Jaringan ──
  {
    id: "ping",
    title: "Ping Tool",
    description: "Test koneksi & latensi ke host/IP",
    icon: "◎",
    category: "network",
  },
  {
    id: "portscan",
    title: "Port Scanner",
    description: "Scan port terbuka pada host/IP",
    icon: "⊡",
    category: "network",
  },
  {
    id: "dns",
    title: "DNS Lookup",
    description: "Cek record A, MX, NS, TXT, CNAME",
    icon: "⊕",
    category: "network",
  },
  {
    id: "vlsm",
    title: "VLSM Calculator",
    description: "Variable Length Subnet Masking",
    icon: "◈",
    category: "network",
  },
  {
    id: "subnet-info",
    title: "Subnet Info",
    description: "Analisis CIDR & detail subnet",
    icon: "⊟",
    category: "network",
  },
  // 👇 TAMBAH APP BARU DI SINI
];

export function getAppComponent(id: string): ComponentType | null {
  return apps[id] ?? null;
}

export const CATEGORY_LABELS: Record<AppMeta["category"], string> = {
  network:  "Jaringan",
  utility:  "Utilitas",
  security: "Security",
};
