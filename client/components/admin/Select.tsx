"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

export type SelectOption = { value: string; label: string; /** A second, quieter line (type, category, code). */ hint?: string };

/**
 * The panel's dropdown. Looks like the other inputs when closed; opens a list
 * (with a search once there are more than eight choices) that drops below, or
 * above when there's no room. Arrow keys, Enter and Esc work as in a native one.
 */
export function Select({
  value,
  onChange,
  options,
  placeholder,
  ariaLabel,
  size,
  className = "",
  disabled,
  search,
}: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  /** Shown when nothing is picked. Doesn't add a choice; add `{ value: "" }` to the options for that. */
  placeholder?: string;
  ariaLabel?: string;
  size?: "sm";
  className?: string;
  disabled?: boolean;
  /** Force the search box on or off (default: on past eight choices). */
  search?: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number; maxH: number } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  /** When the list last closed on an outside press (see the trigger's onClick). */
  const closedAt = useRef(0);

  const current = options.find((o) => o.value === value);
  const searchable = search ?? options.length > 8;
  const needle = q.trim().toLowerCase();
  const shown = needle ? options.filter((o) => `${o.label} ${o.hint ?? ""}`.toLowerCase().includes(needle)) : options;

  const close = (focus = true) => {
    setOpen(false);
    if (focus) trigger.current?.focus();
  };
  const pick = (v: string) => {
    if (v !== value) onChange(v);
    close();
  };

  // Place the list against the trigger, flipping upward near the bottom of the screen.
  useLayoutEffect(() => {
    if (!open || !trigger.current) return;
    const place = () => {
      const r = trigger.current!.getBoundingClientRect();
      const below = innerHeight - r.bottom - 12;
      const above = r.top - 12;
      const up = below < 260 && above > below;
      const width = Math.min(Math.max(r.width, 240), innerWidth - 16);
      const left = Math.max(8, Math.min(r.left, innerWidth - width - 8));
      setPos(up ? { left, width, bottom: innerHeight - r.top + 6, maxH: Math.min(380, above) } : { left, width, top: r.bottom + 6, maxH: Math.min(380, below) });
    };
    place();
    addEventListener("resize", place);
    return () => removeEventListener("resize", place);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!pop.current?.contains(t) && !trigger.current?.contains(t)) {
        closedAt.current = e.timeStamp;
        close(false);
      }
    };
    // The page scrolling would leave the list floating: close it (scrolling inside the list is fine).
    const scrolled = (e: Event) => !pop.current?.contains(e.target as Node) && close(false);
    document.addEventListener("pointerdown", away);
    addEventListener("scroll", scrolled, true);
    return () => {
      document.removeEventListener("pointerdown", away);
      removeEventListener("scroll", scrolled, true);
    };
  }, [open]);

  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-i="${hi}"]`)?.scrollIntoView({ block: "nearest" });
  }, [hi, open]);

  const openList = () => {
    if (disabled) return;
    setQ("");
    setHi(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };

  const keys = (e: KeyboardEvent) => {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        openList();
      }
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setHi((h) => Math.min(shown.length - 1, h + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHi((h) => Math.max(0, h - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (shown[hi]) pick(shown[hi].value);
    } else if (e.key === "Tab") {
      close(false);
    }
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={`adm-select ${className}`}
        data-size={size}
        data-open={open ? "" : undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={(e) => {
          // Fields sit inside a <label>, which forwards any click in it to this button. A press
          // just outside the open list closes it, and that forwarded click must not reopen it.
          if (!open && e.timeStamp - closedAt.current < 400) return;
          if (open) close();
          else openList();
        }}
        onKeyDown={keys}
      >
        <span className={current && current.label ? "adm-select-value" : "adm-select-placeholder"}>{current?.label || placeholder || "Choose…"}</span>
        <svg aria-hidden viewBox="0 0 16 16" className="adm-select-chev" fill="none" stroke="currentColor" strokeWidth={1.5}>
          <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && pos && (
        <div
          ref={pop}
          className="adm-select-pop"
          data-up={pos.bottom !== undefined ? "" : undefined}
          style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxH }}
          onKeyDown={keys}
          // Clicks in the list must not reach the surrounding <label>, which would press the trigger
          // again and reopen the list just picked from.
          onClick={(e) => {
            if (!(e.target as HTMLElement).closest("input")) e.preventDefault();
          }}
        >
          {searchable && (
            <input
              className="adm-select-search"
              placeholder={`Search ${options.length}…`}
              value={q}
              autoFocus
              aria-label="Search the choices"
              onChange={(e) => {
                setQ(e.target.value);
                setHi(0);
              }}
            />
          )}
          <ul ref={list} id={`${id}-list`} role="listbox" aria-label={ariaLabel} className="adm-select-list" tabIndex={searchable ? -1 : 0} autoFocus={!searchable}>
            {shown.map((o, i) => (
              <li
                key={o.value}
                role="option"
                data-i={i}
                aria-selected={o.value === value}
                data-hi={i === hi ? "" : undefined}
                onPointerEnter={() => setHi(i)}
                onClick={() => pick(o.value)}
              >
                <span className="min-w-0">
                  <span className="adm-select-label">{o.label}</span>
                  {o.hint && <span className="adm-select-hint">{o.hint}</span>}
                </span>
              </li>
            ))}
            {!shown.length && <li className="adm-select-none">Nothing matches “{q}”.</li>}
          </ul>
        </div>
      )}
    </>
  );
}
