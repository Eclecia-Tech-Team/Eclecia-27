"use client";

import { categoryLabel } from "@/constants/event-categories";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import jsQR from "jsqr";
import type { EventOption } from "@/lib/admin/queries";
import { checkIn, deskCount, findAtDesk, undoScan, type CheckInResult, type DeskMatch } from "@/lib/admin/actions/checkin";
import { updateRegistration } from "@/lib/admin/actions/registrations";
import { Badge, Button, toast } from "./ui";
import { useAdminHref } from "./base";

/** The same pass scanned again within this window is ignored (camera sees it every frame). */
const SAME_PASS_MS = 5000;

/** A short tone per outcome, so a volunteer can keep their eyes on the queue. */
function beep(status: CheckInResult["status"]) {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const notes = status === "success" ? [880, 1320] : status === "warning" ? [660, 660] : [220, 180];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = status === "success" ? "sine" : "square";
      osc.frequency.value = f;
      const t = ctx.currentTime + i * 0.13;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.13);
    });
    setTimeout(() => void ctx.close(), 600);
  } catch {
    /* no audio on this device */
  }
}

type Scan = { at: number; status: CheckInResult["status"]; name: string; message: string; action: "entry" | "food" };
const DOT: Record<CheckInResult["status"], "ok" | "warn" | "bad"> = { success: "ok", warning: "warn", denied: "bad", error: "bad" };

const TONE: Record<CheckInResult["status"], { tone: "ok" | "warn" | "bad"; label: string }> = {
  success: { tone: "ok", label: "Let them in" },
  warning: { tone: "warn", label: "Already done" },
  denied: { tone: "bad", label: "Stop" },
  error: { tone: "bad", label: "Problem" },
};

export function CheckInDesk({ events, initialEventId, gate }: { events: EventOption[]; initialEventId: string; gate?: ReactNode }) {
  const ah = useAdminHref();
  const router = useRouter();
  const [eventId, setEventId] = useState(initialEventId);
  const [picked, setAction] = useState<"entry" | "food">("entry");
  const [camera, setCamera] = useState<"off" | "starting" | "on" | "blocked">("off");
  const [result, setResult] = useState<(CheckInResult & { action: "entry" | "food" }) | null>(null);
  const [counts, setCounts] = useState<{ for: string; checkedIn: number; verified: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [torch, setTorch] = useState<"none" | "off" | "on">("none");
  const [sound, setSound] = useState(true);
  const [history, setHistory] = useState<Scan[]>([]);
  const soundRef = useRef(true);
  useEffect(() => {
    const saved = localStorage.getItem("ecl-desk-sound") !== "off";
    soundRef.current = saved;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read a saved preference once, after hydration
    setSound(saved);
  }, []);
  const flipSound = () => {
    const next = !sound;
    setSound(next);
    soundRef.current = next;
    localStorage.setItem("ecl-desk-sound", next ? "on" : "off");
    if (next) beep("success");
  };

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastRef = useRef<{ qr: string; at: number }>({ qr: "", at: 0 });
  const pausedRef = useRef(false);

  const event = events.find((e) => e.id === eventId);
  const action = event?.isFoodProvided ? picked : "entry";
  const settings = useRef({ eventId, action });
  useEffect(() => {
    settings.current = { eventId, action };
  }, [eventId, action]);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setTorch("none");
    setCamera("off");
  }, []);
  useEffect(() => stop, [stop]);

  const refreshCount = useCallback(async (id: string) => {
    const r = await deskCount(id);
    if (r.ok) setCounts({ for: id, checkedIn: r.checkedIn, verified: r.verified });
  }, []);
  useEffect(() => {
    if (!eventId) return;
    let live = true;
    deskCount(eventId).then((r) => live && r.ok && setCounts({ for: eventId, checkedIn: r.checkedIn, verified: r.verified }));
    return () => {
      live = false;
    };
  }, [eventId]);
  const count = counts?.for === eventId ? counts : null;

  const undo = async () => {
    if (!result?.regId) return;
    const r = await undoScan({ regId: result.regId, action: result.action });
    if (!r.ok) return toast(r.error, "bad");
    toast(result.action === "food" ? "Packet taken back" : "Check-in undone");
    setResult(null);
    lastRef.current = { qr: "", at: 0 };
    refreshCount(eventId);
  };

  const submit = useCallback(async (qr: string) => {
    const { eventId: id, action: act } = settings.current;
    if (!id) return;
    pausedRef.current = true;
    setBusy(true);
    try {
      const r = await checkIn({ eventId: id, qr, action: act });
      setResult({ ...r, action: act });
      setHistory((h) => [{ at: Date.now(), status: r.status, name: r.name ?? "Unknown pass", message: r.message, action: act }, ...h].slice(0, 40));
      if (r.status === "success") refreshCount(id);
      navigator.vibrate?.(r.status === "success" ? 60 : [80, 60, 80]);
      if (soundRef.current) beep(r.status);
    } catch {
      setResult({ status: "error", message: "Network problem. Scan again.", action: act });
      if (soundRef.current) beep("error");
    } finally {
      setBusy(false);
      // Give the volunteer a moment to read the result before scanning resumes.
      setTimeout(() => (pausedRef.current = false), 1800);
    }
  }, [refreshCount]);

  const start = async (side: "environment" | "user" = facing) => {
    setResult(null);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    setCamera("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: side }, width: { ideal: 1280 } }, audio: false });
      streamRef.current = stream;
      setFacing(side);
      // The torch only exists on some rear cameras; the browser says whether this one has it.
      const caps = stream.getVideoTracks()[0]?.getCapabilities?.() as (MediaTrackCapabilities & { torch?: boolean }) | undefined;
      setTorch(caps?.torch ? "off" : "none");
      const video = videoRef.current!;
      video.srcObject = stream;
      await video.play();
      setCamera("on");
    } catch {
      setCamera("blocked");
    }
  };

  // Decode loop: a few frames a second is plenty and keeps phones cool.
  useEffect(() => {
    if (camera !== "on") return;
    let timer = 0;
    const tick = () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState >= 2 && !pausedRef.current) {
        const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (ctx && canvas.width) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
          if (code?.data) {
            const now = Date.now();
            if (code.data !== lastRef.current.qr || now - lastRef.current.at > SAME_PASS_MS) {
              lastRef.current = { qr: code.data, at: now };
              void submit(code.data);
            }
          }
        }
      }
      timer = window.setTimeout(tick, 180);
    };
    tick();
    return () => clearTimeout(timer);
  }, [camera, submit]);

  const flipTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || torch === "none") return;
    const on = torch !== "on";
    try {
      await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
      setTorch(on ? "on" : "off");
    } catch {
      toast("This camera's light can't be switched from the browser", "bad");
    }
  };

  const tone = result ? TONE[result.status] : null;
  const admitted = history.filter((h) => h.status === "success" && h.action === "entry").length;

  const share = count && count.verified ? Math.round((count.checkedIn / count.verified) * 100) : 0;

  return (
    <div className="adm-desk">
      <div className="adm-desk-top">
      <section className="adm-desk-step adm-desk-event">
        <p className="adm-desk-label">
          <b>01</b> Event
        </p>
        <EventPicker
          events={events}
          value={eventId}
          onChange={(id) => {
            setEventId(id);
            setResult(null);
            // In the URL so a volunteer's bookmark opens straight on their event.
            router.replace(id ? `${ah()}/checkin?event=${id}` : ah("/checkin"), { scroll: false });
          }}
        />
      </section>

      <section className="adm-desk-step">
        <p className="adm-desk-label">
          <b>02</b> Scanning for
        </p>
        <div className="adm-desk-mode" role="radiogroup" aria-label="Scan for" data-pick={action}>
          {(["entry", "food"] as const).map((a) => (
            <button
              key={a}
              type="button"
              role="radio"
              aria-checked={action === a}
              disabled={a === "food" && !event?.isFoodProvided}
              onClick={() => {
                setAction(a);
                setResult(null);
              }}
            >
              <span>{a === "entry" ? "Entry" : "Food"}</span>
              <small>{a === "entry" ? "let them through the gate" : event && !event.isFoodProvided ? "not served at this event" : "hand out a food packet"}</small>
            </button>
          ))}
          <i aria-hidden />
        </div>
      </section>

      <section className="adm-desk-step">
        <p className="adm-desk-label">
          <b>03</b> At this event
        </p>
        <div className="adm-desk-count" aria-live="polite">
          <div>
            <strong className="adm-num">{count ? count.checkedIn : "–"}</strong>
            <span>{count ? <>of <span className="adm-num">{count.verified}</span> confirmed are in</> : eventId ? "counting…" : "pick an event"}</span>
          </div>
          <em className="adm-num">{count ? `${share}%` : ""}</em>
          <u aria-hidden>
            <s style={{ width: `${share}%` }} />
          </u>
        </div>
      </section>
      </div>

      <div className="adm-desk-body">
      <div className="adm-desk-main">
      <div className="adm-scanner" data-state={camera}>
        <video ref={videoRef} playsInline muted className={camera === "on" ? "" : "hidden"} />
        <canvas ref={canvasRef} className="hidden" />
        <span className="adm-scanner-frame" aria-hidden>
          <i />
          <i />
          <i />
          <i />
          {camera === "on" && <b />}
        </span>
        {camera !== "on" && (
          <div className="adm-scanner-idle">
            <svg aria-hidden viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth={1.4}>
              <rect x="6" y="6" width="13" height="13" rx="1.5" />
              <rect x="29" y="6" width="13" height="13" rx="1.5" />
              <rect x="6" y="29" width="13" height="13" rx="1.5" />
              <path d="M29 29h5v5h-5zM37 37h5v5h-5zM37 29h5M29 37v5" />
            </svg>
            {camera === "blocked" ? (
              <p className="text-[#f6b7ab]">Camera blocked. Allow camera access for this site in the browser settings, then try again.</p>
            ) : (
              <>
                <h3>{eventId ? "Ready when you are" : "Pick an event first"}</h3>
                <p>{eventId ? "Hold the participant's pass QR inside the frame." : "Then start the camera and scan passes."}</p>
              </>
            )}
            <Button variant="primary" disabled={!eventId || camera === "starting"} onClick={() => start()}>
              {camera === "starting" ? "Starting camera…" : "Start scanning"}
            </Button>
          </div>
        )}
        {camera === "on" && (
          <div className="adm-scanner-tools">
            <button type="button" onClick={() => start(facing === "environment" ? "user" : "environment")}>
              Flip camera
            </button>
            {torch !== "none" && (
              <button type="button" aria-pressed={torch === "on"} onClick={flipTorch}>
                {torch === "on" ? "Light on" : "Light"}
              </button>
            )}
            <button type="button" onClick={stop}>
              Stop
            </button>
          </div>
        )}
        {busy && <div className="adm-scanner-busy">Checking…</div>}
      </div>

      {result && tone && (
        <div key={`${result.regId ?? ""}${history[0]?.at ?? ""}`} className="adm-verdict" data-tone={tone.tone} role="status" aria-live="assertive">
          <span className="adm-verdict-icon" aria-hidden>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
              {tone.tone === "ok" ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : tone.tone === "warn" ? <path d="M12 7v6M12 17h.01" /> : <path d="M7 7l10 10M17 7L7 17" />}
            </svg>
          </span>
          <div className="adm-verdict-body">
            <p className="adm-verdict-label">{tone.label}</p>
            {result.name && <h3>{result.name}</h3>}
            {(result.team || result.email) && (
              <p className="adm-verdict-who">
                {result.team && <span className="adm-verdict-team">{result.team}</span>}
                {result.email && <span>{result.email}</span>}
              </p>
            )}
            <p className="adm-verdict-msg">{result.message}</p>
            {result.note && <p className="adm-verdict-note">{result.note}</p>}
            {result.status === "success" && result.regId && (
              <button type="button" className="adm-verdict-undo" onClick={undo}>
                Undo: wrong person or button
              </button>
            )}
          </div>
        </div>
      )}

      <div className="adm-desk-foot">
        <button type="button" aria-pressed={sound} onClick={flipSound}>
          <i aria-hidden data-on={sound || undefined} />
          Sound {sound ? "on" : "off"}
        </button>
        <span>Same pass within 5 seconds is ignored</span>
      </div>
      </div>

      <div className="adm-desk-side">
      {eventId && action === "entry" && <ManualLookup eventId={eventId} onCheckedIn={() => refreshCount(eventId)} />}

      {history.length > 0 && (
        <details className="adm-desk-fold">
          <summary>
            <span>This session</span>
            <span className="adm-num text-parchment/50">
              {history.length} scans · {admitted} let in
            </span>
          </summary>
          <ul className="adm-desk-log">
            {history.map((h) => (
              <li key={h.at} data-tone={DOT[h.status]}>
                <i aria-hidden />
                <div className="min-w-0">
                  <div className="truncate text-[14px] text-parchment">{h.name}</div>
                  <div className="truncate text-[12px] text-parchment/50">{h.message}</div>
                </div>
                <div className="flex flex-none flex-col items-end gap-0.5">
                  <span className="adm-desk-tag">{h.action === "food" ? "Food" : "Entry"}</span>
                  <span className="adm-num text-[11.5px] text-parchment/40">{new Date(h.at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</span>
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}

      {gate}
      </div>
      </div>
    </div>
  );
}

/** No phone, flat battery: look the person up and check them in by hand. */
function ManualLookup({ eventId, onCheckedIn }: { eventId: string; onCheckedIn: () => void }) {
  const [q, setQ] = useState("");
  const [matches, setMatches] = useState<DeskMatch[]>([]);
  const [busyId, setBusyId] = useState("");

  const searching = q.trim().length >= 2;
  const shown = searching ? matches : [];
  useEffect(() => {
    if (!searching) return;
    let live = true;
    const t = setTimeout(async () => {
      const r = await findAtDesk({ eventId, q });
      if (live && r.ok) setMatches(r.matches);
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, eventId, searching]);

  const admit = async (m: DeskMatch) => {
    setBusyId(m.id);
    const r = await updateRegistration(m.id, { checkedIn: true });
    setBusyId("");
    if (!r.ok) return toast(r.error, "bad");
    toast(`${m.name} is in`);
    onCheckedIn();
    setMatches((list) => list.map((x) => (x.id === m.id ? { ...x, checkedIn: true } : x)));
  };

  return (
    <details className="adm-desk-fold">
      <summary>
        <span>No pass? Find them by name, email or phone</span>
      </summary>
      <input className="adm-input mt-3" type="search" placeholder="Start typing…" value={q} onChange={(e) => setQ(e.target.value)} />
      <ul className="mt-2 flex flex-col">
        {shown.map((m) => (
          <li key={m.id} className="flex items-center justify-between gap-3 border-b border-[var(--a-line)] py-2.5">
            <div className="min-w-0">
              <div className="truncate text-[14px]">{m.name}</div>
              <div className="truncate text-[12px] text-parchment/50">
                {m.email}
                {m.team && ` · ${m.team}`}
              </div>
            </div>
            {m.checkedIn ? (
              <Badge tone="ok">In</Badge>
            ) : !m.verified ? (
              <Badge tone="bad">Not confirmed</Badge>
            ) : (
              <Button size="sm" variant="primary" disabled={busyId === m.id} onClick={() => admit(m)}>
                Check in
              </Button>
            )}
          </li>
        ))}
        {searching && !shown.length && <li className="py-3 text-[13px] text-parchment/45">No one registered for this event matches.</li>}
      </ul>
    </details>
  );
}

/**
 * Which event this desk is checking in: a dropdown. Closed, it shows the event
 * (or asks for one); open, a search and the line-up drop below it.
 */
function EventPicker({ events, value, onChange }: { events: EventOption[]; value: string; onChange: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const picked = events.find((e) => e.id === value);
  const needle = q.trim().toLowerCase();
  const shown = needle ? events.filter((e) => `${e.name} ${e.kind} ${categoryLabel(e.category)}`.toLowerCase().includes(needle)) : events;

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={box} className="adm-ci-dd" data-open={open ? "" : undefined}>
      <button type="button" className="adm-ci-trigger" aria-haspopup="listbox" aria-expanded={open} onClick={() => { setQ(""); setOpen((o) => !o); }}>
        <span className="min-w-0">
          <span className="adm-label">{picked ? "Checking in" : "Event"}</span>
          {picked ? (
            <>
              <span className="adm-ci-name">{picked.name}</span>
              <span className="adm-ci-meta">{[picked.kind, categoryLabel(picked.category), picked.isTeamEvent ? "Team event" : "Solo", picked.isFoodProvided ? "Food served" : ""].filter(Boolean).join(" · ")}</span>
            </>
          ) : (
            <span className="adm-ci-placeholder">Pick the event you&apos;re checking in</span>
          )}
        </span>
        <svg aria-hidden viewBox="0 0 16 16" className="adm-ci-chev" fill="none" stroke="currentColor" strokeWidth={1.4}>
          <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div className="adm-ci-pop">
          <input className="adm-input text-[15px]" placeholder={`Search ${events.length} events…`} value={q} autoFocus onChange={(e) => setQ(e.target.value)} aria-label="Search events" />
          <ul className="adm-ci-list" role="listbox" aria-label="Events">
            {shown.map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={e.id === value}
                  onClick={() => {
                    onChange(e.id);
                    setOpen(false);
                  }}
                >
                  <span className="min-w-0">
                    <span className="adm-ci-row-name">{e.name}</span>
                    <span className="adm-ci-row-meta">{[e.kind, categoryLabel(e.category)].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="adm-ci-tags">
                    {e.isTeamEvent && <span>Team</span>}
                    {e.isFoodProvided && <span>Food</span>}
                  </span>
                </button>
              </li>
            ))}
            {!shown.length && <li className="adm-ci-none">No event matches “{q}”.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
