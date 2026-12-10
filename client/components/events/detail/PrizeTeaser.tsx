"use client";

import { useState } from "react";

/**
 * The prize pool while amounts are under wraps: "Under wraps" with a closed eye. Hover (or tap on
 * phones) opens the eye and turns the line over to a promise, so the empty slot still pulls people in.
 */
export function PrizeTeaser() {
  const [open, setOpen] = useState(false);
  return (
    <dd className="ev-prize-tease" data-open={open ? "" : undefined}>
      <button
        type="button"
        aria-expanded={open}
        aria-label={open ? "Hide the prize note" : "Peek at the prize pool"}
        className="ev-prize-peek"
        onClick={() => setOpen((o) => !o)}
        onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)}
      >
        <span className="ev-prize-faces">
          <span className="ev-prize-face" data-face="shut">Under wraps</span>
          <span className="ev-prize-face" data-face="open" aria-live="polite">
            {open ? "Don’t worry, we’ve got you" : ""}
          </span>
        </span>
        <span aria-hidden className="ev-prize-eye">
          <svg viewBox="0 0 24 24" data-eye="shut">
            <path d="M3 10c2.5 3.2 5.6 4.8 9 4.8s6.5-1.6 9-4.8" />
            <path d="M6.2 13.4 4.8 15.6M10 14.7l-.5 2.5M14 14.7l.5 2.5M17.8 13.4l1.4 2.2" />
          </svg>
          <svg viewBox="0 0 24 24" data-eye="open">
            <path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12Z" />
            <circle cx="12" cy="12" r="3.2" />
          </svg>
        </span>
      </button>
      <span className="ev-prize-hint">{open ? "Exciting prizes, revealing soon" : "Take a peek"}</span>
    </dd>
  );
}
