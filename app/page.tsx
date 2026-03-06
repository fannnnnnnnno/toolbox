"use client";

import { useState } from "react";
import {
  APP_REGISTRY,
  CATEGORY_LABELS,
  getAppComponent,
  type AppMeta,
} from "@/lib/registry";

export default function Home() {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const activeApp = APP_REGISTRY.find((a) => a.id === activeId);
  const ActiveComponent = activeId ? getAppComponent(activeId) : null;

  const categories = Array.from(new Set(APP_REGISTRY.map((a) => a.category)));

  const filtered = APP_REGISTRY.filter(
    (a) =>
      a.title.toLowerCase().includes(search.toLowerCase()) ||
      a.description.toLowerCase().includes(search.toLowerCase())
  );

  const groupedFiltered = categories
    .map((cat) => ({
      cat,
      apps: filtered.filter((a) => a.category === cat),
    }))
    .filter((g) => g.apps.length > 0);

  return (
    <div className="min-h-screen bg-white font-sans">
      {/* Header */}
      <header className="border-b border-zinc-100 px-6 py-4 flex items-center gap-4 sticky top-0 bg-white/90 backdrop-blur-sm z-10">
        {activeApp ? (
          <>
            <button
              onClick={() => setActiveId(null)}
              className="text-zinc-400 hover:text-zinc-700 transition-colors text-xl leading-none"
            >
              ←
            </button>
            <span className="text-lg">{activeApp.icon}</span>
            <div>
              <h1 className="text-sm font-semibold text-zinc-800 leading-none">
                {activeApp.title}
              </h1>
              <p className="text-xs text-zinc-400 mt-0.5">{activeApp.description}</p>
            </div>
            <span className="ml-auto text-xs bg-zinc-100 text-zinc-500 px-2 py-0.5 rounded-full">
              {CATEGORY_LABELS[activeApp.category]}
            </span>
          </>
        ) : (
          <>
            <div className="w-7 h-7 bg-zinc-800 rounded-lg flex items-center justify-center shrink-0">
              <span className="text-white text-xs">⊞</span>
            </div>
            <h1 className="text-sm font-semibold text-zinc-800">Toolbox</h1>
            <span className="text-xs text-zinc-300 hidden sm:block">|</span>
            <span className="text-xs text-zinc-400 hidden sm:block">
              {APP_REGISTRY.length} apps tersedia
            </span>
            {/* Search */}
            <div className="ml-auto">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari app..."
                className="border border-zinc-200 rounded-lg px-3 py-1.5 text-xs bg-zinc-50 focus:outline-none focus:ring-1 focus:ring-zinc-300 w-36 sm:w-48"
              />
            </div>
          </>
        )}
      </header>

      {/* Content */}
      <main className="max-w-2xl mx-auto">
        {ActiveComponent ? (
          <div className="fade-in">
            <ActiveComponent />
          </div>
        ) : (
          <div className="p-6 fade-in space-y-8">
            {groupedFiltered.length === 0 ? (
              <p className="text-center text-zinc-400 text-sm py-16">
                Tidak ada app ditemukan untuk &ldquo;{search}&rdquo;
              </p>
            ) : (
              groupedFiltered.map(({ cat, apps }) => (
                <section key={cat}>
                  <p className="text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-3">
                    {CATEGORY_LABELS[cat]}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {apps.map((app, i) => (
                      <AppCard
                        key={app.id}
                        app={app}
                        delay={i * 40}
                        onClick={() => setActiveId(app.id)}
                      />
                    ))}
                  </div>
                </section>
              ))
            )}

            {/* Add placeholder */}
            {!search && (
              <div className="rounded-2xl border border-dashed border-zinc-200 p-5 flex items-center gap-4 opacity-40">
                <span className="text-2xl text-zinc-300">+</span>
                <div>
                  <p className="text-xs font-medium text-zinc-400">Tambah App Baru</p>
                  <p className="text-xs text-zinc-300 mt-0.5">
                    Buat komponen di <code className="font-mono">app/apps/</code> lalu daftarkan di{" "}
                    <code className="font-mono">lib/registry.ts</code>
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

function AppCard({
  app,
  delay,
  onClick,
}: {
  app: AppMeta;
  delay: number;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      style={{ animationDelay: `${delay}ms` }}
      className="text-left p-5 rounded-2xl border border-zinc-100 hover:border-zinc-300 hover:shadow-sm transition-all active:scale-[0.98] bg-white group"
    >
      <div className="text-2xl mb-3 text-zinc-500 group-hover:text-zinc-800 transition-colors">
        {app.icon}
      </div>
      <p className="text-sm font-semibold text-zinc-800">{app.title}</p>
      <p className="text-xs text-zinc-400 mt-0.5">{app.description}</p>
    </button>
  );
}
