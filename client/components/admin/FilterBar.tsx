"use client";

import { FILTER_TRANSITION } from "./ui";

import { Fragment, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** A text target for the search box: "Search Email for: …". `id` "" searches everything. */
export interface SearchField {
  id: string;
  label: string;
}
/** One group of filters, kept in one URL parameter. Picking another choice replaces the first. */
export interface FilterSection {
  param: string;
  title: string;
  options: { value: string; label: string }[];
  /** Also offer its choices while typing ("Event: Rangamancha"). */
  typeahead?: boolean;
}
export interface FilterBarProps {
  placeholder?: string;
  fields?: SearchField[];
  sections: FilterSection[];
  /** Ways to group the rows on screen (URL parameter `group`). */
  groups?: { value: string; label: string }[];
  /** Saved searches are kept in this browser under this name. */
  storageKey: string;
}

type Facet = { key: string; kind: "search" | "filter" | "group"; title: string; value: string; clear: Record<string, null> };
type Saved = { name: string; qs: string };
type Suggestion = { key: string; label: ReactNode; patch: Record<string, string | null> };

const ANY: SearchField[] = [{ id: "", label: "Anything" }];
/** Case and accents ignored: "creditos" finds "créditos". */
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const Icon = ({ d, size = 13 }: { d: string; size?: number }) => (
  <svg aria-hidden viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);
const I = {
  search: "M7 11.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM10.5 10.5 14 14",
  filter: "M2 3.5h12L9.5 9v4l-3 1V9L2 3.5Z",
  group: "M8 2 2 5l6 3 6-3-6-3ZM2 8l6 3 6-3M2 11l6 3 6-3",
  star: "m8 2 1.8 3.9 4.2.5-3.1 2.9.8 4.2L8 11.4l-3.7 2.1.8-4.2L2 6.4l4.2-.5L8 2Z",
  x: "M4 4l8 8M12 4l-8 8",
  down: "M4 6l4 4 4-4",
};

/**
 * One bar for search, filters, grouping and saved searches. Typing offers
 * where to look ("Search Email for: …") and matching choices from closed lists;
 * Enter adds the choice as a chip. Backspace in an empty box removes the last
 * chip. The arrow opens Filters / Group by / Saved. Everything lives in the URL,
 * so a filtered list can be bookmarked, shared and exported as shown.
 */
export function FilterBar({ placeholder = "Search…", fields = ANY, sections, groups, storageKey }: FilterBarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  const [focused, setFocused] = useState(false);
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<Saved[]>([]);
  const [naming, setNaming] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const panelId = useId();

  /** The parameters this bar owns; anything else in the URL (a view switch) is left alone. */
  const owned = useMemo(() => ["q", "qin", "group", ...sections.map((s) => s.param)], [sections]);

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    next.delete("page");
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false, transitionTypes: [FILTER_TRANSITION] });
  };

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- saved searches live in this browser; read once after hydration
      setSaved(JSON.parse(localStorage.getItem(`ecl-saved:${storageKey}`) ?? "[]"));
    } catch {
      /* unreadable: start empty */
    }
  }, [storageKey]);
  const store = (next: Saved[]) => {
    setSaved(next);
    localStorage.setItem(`ecl-saved:${storageKey}`, JSON.stringify(next));
  };

  const facets: Facet[] = [];
  const q = params.get("q") ?? "";
  if (q) {
    const field = fields.find((f) => f.id === (params.get("qin") ?? "")) ?? fields[0];
    facets.push({ key: "q", kind: "search", title: field.label, value: q, clear: { q: null, qin: null } });
  }
  for (const s of sections) {
    const v = params.get(s.param);
    const o = v ? s.options.find((x) => x.value === v) : null;
    if (o) facets.push({ key: s.param, kind: "filter", title: s.title, value: o.label, clear: { [s.param]: null } });
  }
  const group = groups?.find((g) => g.value === params.get("group"));
  if (group) facets.push({ key: "group", kind: "group", title: "Grouped by", value: group.label, clear: { group: null } });

  const ownQs = () => {
    const mine = new URLSearchParams();
    for (const k of owned) {
      const v = params.get(k);
      if (v) mine.set(k, v);
    }
    return mine.toString();
  };
  const currentQs = ownQs();
  const clearAll = () => set(Object.fromEntries(owned.map((k) => [k, null])));
  const apply = (qs: string) => {
    const patch: Record<string, string | null> = Object.fromEntries(owned.map((k) => [k, null]));
    for (const [k, v] of new URLSearchParams(qs)) if (owned.includes(k)) patch[k] = v;
    set(patch);
    setOpen(false);
  };

  const typed = text.trim();
  const suggestions = useMemo((): Suggestion[] => {
    if (!typed) return [];
    const needle = fold(typed);
    const closed = sections
      .filter((s) => s.typeahead)
      .flatMap((s) =>
        s.options
          .filter((o) => fold(o.label).includes(needle))
          .slice(0, 5)
          .map((o) => ({
            key: `${s.param}=${o.value}`,
            patch: { [s.param]: o.value },
            label: (
              <>
                {s.title}: <b>{o.label}</b>
              </>
            ),
          })),
      );
    const texts = fields.map((f) => ({
      key: `q:${f.id}`,
      patch: { q: typed, qin: f.id || null },
      label: (
        <>
          Search <b>{f.label}</b> for: {typed}
        </>
      ),
    }));
    return [...texts, ...closed];
  }, [typed, fields, sections]);
  const suggesting = focused && suggestions.length > 0;

  const choose = (i: number) => {
    const s = suggestions[i];
    if (!s) return;
    set(s.patch);
    setText("");
    setActive(0);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" && suggesting) {
      e.preventDefault();
      setActive((a) => (a + 1) % suggestions.length);
    } else if (e.key === "ArrowUp" && suggesting) {
      e.preventDefault();
      setActive((a) => (a - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === "Enter" && suggesting) {
      e.preventDefault();
      choose(active);
    } else if (e.key === "Backspace" && !text && facets.length) {
      set(facets[facets.length - 1].clear);
    } else if (e.key === "Escape") {
      setText("");
      setOpen(false);
    }
  };

  // The panel closes on a click elsewhere or Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        input.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const savedHere = saved.find((s) => s.qs === currentQs && currentQs);

  return (
    <div ref={root} className="adm-fbar">
      <div className="adm-fbar-box">
        {/* A click anywhere on the bar goes to the input; chips keep their own buttons. */}
        <div className="adm-fbar-field" onClick={() => input.current?.focus()}>
          <span className="mx-1 flex-none text-parchment/35">
            <Icon d={I.search} size={14} />
          </span>
          {facets.map((f) => (
            <span key={f.key} className="adm-facet" data-kind={f.kind} title={`${f.title}: ${f.value}`}>
              <span className="adm-facet-kind">{f.kind === "search" ? f.title : <Icon d={f.kind === "group" ? I.group : I.filter} size={11} />}</span>
              <span className="adm-facet-value">{f.value}</span>
              <button
                type="button"
                aria-label={`Remove ${f.title}: ${f.value}`}
                onClick={(e) => {
                  e.stopPropagation();
                  set(f.clear);
                }}
              >
                <Icon d={I.x} size={10} />
              </button>
            </span>
          ))}
          <input
            ref={input}
            value={text}
            role="combobox"
            aria-label="Search"
            aria-autocomplete="list"
            aria-expanded={suggesting}
            aria-controls={listId}
            aria-activedescendant={suggesting ? `${listId}-${active}` : undefined}
            placeholder={facets.length ? "" : placeholder}
            onChange={(e) => {
              setText(e.target.value);
              setActive(0);
              if (e.target.value) setOpen(false);
            }}
            onKeyDown={onKeyDown}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
          />
        </div>
        {facets.length > 0 && (
          <button type="button" className="adm-fbar-btn" aria-label="Clear search, filters and grouping" title="Clear everything" onClick={clearAll}>
            <Icon d={I.x} />
          </button>
        )}
        <button type="button" className="adm-fbar-btn adm-fbar-toggle" aria-label="Filters, group by and saved searches" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)}>
          <span>Filters</span>
          <span className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`}>
            <Icon d={I.down} />
          </span>
        </button>
      </div>

      {suggesting && (
        <ul id={listId} role="listbox" aria-label="Search in" className="adm-fbar-pop">
          {suggestions.map((s, i) => (
            // Keyboard is handled on the input; mousedown so the input keeps focus.
            <li
              key={s.key}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(i);
              }}
            >
              {s.label}
            </li>
          ))}
        </ul>
      )}

      {open && (
        <div id={panelId} className="adm-fpanel">
          <section>
            <h3>
              <Icon d={I.filter} /> Filters
            </h3>
            {sections.map((s) => (
              <Fragment key={s.param}>
                <h4>{s.title}</h4>
                <div className={s.options.length > 9 ? "adm-fpanel-scroll" : undefined}>
                  {s.options.map((o) => {
                    const on = params.get(s.param) === o.value;
                    return (
                      <button key={o.value} type="button" role="menuitemcheckbox" aria-checked={on} onClick={() => {
                          set({ [s.param]: on ? null : o.value });
                          setOpen(false);
                        }}>
                        {o.label}
                      </button>
                    );
                  })}
                </div>
              </Fragment>
            ))}
          </section>

          {groups && (
            <section>
              <h3>
                <Icon d={I.group} /> Group by
              </h3>
              {groups.map((g) => {
                const on = params.get("group") === g.value;
                return (
                  <button key={g.value} type="button" role="menuitemcheckbox" aria-checked={on} onClick={() => {
                      set({ group: on ? null : g.value });
                      setOpen(false);
                    }}>
                    {g.label}
                  </button>
                );
              })}
              <p>Groups the rows on this page. Click a group heading to fold it.</p>
            </section>
          )}

          <section>
            <h3>
              <Icon d={I.star} /> Saved
            </h3>
            {saved.map((s) => (
              <div key={s.name} className="adm-fpanel-saved">
                <button type="button" role="menuitemcheckbox" aria-checked={s.qs === currentQs} onClick={() => apply(s.qs)}>
                  {s.name}
                </button>
                <button type="button" aria-label={`Delete saved search ${s.name}`} onClick={() => store(saved.filter((x) => x.name !== s.name))}>
                  <Icon d={I.x} size={10} />
                </button>
              </div>
            ))}
            {!saved.length && <p>Set up a search you use often, then save it here. Saved in this browser.</p>}
            {naming === null ? (
              <button type="button" className="adm-fpanel-save" disabled={!currentQs || Boolean(savedHere)} onClick={() => setNaming(facets.map((f) => f.value).join(", ").slice(0, 40))}>
                {savedHere ? `Saved as “${savedHere.name}”` : "Save current search"}
              </button>
            ) : (
              <form
                className="mt-2 flex gap-1.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = naming.trim();
                  if (!name) return;
                  store([...saved.filter((x) => x.name !== name), { name, qs: currentQs }].sort((a, b) => a.name.localeCompare(b.name)));
                  setNaming(null);
                }}
              >
                <input className="adm-input" data-size="sm" autoFocus maxLength={40} value={naming} onChange={(e) => setNaming(e.target.value)} aria-label="Name for this search" />
                <button type="submit" className="adm-btn" data-size="sm" data-variant="primary">
                  Save
                </button>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

/**
 * Groups table rows under fold-away headings. Use in place of `rows.map(render)`:
 * `{grouped(rows, (r) => <tr …/>)}`. With no grouping picked it is a plain map.
 */
export function useGrouped<T>(by: ((row: T) => string) | null | undefined, colSpan: number) {
  const [closed, setClosed] = useState<Set<string>>(new Set());
  return (rows: T[], render: (row: T) => ReactNode): ReactNode => {
    if (!by) return rows.map(render);
    const groups = new Map<string, T[]>();
    for (const r of rows) {
      const k = by(r) || "—";
      groups.set(k, [...(groups.get(k) ?? []), r]);
    }
    return [...groups]
      .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
      .map(([label, list]) => {
        const folded = closed.has(label);
        return (
          <Fragment key={label}>
            <tr className="adm-group">
              <td colSpan={colSpan}>
                <button
                  type="button"
                  aria-expanded={!folded}
                  onClick={() =>
                    setClosed((prev) => {
                      const next = new Set(prev);
                      if (folded) next.delete(label);
                      else next.add(label);
                      return next;
                    })
                  }
                >
                  <span className={`inline-block transition-transform duration-150 ${folded ? "-rotate-90" : ""}`}>▾</span>
                  <span>{label}</span>
                  <span className="adm-num">{list.length}</span>
                </button>
              </td>
            </tr>
            {!folded && list.map(render)}
          </Fragment>
        );
      });
  };
}
