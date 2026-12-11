"use client";

import type { ReactNode } from "react";
import { ArtPane, Swap } from "@/components/auth/AuthPanel";
import "@/styles/auth.css";

/**
 * The site's own sign-in card (artwork on the left, form on the right), used
 * for the control room's doors: sign-in, code, master key and unlock.
 */
export function AdminAuthCard({ view, titles, children }: { view: string; titles: Record<string, { title: ReactNode; sub: ReactNode }>; children: ReactNode }) {
  return (
    <main className="relative z-10 flex min-h-dvh items-center justify-center px-4 py-12 md:py-16">
      <section className="auth-card relative grid w-full max-w-110 overflow-hidden md:min-h-150 md:max-w-240 md:grid-cols-[5fr_6fr]">
        <ArtPane art="login" line="Behind the curtain." />
        <div className="relative px-7 pt-8 pb-2 sm:px-12 md:pt-12 md:pb-4">
          <header className="mb-8">
            <p className="auth-eyebrow">Eclecia&apos;27 · Control room</p>
            <h1 className="mt-4 font-display text-[40px] font-semibold leading-[1.02] tracking-[-0.01em] text-parchment sm:text-[46px]">
              <Swap active={view} items={Object.entries(titles).map(([id, t]) => ({ id, node: t.title }))} />
            </h1>
            <p className="mt-3 w-full font-sans text-[15px] leading-relaxed text-parchment/60">
              <Swap active={view} className="w-full" items={Object.entries(titles).map(([id, t]) => ({ id, node: t.sub }))} />
            </p>
          </header>
          {children}
        </div>
      </section>
    </main>
  );
}
