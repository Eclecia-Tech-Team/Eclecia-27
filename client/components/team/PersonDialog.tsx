"use client";

import { useEffect, useRef } from "react";
import type { TeamPerson } from "@/constants/team";
import { GrandFrame } from "./architecture";
import { Figure } from "./Figure";

export interface PersonDialogProps {
  person: TeamPerson;
  /** Curtain colour of the storey they came from. */
  velvet: string;
  onClose: () => void;
  onStep: (by: 1 | -1) => void;
}

/** One person, up close: their window at full size with what they have to say. */
export function PersonDialog({ person, velvet, onClose, onStep }: PersonDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || el.open) return;
    el.showModal();
  }, []);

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
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") onStep(1);
        if (e.key === "ArrowLeft") onStep(-1);
      }}
    >
      <div className="tm-person">
        <div className="tm-window tm-person-window">
          <span className="tm-opening">
            <Figure person={person} large />
          </span>
          <GrandFrame />
        </div>

        <div className="tm-person-text">
          <h2 id="tm-person-name" className="tm-person-name">
            {person.name}
          </h2>
          <p className="tm-person-role">
            {person.role}
            {person.study && <span>{person.study}</span>}
          </p>
          {person.line && <p className="tm-person-line">{person.line}</p>}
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
          <div className="tm-person-nav">
            <button type="button" onClick={() => onStep(-1)}>
              Previous
            </button>
            <button type="button" onClick={() => onStep(1)}>
              Next
            </button>
            <button type="button" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
