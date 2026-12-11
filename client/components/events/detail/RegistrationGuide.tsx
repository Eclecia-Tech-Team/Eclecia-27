"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { GoldActionButton } from "@/components/common/GoldButton";

/** Shown once per browser session, the first time an event page opens. */
const SEEN_KEY = "eclecia_reg_guide_seen";
/** Any part of the page can bring the guide back (the registration card's "How it works" link). */
const OPEN_EVENT = "eclecia:open-reg-guide";

export function openRegistrationGuide() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

type Step = { title: string; points: ReactNode[]; flow?: string[] };

/** What a visitor needs to know before registering, in the order they'll do it. */
const STEPS: Step[] = [
  {
    title: "Sign in and complete your profile",
    points: [
      "You need an Eclecia account to register. Sign in, or create one with your email.",
      "Fill in your full name, phone number and college on your profile. Coordinators use these, and you can't register until they're done.",
      "One account per person. Your profile dashboard is where you'll find everything after this: your events, your teams, your payment status and your entry pass.",
    ],
  },
  {
    title: "Register for an event",
    points: [
      <>
        <strong>Solo events:</strong> press Register on the event page, then Confirm.
      </>,
      <>
        <strong>Team events:</strong> one person creates the team and gets a team code (like <code>ECL-XXXXXX</code>). Everyone else joins with that code. The person who
        creates the team is its leader.
      </>,
      "Each event sets its own team size. A team can compete, and pay, only once it has the minimum number of members.",
      "You can register for an event only once, either solo or in one team.",
      "Got a referral code from a campus ambassador? Add it before you register. It's optional.",
    ],
  },
  {
    title: "Your registration ID",
    points: [
      <>
        Every registration gets its own registration ID (like <code>REG-XXXXXX</code>). You&apos;ll find it on the event page, on your profile dashboard and in the confirmation email.
      </>,
      "For team events, only the team leader's registration ID is used to pay. Members don't pay.",
    ],
  },
  {
    title: "Pay the entry fee (paid events only)",
    flow: ["Press Pay now", "Enter your registration ID", "Check your details and pay"],
    points: [
      "Solo registrants pay for themselves. For a team, the leader pays once for the whole team.",
      "A team's Pay now button appears only once the team has the minimum number of members. Until then, the event page tells you how many more members you need.",
      "Pay now is on the event page and in your profile's Events tab, and the confirmation email links you to the event page. It opens the payment page: enter your registration ID there and your name, email, phone, college, the event and the fee fill in on their own (for a team, the team name and members too). Check them, then pay.",
      "A team member's registration ID won't work on the payment page, and free events need no payment.",
      "Payment confirmation is processed within 24 to 48 hours of paying. Until then your registration shows as \u201cYet to be verified\u201d. Once it's confirmed, it shows \u201cPayment verified\u201d on the event page and on your profile dashboard.",
      "Please don't pay twice for the same registration. If it ever shows \u201cPayment failed\u201d, use Pay now again.",
    ],
  },
  {
    title: "Changing your registration",
    points: [
      "You can withdraw a solo registration as long as its fee hasn't been verified.",
      "Team members can leave a team as long as the team's payment hasn't been verified. Leaders can rename the team and remove members from the profile dashboard.",
      "Once a team's payment is verified, the team is locked: members can no longer leave or be removed.",
    ],
  },
  {
    title: "On the day",
    points: [
      "Your entry pass, with its QR code, is on your profile dashboard once your profile is complete. Show the QR code at the gate.",
      "The pass is your entry to the events you've registered for. It does not admit you to the artist performance nights.",
      "Keep an eye on the notices on each event's page. Changes to timings or venues are posted there first.",
    ],
  },
];

/**
 * How registration and payment work, for the event pages. Opens on its own the first time an
 * event page is visited in a session (after the first screen has settled); the first time, it
 * asks the visitor to read to the end and tick the box before closing, as the registration
 * rules on other fest sites do. Reopened from the registration card, it closes freely.
 */
export function RegistrationGuide() {
  const [open, setOpen] = useState(false);
  const [mustConfirm, setMustConfirm] = useState(false);
  const [atEnd, setAtEnd] = useState(false);
  const [ticked, setTicked] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  // Closing plays the card's exit (fade, sink, soft blur) before unmounting.
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef(0);

  // First visit this session: open once the site's loader or the page-change curtain has gone and
  // the page's own entrance has played.
  useEffect(() => {
    let seen = false;
    try {
      seen = sessionStorage.getItem(SEEN_KEY) === "1";
    } catch {}
    if (seen) return;
    const covered = () => Boolean(document.querySelector('.site-loader:not(.is-exit), .route-curtain:not([data-state="opening"])'));
    let timer = 0;
    const wait = () => {
      timer = window.setTimeout(
        covered()
          ? wait
          : () => {
              setMustConfirm(true);
              setOpen(true);
            },
        covered() ? 300 : 1800,
      );
    };
    wait();
    return () => window.clearTimeout(timer);
  }, []);

  // Reopened on request: free to close.
  useEffect(() => {
    const reopen = () => {
      window.clearTimeout(closeTimer.current);
      setClosing(false);
      setMustConfirm(false);
      setOpen(true);
    };
    window.addEventListener(OPEN_EVENT, reopen);
    return () => window.removeEventListener(OPEN_EVENT, reopen);
  }, []);

  const close = useCallback(() => {
    try {
      sessionStorage.setItem(SEEN_KEY, "1");
    } catch {}
    const finish = () => {
      setOpen(false);
      setClosing(false);
      setAtEnd(false);
      setTicked(false);
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return finish();
    setClosing(true);
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(finish, 380);
  }, []);

  // While open: no page scroll behind it; Escape closes when closing is allowed.
  useEffect(() => {
    if (!open) return;
    // Lock <html> too: globals clip html's overflow-x, so body's overflow no longer
    // reaches the viewport and locking body alone leaves the page scrolling.
    const root = document.documentElement;
    const before = document.body.style.overflow;
    const beforeRoot = root.style.overflow;
    document.body.style.overflow = "hidden";
    root.style.overflow = "hidden";
    const el = scroller.current;
    if (el && el.scrollHeight <= el.clientHeight + 20) setAtEnd(true);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !mustConfirm) close();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = before;
      root.style.overflow = beforeRoot;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, mustConfirm, close]);

  // Eased wheel scrolling inside the guide. Touch keeps the device's own
  // momentum; reduced motion keeps the browser default.
  useEffect(() => {
    const el = scroller.current;
    if (!open || !el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let target = el.scrollTop;
    let frame = 0;
    const max = () => el.scrollHeight - el.clientHeight;
    const step = () => {
      const diff = target - el.scrollTop;
      if (Math.abs(diff) < 0.5) {
        el.scrollTop = target;
        frame = 0;
        return;
      }
      el.scrollTop += diff * 0.14;
      frame = requestAnimationFrame(step);
    };
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return; // pinch zoom
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1;
      if (!frame) target = el.scrollTop; // resync after scrollbar drags or keys
      target = Math.max(0, Math.min(max(), target + e.deltaY * unit));
      if (!frame) frame = requestAnimationFrame(step);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      cancelAnimationFrame(frame);
    };
  }, [open]);

  if (!open) return null;

  const onScroll = () => {
    const el = scroller.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight <= 24) setAtEnd(true);
  };
  const canClose = !mustConfirm || (atEnd && ticked);

  return (
    <div className="ev-guide" data-state={closing ? "closing" : "open"} role="dialog" aria-modal="true" aria-labelledby="ev-guide-title">
      <div className="ev-guide-backdrop" onClick={canClose ? close : undefined} />
      <div className="ev-guide-card">
        <header className="ev-guide-head">
          <p className="ev-guide-kicker">Before you register</p>
          <h2 id="ev-guide-title" className="ev-guide-title">
            How registration and payment work
          </h2>
          {!mustConfirm && (
            <button type="button" className="ev-guide-x" onClick={close} aria-label="Close">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          )}
        </header>

        <div ref={scroller} onScroll={onScroll} className="ev-guide-body">
          <ol className="ev-guide-steps">
            {STEPS.map((s, i) => (
              <li key={s.title} className="ev-guide-step">
                <span className="ev-guide-num" aria-hidden>
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <h3 className="ev-guide-step-title">{s.title}</h3>
                  {s.flow && (
                    <ol className="ev-guide-flow" aria-label="Paying, in three steps">
                      {s.flow.map((f, n) => (
                        <li key={f}>
                          <span aria-hidden>{n + 1}</span>
                          {f}
                        </li>
                      ))}
                    </ol>
                  )}
                  <ul className="ev-guide-points">
                    {s.points.map((p, n) => (
                      <li key={n}>{p}</li>
                    ))}
                  </ul>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <footer className="ev-guide-foot">
          {mustConfirm && !atEnd && (
            <p className="ev-guide-hint" aria-live="polite">
              Scroll to the end to continue
            </p>
          )}
          {mustConfirm && atEnd && (
            <label className="ev-guide-check">
              <input type="checkbox" checked={ticked} onChange={(e) => setTicked(e.target.checked)} />
              <span>I&apos;ve read how registration and payment work.</span>
            </label>
          )}
          <GoldActionButton onClick={canClose ? close : undefined} disabled={!canClose} className="disabled:pointer-events-none disabled:opacity-40">
            {mustConfirm ? "I understand" : "Close"}
          </GoldActionButton>
        </footer>
      </div>
    </div>
  );
}

/**
 * A way back to the guide after its first showing: `card` sits under the
 * registration card, `hero` joins the laptop hero's jump links.
 */
export function RegistrationGuideLink({ variant = "card" }: { variant?: "card" | "hero" }) {
  if (variant === "hero") {
    return (
      <button type="button" onClick={openRegistrationGuide}>
        How to Register
      </button>
    );
  }
  return (
    <button type="button" className="ev-guide-link" onClick={openRegistrationGuide}>
      How registration and payment work
    </button>
  );
}
