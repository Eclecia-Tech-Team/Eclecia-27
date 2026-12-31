"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { flushSync } from "react-dom";
import { SiteHeader } from "@/components/common/Header";
import { SiteFooter } from "@/components/common/Footer";
import { PageFade } from "@/components/common/PageFade";
import { Meteors } from "@/components/common/Meteors";
import { GoldButton } from "@/components/common/GoldButton";
import { ASSETS } from "@/constants/assets";
import { depth } from "@/lib/depth";
import type { TeamGroup, TeamPerson } from "@/constants/team";
import { Pelmet, StoneDefs, WindowFrame } from "./architecture";
import { Figure } from "./Figure";
import { PersonDialog } from "./PersonDialog";
import "@/styles/team.css";

/** Event-world art on the roof, left to right: brush and camera, masks, dancer, sitar, book. */
const ROOF = ["celeste", "anubhuti", "taal-tarang", "cadence", "bakya-rongo"];
/** Most members in one row, on wide screens and on phones. */
const WIDE_ROW = 10;
const PHONE_ROW = 4;

type Entry = { person: TeamPerson; velvet: string; group: TeamGroup };
type OpenPerson = (index: number, from: HTMLElement) => void;

/** Curtain colours, taken in turn from storey to storey. */
const VELVETS = ["crimson", "teal", "ochre"];

/** Splits n people into centred rows of at most `max`, as even as they go: 17 is 9 and 8, never 10 and 7. */
function evenRows(n: number, max: number) {
  const rows = Math.ceil(n / max);
  return Array.from({ length: rows }, (_, i) => Math.floor(n / rows) + (i < n % rows ? 1 : 0));
}

/** Indexes that start a new row, given the row sizes. */
const rowStarts = (rows: number[]) => new Set(rows.slice(0, -1).map((_, i) => rows.slice(0, i + 1).reduce((a, b) => a + b, 0)));

/** Distance from the middle of its row, for the lights. */
function reachIn(rows: number[], index: number) {
  let i = index;
  for (const size of rows) {
    if (i < size) return Math.ceil(Math.abs(i - (size - 1) / 2) + 0.5);
    i -= size;
  }
  return 0;
}

/** Whichever storey is across the middle of the screen, or null above and below the building. */
function useCurrentStorey(tower: RefObject<HTMLDivElement | null>) {
  const [current, setCurrent] = useState<string | null>(null);
  useEffect(() => {
    const storeys = [...(tower.current?.querySelectorAll<HTMLElement>("[data-storey]") ?? [])];
    const crossing = new Set<string>();
    const seen = new IntersectionObserver(
      (entries) => {
        for (const e of entries) crossing[e.isIntersecting ? "add" : "delete"](e.target.id);
        setCurrent(storeys.findLast((s) => crossing.has(s.id))?.id ?? null);
      },
      { rootMargin: "-55% 0px -44% 0px" },
    );
    for (const s of storeys) seen.observe(s);
    return () => seen.disconnect();
  }, [tower]);
  return current;
}

/** Lights a storey's windows, centre outwards, the first time it scrolls into view. */
function useHouseLights() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const storeys = [...root.querySelectorAll<HTMLElement>("[data-storey]")];
    const seen = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          (e.target as HTMLElement).dataset.lights = "on";
          seen.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -22% 0px" },
    );
    for (const s of storeys) {
      // Only what is still below the fold starts dark; nothing on screen blinks.
      if (s.getBoundingClientRect().top < window.innerHeight * 0.78) continue;
      s.dataset.lights = "off";
      seen.observe(s);
    }
    return () => seen.disconnect();
  }, []);
  return ref;
}

interface WindowProps {
  person: TeamPerson;
  /** Shown under the name; members go without. */
  label?: string;
  index: number;
  open: boolean;
  onOpen: OpenPerson;
  /** Steps from the centre of the storey, for the lights. */
  reach: number;
}

function PersonWindow({ person, label, index, open, onOpen, reach }: WindowProps) {
  return (
    <button
      type="button"
      className="tm-cell"
      data-person={index}
      data-open={open || undefined}
      style={{ "--reach": reach } as CSSProperties}
      onClick={(e) => onOpen(index, e.currentTarget)}
      aria-haspopup="dialog"
    >
      <span className="tm-window">
        <span className="tm-opening">
          <Figure person={person} />
        </span>
        <WindowFrame />
      </span>
      <span className="tm-plate">
        <span className="tm-name">{person.name}</span>
        {label && <span className="tm-role">{label}</span>}
      </span>
    </button>
  );
}

interface StoreyProps {
  group: TeamGroup;
  velvet: string;
  first: number;
  openIndex: number | null;
  onOpen: OpenPerson;
}

function Storey({ group, velvet, first, openIndex, onOpen }: StoreyProps) {
  const { heads, leads, members } = group;
  // Two or four leads stand either side of one or two heads. Any other count would sit lopsided, so gets its own row.
  const flanked = heads.length <= 2 && (leads.length === 2 || leads.length === 4);
  const side = leads.length / 2;
  // A lone lead stands between the two heads.
  const between = heads.length === 2 && leads.length === 1;
  const wide = evenRows(members.length, WIDE_ROW);
  const wideStarts = rowStarts(wide);
  const phoneStarts = rowStarts(evenRows(members.length, PHONE_ROW));
  // Event coordinators each look after a different event, so theirs is worth saying.
  const mixed = members.some((m) => m.role !== members[0].role);
  const at = (index: number) => ({ index, open: openIndex === index, onOpen });

  return (
    <section
      className="tm-storey"
      id={group.slug}
      data-storey
      data-velvet={velvet}
      data-layout={between ? "between" : flanked ? "flanked" : "stacked"}
      style={{ "--heads": heads.length, "--side": flanked ? side : 0, "--cols": wide[0] ?? 1 } as CSSProperties}
    >
      <Pelmet />
      <div className="tm-wall">
        <header className="tm-title">
          <h2>{group.name}</h2>
          <p>{group.about}</p>
        </header>
        <div className="tm-top">
          {heads.length > 0 && (
            <ul className="tm-heads" data-count={heads.length} aria-label={`${group.name}, heads`}>
              {heads.map((person, i) => (
                <li key={i}>
                  <PersonWindow person={person} label="Head" reach={0} {...at(first + i)} />
                </li>
              ))}
            </ul>
          )}
          {leads.length > 0 && (
            <ul className="tm-leads" data-count={leads.length} aria-label={`${group.name}, leads`}>
              {leads.map((person, i) => (
                <li key={i}>
                  <PersonWindow person={person} label="Lead" reach={Math.ceil(Math.abs(i - (leads.length - 1) / 2) + 0.5)} {...at(first + heads.length + i)} />
                </li>
              ))}
            </ul>
          )}
        </div>
        {members.length > 0 && (
          <ul className="tm-members" aria-label={`${group.name}, team`}>
            {members.map((person, i) => (
              <Fragment key={i}>
                {wideStarts.has(i) && <li className="tm-break tm-only-wide" aria-hidden />}
                {phoneStarts.has(i) && <li className="tm-break tm-only-narrow" aria-hidden />}
                <li>
                  <PersonWindow
                    person={person}
                    label={mixed ? person.role.replace(/ coordinator$/, "") : undefined}
                    reach={reachIn(wide, i)}
                    {...at(first + heads.length + leads.length + i)}
                  />
                </li>
              </Fragment>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/** Follows the reader down the building: says which team this is, opens the full list. */
function TeamIndex({ groups, current }: { groups: TeamGroup[]; current: string | null }) {
  const list = useRef<HTMLElement>(null);
  const name = groups.find((g) => g.slug === current)?.name;
  return (
    <div className="tm-index" data-shown={name ? "" : undefined}>
      <button type="button" popoverTarget="tm-index-list">
        All teams{name && <span>{name}</span>}
      </button>
      <nav ref={list} id="tm-index-list" popover="auto" className="tm-index-list" aria-label="Teams">
        <ul>
          {groups.map((g) => (
            <li key={g.slug}>
              <a href={`#${g.slug}`} aria-current={g.slug === current ? "true" : undefined} onClick={() => list.current?.hidePopover()}>
                {g.name}
                <span>{g.heads.length + g.leads.length + g.members.length}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

export function TeamView({ groups }: { groups: TeamGroup[] }) {
  const tower = useHouseLights();
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const opener = useRef<HTMLElement | null>(null);

  const current = useCurrentStorey(tower);

  const { people, starts, headcount } = useMemo(() => {
    const people: Entry[] = [];
    const starts = groups.map((g, i) => {
      const at = people.length;
      const velvet = VELVETS[i % VELVETS.length];
      for (const person of [...g.heads, ...g.leads, ...g.members]) people.push({ person, velvet, group: g });
      return at;
    });
    // Some people are on two teams, and some share a name.
    const headcount = new Set(people.map(({ person }) => `${person.name}, ${person.study}`)).size;
    return { people, starts, headcount };
  }, [groups]);

  /** The clicked window grows into the close-up (and shrinks back) where the browser can. */
  const morph = useCallback((update: () => void) => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || still) {
      update();
      return;
    }
    document.documentElement.dataset.tmMorph = "";
    const t = document.startViewTransition(() => flushSync(update));
    void t.finished.finally(() => delete document.documentElement.dataset.tmMorph);
  }, []);

  const open = useCallback<OpenPerson>(
    (index, from) => {
      opener.current = from;
      const arch = from.querySelector<HTMLElement>(".tm-window");
      if (arch) arch.style.viewTransitionName = "tm-person";
      morph(() => {
        if (arch) arch.style.viewTransitionName = "";
        setOpenIndex(index);
      });
    },
    [morph],
  );

  const close = useCallback(() => {
    const back = opener.current;
    const arch = back?.querySelector<HTMLElement>(".tm-window");
    morph(() => {
      setOpenIndex(null);
      if (arch) arch.style.viewTransitionName = "tm-person";
    });
    // Named only while the shrink-back is captured.
    window.setTimeout(() => {
      if (arch) arch.style.viewTransitionName = "";
    }, 700);
  }, [morph]);

  // Back to the window they came from, once the dialog is really gone (it holds focus until then).
  useEffect(() => {
    if (openIndex === null) opener.current?.focus({ preventScroll: true });
  }, [openIndex]);

  const go = useCallback(
    (next: number) => {
      const cell = tower.current?.querySelector<HTMLElement>(`[data-person="${next}"]`) ?? null;
      opener.current = cell;
      cell?.scrollIntoView({ block: "center" });
      setOpenIndex(next);
    },
    [tower],
  );
  const step = (by: 1 | -1) => {
    if (openIndex !== null) go((openIndex + by + people.length) % people.length);
  };

  const shown = openIndex === null ? null : people[openIndex];

  return (
    <PageFade>
      <div className="tm relative min-h-dvh overflow-x-clip bg-black text-parchment">
        <StoneDefs />

        {/* Sky and eclipse stay put; the building rises in front of them. */}
        <div className="tm-sky" aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={ASSETS.cloudinary.bg} alt="" className="absolute inset-0 h-full w-full object-cover" style={depth(12, 1.05)} />
          <Meteors style={depth(12)} />
          <div className="tm-eclipse">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ASSETS.cloudinary.blacksun2} alt="" style={depth(6)} />
          </div>
        </div>

        <SiteHeader />

        <main className="relative z-10">
          <div className="tm-hero">
            <h1>
              The people{" "}
              <em>behind the eclipse.</em>
            </h1>
            <p>
              {headcount} students, one college, three days in January. Everyone here has a window. Open one.
            </p>
          </div>

          <div className="tm-tower" ref={tower}>
            {/* What all these people are putting on stage, standing on the roof. */}
            <div className="tm-roof" aria-hidden>
              {ROOF.map((slug) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={slug} src={ASSETS.cloudinary.categories[slug]} alt="" width={1000} height={1000} />
              ))}
            </div>
            {groups.map((g, i) => (
              <Storey key={g.slug} group={g} velvet={VELVETS[i % VELVETS.length]} first={starts[i]} openIndex={openIndex} onOpen={open} />
            ))}
            <TeamIndex groups={groups} current={current} />
            <div className="tm-plinth" aria-hidden />
          </div>

          <div className="tm-ground">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ASSETS.cloudinary.bottom} alt="" width={1672} height={941} loading="lazy" />
            <div className="tm-ground-text">
              <h2>
                All it needs now{" "}
                <em>is you.</em>
              </h2>
              <GoldButton href="/events">See the events</GoldButton>
            </div>
          </div>
        </main>

        <SiteFooter />

        {shown && openIndex !== null && (
          <PersonDialog
            person={shown.person}
            index={openIndex}
            group={shown.group}
            cast={people.flatMap((p, index) => (p.group === shown.group ? [{ person: p.person, index }] : []))}
            velvet={shown.velvet}
            onClose={close}
            onGo={go}
            onStep={step}
          />
        )}
      </div>
    </PageFade>
  );
}
