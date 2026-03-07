import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AlfBox",
  description: "Kumpulan tools jaringan & utilitas",
  icons: {
    icon: "/favicon.svg",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
