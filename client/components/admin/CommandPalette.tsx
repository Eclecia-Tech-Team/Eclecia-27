"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { AdminIdentity } from "@/lib/admin/access";
import { globalSearch, type SearchHit } from "@/lib/admin/actions/search";
import { NAV_GROUPS, allowed } from "./nav";
import { useAdminHref } from "./base";

const KIND: Record<SearchHit["kind"], string> = { event: "Event", person: "Person", team: "Team", registration: "Registration", ambassador: "Ambassador" };

/** ⌘K: jump to any screen, or find an event, person, team, registration ID or ambassador. */
export function CommandPalette({ open, onClose, admin }: { open: boolean; onClose: () => void; admin: AdminIdentity }) {
  const router = useRouter();
  const ah = useAdminHref();
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ for: string; hits: SearchHit[] } | null>(null);
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const pages = useMemo(
    () =>
      NAV_GROUPS.flatMap((g) => g.items)
        .filter((n) => allowed(admin, n.gate))
        .map((n) => ({ kind: "page" as const, id: n.href, title: n.label, sub: "Go to", href: ah(n.href) })),
    [admin, ah],
  );

  const term = q.trim();
  useEffect(() => {
    if (!open || term.length < 2) return;
    let live = true;
    const t = setTimeout(async () => {
      const hits = await globalSearch(term).catch(() => []);
      if (live) setFound({ for: term, hits });
    }, 180);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [term, open]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const items = useMemo(() => {
    const matchingPages = term ? pages.filter((p) => p.title.toLowerCase().includes(term.toLowerCase())) : pages;
    const hits = term.length >= 2 && found?.for === term ? found.hits : [];
    return [...matchingPages, ...hits];
  }, [pages, term, found]);
  const current = Math.min(index, Math.max(0, items.length - 1));
  const searching = term.length >= 2 && found?.for !== term;

  if (!open) return null;
  const go = (href: string) => {
    onClose();
    setQ("");
    router.push(href);
  };

  return (
    <>
      <div className="adm-scrim" onClick={onClose} aria-hidden />
      <div className="adm-modal adm-palette" role="dialog" aria-modal="true" aria-label="Search">
        <div className="flex items-center gap-3 border-b border-[var(--a-line)] px-5">
          <svg aria-hidden viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-gold" fill="none" stroke="currentColor" strokeWidth={1.4}>
            <circle cx="7" cy="7" r="4.5" />
            <path d="M10.5 10.5L14 14" strokeLinecap="round" />
          </svg>
          <input data-bare=""
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setIndex(Math.min(items.length - 1, current + 1));
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setIndex(Math.max(0, current - 1));
              }
              if (e.key === "Enter" && items[current]) go(items[current].href);
            }}
            placeholder="A name, email, phone, team code, REG- ID, event…"
            className="h-14 w-full bg-transparent text-[15.5px] text-parchment outline-none placeholder:text-parchment/30"
            aria-label="Search"
          />
          <span className="adm-kbd shrink-0">esc</span>
        </div>
        <ul className="max-h-[52vh] overflow-y-auto py-2" role="listbox">
          {items.map((it, i) => (
            <li key={`${it.kind}:${it.id}`} role="option" aria-selected={i === current}>
              <button
                type="button"
                onMouseEnter={() => setIndex(i)}
                onClick={() => go(it.href)}
                className={`flex w-full items-center gap-4 px-5 py-2.5 text-left ${i === current ? "bg-[rgba(217,164,65,0.09)]" : ""}`}
              >
                <span className="adm-label w-[92px] shrink-0 !text-parchment/35">{it.kind === "page" ? "Go to" : KIND[it.kind]}</span>
                <span className="min-w-0 flex-1 truncate text-[14px] text-parchment">{it.title}</span>
                {it.kind !== "page" && <span className="min-w-0 max-w-[45%] truncate text-[12.5px] text-parchment/45">{it.sub}</span>}
              </button>
            </li>
          ))}
          {!items.length && <li className="px-5 py-6 text-[13.5px] text-parchment/45">{searching ? "Searching…" : "Nothing matches."}</li>}
        </ul>
      </div>
    </>
  );
}
