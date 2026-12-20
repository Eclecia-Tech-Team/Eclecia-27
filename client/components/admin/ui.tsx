"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type ButtonHTMLAttributes, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Ticker } from "./ticker";
import { useAdminRoute } from "./base";
import { groupOf } from "./nav";

/* ---------- Toasts ---------- */

type Toast = { id: number; text: string; tone: "ok" | "bad" };
const listeners = new Set<(t: Toast) => void>();
let seq = 0;

/** Small confirmation in the corner. */
export function toast(text: string, tone: Toast["tone"] = "ok") {
  const t = { id: ++seq, text, tone };
  listeners.forEach((l) => l(t));
}

export function Toaster() {
  const [items, setItems] = useState<Toast[]>([]);
  useEffect(() => {
    const add = (t: Toast) => {
      setItems((list) => [...list.slice(-3), t]);
      setTimeout(() => setItems((list) => list.filter((x) => x.id !== t.id)), t.tone === "bad" ? 6500 : 3200);
    };
    listeners.add(add);
    return () => void listeners.delete(add);
  }, []);
  return (
    <div className="adm-toasts pointer-events-none fixed bottom-5 right-5 z-[80] flex max-w-[calc(100vw-2.5rem)] flex-col gap-2" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className="adm-toast" data-tone={t.tone}>
          {t.text}
        </div>
      ))}
    </div>
  );
}

/* ---------- Running server actions ---------- */

type Result = { ok: true } | { ok: false; error: string };

/** Runs a server action, toasts its error (or `success`), and refreshes the page's server data on success. */
export function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = useCallback(
    <R extends Result>(
      fn: () => Promise<R>,
      opts: { success?: string | ((r: Extract<R, { ok: true }>) => string); onOk?: (r: Extract<R, { ok: true }>) => void; refresh?: boolean } = {},
    ) =>
      start(async () => {
        try {
          const r = await fn();
          if (!r.ok) return toast(r.error, "bad");
          const ok = r as Extract<R, { ok: true }>;
          if (opts.success) toast(typeof opts.success === "function" ? opts.success(ok) : opts.success);
          opts.onOk?.(ok);
          if (opts.refresh !== false) router.refresh();
        } catch {
          toast("Something went wrong. Try again.", "bad");
        }
      }),
    [router],
  );
  return { run, pending };
}

/* ---------- Buttons ---------- */

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "danger" | "ghost"; size?: "sm" | "icon" };
export function Button({ variant, size, className = "", type = "button", ...rest }: BtnProps) {
  return <button type={type} data-variant={variant} data-size={size} className={`adm-btn ${className}`} {...rest} />;
}

/** Button that asks again on the first click, for anything that can't be undone. */
export function ConfirmButton({ children, confirm = "Sure?", onConfirm, ...rest }: Omit<BtnProps, "onClick"> & { confirm?: ReactNode; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3500);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <Button
      {...rest}
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else setArmed(true);
      }}
    >
      {armed ? confirm : children}
    </Button>
  );
}

/** Copies text; shows a tick for a moment. */
export function Copy({ text, label }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  if (!text) return null;
  return (
    <button
      type="button"
      className="adm-code group inline-flex min-w-0 max-w-full items-center gap-1.5 text-gold transition-colors hover:text-[#ffd875]"
      title="Copy"
      onClick={(e) => {
        e.stopPropagation();
        void navigator.clipboard.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1400);
        });
      }}
    >
      <span className="truncate">{label ?? text}</span>
      <span aria-hidden className="shrink-0 text-[10px] text-parchment/40 group-hover:text-parchment/70">
        {done ? "✓" : "⧉"}
      </span>
    </button>
  );
}

/* ---------- Form bits ---------- */

export function Field({ label, hint, children, className = "" }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-1.5 ${className}`}>
      <span className="adm-label">{label}</span>
      {children}
      {hint && <span className="text-[12px] leading-snug text-parchment/45">{hint}</span>}
    </label>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)} className="adm-switch" />;
}

/** Switch with its label beside it, for forms. */
export function SwitchRow({ label, hint, checked, onChange, disabled }: { label: string; hint?: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className="flex items-start gap-3">
      <div className="pt-0.5">
        <Switch checked={checked} onChange={onChange} label={label} disabled={disabled} />
      </div>
      <div>
        <div className="text-[14px]">{label}</div>
        {hint && <div className="text-[12.5px] leading-snug text-parchment/50">{hint}</div>}
      </div>
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; label: string }) {
  return (
    <div className="adm-seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ---------- Display bits ---------- */

export type Tone = "ok" | "warn" | "bad" | "info" | "mute" | "gold";
export function Badge({ tone = "mute", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className="adm-badge" data-tone={tone}>
      {children}
    </span>
  );
}
export function Tag({ tone, children }: { tone?: "gold"; children: ReactNode }) {
  return (
    <span className="adm-tag" data-tone={tone}>
      {children}
    </span>
  );
}

/**
 * The title of a screen: an optional eyebrow, the title in Cormorant (a second
 * word, if given as `accent`, in gold italic, the way the site sets its titles),
 * one line of context, and a gold-tipped rule under it all.
 */
export function PageHeader({ eyebrow, title, accent, sub, actions }: { /** Defaults to the screen's nav group. */ eyebrow?: string; title: string; accent?: string; sub?: ReactNode; actions?: ReactNode }) {
  const route = useAdminRoute(usePathname());
  const kicker = eyebrow ?? groupOf(route);
  return (
    <header className="adm-head">
      <div className="min-w-0">
        {kicker && <p className="adm-eyebrow">{kicker}</p>}
        <h1 className="adm-title text-parchment">
          {title}
          {accent && <em> {accent}</em>}
        </h1>
        {sub && <p className="adm-head-sub">{sub}</p>}
      </div>
      {actions && <div className="adm-head-actions">{actions}</div>}
    </header>
  );
}

/** A section: a rule, a heading, then its content. Not a box. */
export function Panel({ title, action, children, className = "", pad = true }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={`adm-panel ${className}`}>
      {(title || action) && (
        <div className="adm-panel-head">
          <h2>{title}</h2>
          {action}
        </div>
      )}
      <div className={pad ? "adm-panel-body" : ""}>{children}</div>
    </section>
  );
}

/** A figure with its label: the building block of every summary strip. */
export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "gold" }) {
  return (
    <div className="adm-reading" data-tone={tone}>
      <span>{label}</span>
      <b>{typeof value === "string" ? <Ticker text={value} id={label} /> : value}</b>
      <small>{sub}</small>
    </div>
  );
}

/** A band of stats sharing hairlines. */
export function StatStrip({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div data-fit="" className={`adm-readings ${className}`}>
      {children}
    </div>
  );
}

export function Meter({ value, max, tone }: { value: number; max: number; tone?: "ok" | "info" }) {
  return (
    <div className="adm-meter" data-tone={tone} role="img" aria-label={`${value} of ${max}`}>
      <span style={{ width: `${max > 0 ? Math.min(100, (value / max) * 100) : 0}%` }} />
    </div>
  );
}

export function Empty({ title, children }: { title?: string; children?: ReactNode }) {
  return (
    <div className="adm-empty">
      {title && <p>{title}</p>}
      {children && <p>{children}</p>}
    </div>
  );
}

export function Initial({ name, size = 32 }: { name: string; size?: number }) {
  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center rounded-full border border-[rgba(217,164,65,0.35)] font-display font-semibold text-gold"
      style={{ width: size, height: size, fontSize: size * 0.46 }}
    >
      {(name.trim()[0] ?? "?").toUpperCase()}
    </span>
  );
}

/* ---------- Overlays ---------- */

/* The page behind an open overlay must not move. `overflow: hidden` alone
   is ignored by phone browsers (iOS Safari scrolls the page anyway), so the
   body is pinned in place and put back where it was on close. A count lets
   overlays stack (a modal over a drawer) without unpinning early. */
let locks = 0;
let saved: { y: number; style: string } | null = null;

export function useScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    if (locks++ === 0) {
      const body = document.body;
      const y = window.scrollY;
      const gutter = window.innerWidth - document.documentElement.clientWidth;
      saved = { y, style: body.getAttribute("style") ?? "" };
      Object.assign(body.style, { position: "fixed", top: `-${y}px`, left: "0", right: "0", width: "100%", overflow: "hidden", paddingRight: gutter > 0 ? `${gutter}px` : "" });
    }
    return () => {
      if (--locks > 0 || !saved) return;
      const { y, style } = saved;
      saved = null;
      if (style) document.body.setAttribute("style", style);
      else document.body.removeAttribute("style");
      window.scrollTo({ top: y, behavior: "instant" });
    };
  }, [active]);
}

function useOverlay(open: boolean, onClose: () => void) {
  useScrollLock(open);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
}

/** Side panel for looking at one thing (a person, a team) without leaving the list. */
export function Drawer({ open, onClose, eyebrow, title, children, footer }: { open: boolean; onClose: () => void; eyebrow?: string; title: ReactNode; children: ReactNode; footer?: ReactNode }) {
  useOverlay(open, onClose);
  // On a phone the panel slides back out when closed instead of vanishing.
  const [shown, setShown] = useState(open);
  const [leaving, setLeaving] = useState(false);
  if (open && (!shown || leaving)) {
    setShown(true);
    setLeaving(false);
  } else if (!open && shown && !leaving) {
    if (window.matchMedia("(max-width: 767px) and (prefers-reduced-motion: no-preference)").matches) setLeaving(true);
    else setShown(false);
  }
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => {
      setShown(false);
      setLeaving(false);
    }, 260);
    return () => clearTimeout(t);
  }, [leaving]);
  if (!shown) return null;
  return (
    <>
      <div className="adm-scrim" data-leaving={leaving || undefined} onClick={onClose} aria-hidden />
      <aside className="adm-drawer" data-leaving={leaving || undefined} role="dialog" aria-modal="true">
        <div className="adm-overlay-head">
          <div className="min-w-0">
            {eyebrow && <p className="adm-eyebrow mb-2">{eyebrow}</p>}
            <div className="adm-h2 !text-[30px] text-parchment [overflow-wrap:anywhere]">{title}</div>
          </div>
          <Button variant="ghost" size="icon" aria-label="Close" onClick={onClose}>
            ✕
          </Button>
        </div>
        <div className="adm-overlay-body">{children}</div>
        {footer && <div className="adm-overlay-foot">{footer}</div>}
      </aside>
    </>
  );
}

export function Modal({ open, onClose, eyebrow, title, children, footer, wide }: { open: boolean; onClose: () => void; eyebrow?: string; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useOverlay(open, onClose);
  if (!open) return null;
  return (
    <>
      <div className="adm-scrim" onClick={onClose} aria-hidden />
      <div className="adm-modal" role="dialog" aria-modal="true" style={wide ? { width: "min(880px, calc(100vw - 32px))" } : undefined}>
        <div className="adm-overlay-head">
          <div>
            {eyebrow && <p className="adm-eyebrow mb-2">{eyebrow}</p>}
            <div className="adm-h2 !text-[28px] text-parchment">{title}</div>
          </div>
          <Button variant="ghost" size="icon" aria-label="Close" onClick={onClose}>
            ✕
          </Button>
        </div>
        <div className="adm-overlay-body">{children}</div>
        {footer && <div className="adm-overlay-foot">{footer}</div>}
      </div>
    </>
  );
}

/* ---------- Sorting ---------- */

type SortDir = "asc" | "desc";
/** Client-side sort for a table: click a header to sort, again to flip. */
export function useSort<T>(rows: T[], initial: { key: keyof T & string; dir?: SortDir }) {
  const [sort, setSort] = useState<{ key: keyof T & string; dir: SortDir }>({ key: initial.key, dir: initial.dir ?? "asc" });
  const sorted = useMemo(() => {
    const out = rows.slice();
    const m = sort.dir === "asc" ? 1 : -1;
    out.sort((a, b) => {
      const x = a[sort.key] as unknown;
      const y = b[sort.key] as unknown;
      if (typeof x === "number" && typeof y === "number") return (x - y) * m;
      if (typeof x === "boolean" && typeof y === "boolean") return (Number(x) - Number(y)) * m;
      return String(x ?? "").localeCompare(String(y ?? ""), undefined, { numeric: true, sensitivity: "base" }) * m;
    });
    return out;
  }, [rows, sort]);
  const toggle = (key: keyof T & string) => setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));
  return { sorted, sort, toggle };
}

export function SortTh<T>({ k, sort, toggle, children, className = "" }: { k: keyof T & string; sort: { key: string; dir: SortDir }; toggle: (k: keyof T & string) => void; children: ReactNode; className?: string }) {
  const active = sort.key === k;
  return (
    <th className={className} aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => toggle(k)}>
        {children}
        <span aria-hidden className="text-[9px]">
          {active ? (sort.dir === "asc" ? "▲" : "▼") : ""}
        </span>
      </button>
    </th>
  );
}

/** Row selection for bulk actions. */
export function useSelection(ids: string[]) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const visible = useMemo(() => new Set(ids), [ids]);
  const selected = useMemo(() => Array.from(picked).filter((id) => visible.has(id)), [picked, visible]);
  const all = ids.length > 0 && selected.length === ids.length;
  return {
    selected,
    has: (id: string) => picked.has(id),
    toggle: (id: string) =>
      setPicked((s) => {
        const next = new Set(s);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      }),
    all,
    some: selected.length > 0 && !all,
    toggleAll: () => setPicked(all ? new Set() : new Set(ids)),
    clear: () => setPicked(new Set()),
  };
}

export function CheckAll({ sel }: { sel: { all: boolean; some: boolean; toggleAll: () => void } }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = sel.some;
  }, [sel.some]);
  return <input ref={ref} type="checkbox" className="adm-check" aria-label="Select all" checked={sel.all} onChange={sel.toggleAll} />;
}

/* ---------- URL-driven filters ---------- */

/** Read and write list filters in the query string, so views are linkable and survive refresh. */
/** Tags a navigation that only changes filters: the screen cross-fades instead of sliding (see app/admin/(panel)/template.tsx). */
export const FILTER_TRANSITION = "adm-filter";

export function useQueryState() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const set = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v);
        else next.delete(k);
      }
      if (!("page" in patch)) next.delete("page");
      const qs = next.toString();
      start(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false, transitionTypes: [FILTER_TRANSITION] }));
    },
    [params, pathname, router],
  );
  const get = useCallback((k: string) => params.get(k) ?? "", [params]);
  return { get, set, pending };
}

/** Search box that updates ?q= after typing pauses. */
export function SearchBox({ placeholder, param = "q" }: { placeholder: string; param?: string }) {
  const { get, set } = useQueryState();
  const [value, setValue] = useState(get(param));
  useEffect(() => {
    if (value === get(param)) return;
    const t = setTimeout(() => set({ [param]: value.trim() || null }), 320);
    return () => clearTimeout(t);
  }, [value, get, set, param]);
  return (
    <div className="relative w-full sm:max-w-xs">
      <svg aria-hidden viewBox="0 0 16 16" className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-parchment/35" fill="none" stroke="currentColor" strokeWidth={1.4}>
        <circle cx="7" cy="7" r="4.5" />
        <path d="M10.5 10.5L14 14" strokeLinecap="round" />
      </svg>
      <input type="search" className="adm-input !pl-9" placeholder={placeholder} value={value} onChange={(e) => setValue(e.target.value)} />
    </div>
  );
}

export function Pager({ page, pages, total, noun }: { page: number; pages: number; total: number; noun: string }) {
  const { set } = useQueryState();
  return (
    <div className="mt-4 flex items-center justify-between gap-3 text-[13px] text-parchment/55">
      <span className="adm-num">
        {total.toLocaleString("en-IN")} {noun}
        {total === 1 ? "" : "s"}
      </span>
      {pages > 1 && (
        <div className="flex items-center gap-2">
          <Button size="sm" disabled={page <= 1} onClick={() => set({ page: String(page - 1) })}>
            ← Prev
          </Button>
          <span className="adm-num">
            {page} / {pages}
          </span>
          <Button size="sm" disabled={page >= pages} onClick={() => set({ page: String(page + 1) })}>
            Next →
          </Button>
        </div>
      )}
    </div>
  );
}

export { ago, fmtDate, fmtDay, num, pct, rupees } from "@/lib/admin/format";
