"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import type { TeamGroup, TeamPerson } from "@/constants/team";
import { GrandFrame, Pelmet, WindowFrame } from "./architecture";
import { Figure } from "./Figure";

export interface PersonDialogProps {
  person: TeamPerson;
  /** Their place among everyone on the page. */
  index: number;
  group: TeamGroup;
  /** Everyone on their team, in page order. */
  cast: { person: TeamPerson; index: number }[];
  /** Curtain colour of the storey they came from. */
  velvet: string;
  onClose: () => void;
  onGo: (index: number) => void;
  onStep: (by: 1 | -1) => void;
}

/** One person on stage: their window, what they have to say, and the rest of their team along the footlights. */
export function PersonDialog({ person, index, group, cast, velvet, onClose, onGo, onStep }: PersonDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const row = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || el.open) return;
    el.showModal();
  }, []);

  // Keeps whoever is on stage in the middle of the row.
  useEffect(() => {
    const list = row.current;
    const now = list?.querySelector<HTMLElement>("[aria-current]");
    if (!list || !now) return;
    list.scrollLeft = now.offsetLeft - (list.clientWidth - now.offsetWidth) / 2;
  }, [index]);

  const links = [
    person.instagram && { label: "Instagram", href: person.instagram },
    person.linkedin && { label: "LinkedIn", href: person.linkedin },
    person.email && { label: "Email", href: `mailto:${person.email}` },
  ].filter((l): l is { label: string; href: string } => Boolean(l));

  return (
    <dialog
      ref={ref}
      className="tm-dialog"
      data-velvet={velvet}
      aria-labelledby="tm-person-name"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // Bare curtain, not the person or the controls.
        if ((e.target as HTMLElement).matches(".tm-dialog, .tm-stage")) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") onStep(1);
        if (e.key === "ArrowLeft") onStep(-1);
      }}
    >
      <div className="tm-stage">
        <div className="tm-drop" aria-hidden />
        <Pelmet />
        <button type="button" className="tm-close" onClick={onClose}>
          Close
        </button>

        <div className="tm-person">
          <div className="tm-window tm-person-window">
            <span className="tm-opening">
              <Figure key={index} person={person} large />
            </span>
            <GrandFrame />
          </div>

          <div className="tm-person-text">
            <h2 id="tm-person-name" className="tm-person-name" style={{ "--longest": Math.max(6, ...person.name.split(/[\s-]+/).map((w) => w.length)) } as CSSProperties}>
              {person.name}
            </h2>
            <p className="tm-person-role">
              {person.role}
              {person.study && <span>{person.study}</span>}
            </p>
            {person.line && <p className="tm-person-line" data-long={person.line.length > 60 || undefined}>{person.line}</p>}
            {links.length > 0 && (
              <ul className="tm-person-links">
                {links.map((l) => (
                  <li key={l.label}>
                    <a href={l.href} target={l.href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer">
                      {l.label}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="tm-boards">
          <p className="tm-cast-title">
            <strong>{group.name}</strong> {group.about}
          </p>
          <div className="tm-cast">
            <button type="button" className="tm-step" onClick={() => onStep(-1)}>
              Previous
            </button>
            <ul ref={row} className="tm-cast-row" aria-label={`Everyone in ${group.name}`}>
              {cast.map((c) => (
                <li key={c.index}>
                  <button type="button" aria-current={c.index === index ? "true" : undefined} aria-label={c.person.name} title={c.person.name} onClick={() => onGo(c.index)}>
                    <span className="tm-window">
                      <span className="tm-opening">
                        <Figure person={c.person} />
                      </span>
                      <WindowFrame />
                    </span>
                    <span className="tm-cast-name" aria-hidden>
                      {c.person.name.split(" ")[0]}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className="tm-step" onClick={() => onStep(1)}>
              Next
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
