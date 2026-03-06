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
  vlsm:          dynamic(() => import("@/app/apps/vlsm")),
  "subnet-info": dynamic(() => import("@/app/apps/subnet-info")),
  calculator:    dynamic(() => import("@/app/apps/calculator")),
  downloader:    dynamic(() => import("@/app/apps/downloader")),
  clock:         dynamic(() => import("@/app/apps/clock")),
  translator:    dynamic(() => import("@/app/apps/translator")),
  weather:       dynamic(() => import("@/app/apps/weather")),
  // 👇 DAFTARKAN APP BARU DI SINI
};

export const APP_REGISTRY: AppMeta[] = [
  {
    id: "weather",
    title: "Cuaca",
    description: "Cuaca real-time & prakiraan 7 hari berdasarkan lokasi",
    icon: "🌤",
    category: "utility",
  },
  {
    id: "clock",
    title: "Jam & Tanggal",
    description: "Waktu real-time sinkron WIB (UTC+7)",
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
  {
    id: "calculator",
    title: "Calculator",
    description: "Kalkulator aritmatika standar",
    icon: "⊞",
    category: "utility",
  },
  {
    id: "downloader",
    title: "Media Downloader",
    description: "Download video/audio dari YouTube, TikTok, dan 1000+ platform",
    icon: "↓",
    category: "utility",
  },
  // 👇 TAMBAH METADATA APP BARU DI SINI
];

export function getAppComponent(id: string): ComponentType | null {
  return apps[id] ?? null;
}

export const CATEGORY_LABELS: Record<AppMeta["category"], string> = {
  network:  "Jaringan",
  utility:  "Utilitas",
  security: "Security",
};
