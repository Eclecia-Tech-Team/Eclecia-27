"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { EventOption } from "@/lib/admin/queries";
import { countAudience, deleteTemplate, saveTemplate, sendMail, sendTestMail, type Audience, type EventScope, type Recipient, type TemplateRow } from "@/lib/admin/actions/mail";
import { draftMail } from "@/lib/admin/actions/mail-ai";
import { MAIL_PLACEHOLDERS, fillVars, textToEmailHtml, unfilled, type MailVars } from "@/lib/admin/mail-body";
import { Badge, Button, ConfirmButton, Field, Modal, Panel, fmtDate, num, useAction } from "./ui";

type Kind = Audience["kind"];
type LogRow = { id: string; by: string; subject: string; audience: string; total: number; sent: number; error: string; at: string };

const KINDS: { k: Kind; label: string }[] = [
  { k: "event", label: "An event" },
  { k: "ambassadors", label: "Ambassadors" },
  { k: "everyone", label: "Every account" },
  { k: "incomplete", label: "Incomplete profiles" },
  { k: "unregistered", label: "Not registered yet" },
  { k: "admins", label: "Organisers" },
  { k: "emails", label: "Typed addresses" },
];
const SCOPES: { v: EventScope; label: string }[] = [
  { v: "all", label: "Everyone registered" },
  { v: "confirmed", label: "Confirmed only" },
  { v: "unconfirmed", label: "Not confirmed yet (unpaid)" },
  { v: "checkedin", label: "Checked in" },
  { v: "absent", label: "Confirmed but not checked in" },
  { v: "leaders", label: "Team leaders only" },
];
const SAMPLE: MailVars = { name: "Aarav Sen", event: "Rangamancha", team: "Night Owls", teamCode: "ECL-7KQ2", college: "Heritage Institute of Technology", regId: "REG-AB12CD34", code: "ECL27-CAP-7KQ2", referrals: "12" };
const FORMAT: { label: string; hint: string; wrap?: [string, string]; line?: string }[] = [
  { label: "B", hint: "Bold", wrap: ["**", "**"] },
  { label: "I", hint: "Italic", wrap: ["*", "*"] },
  { label: "H", hint: "Heading", line: "# " },
  { label: "•", hint: "Bullet", line: "- " },
  { label: "Link", hint: "Link", wrap: ["[", "](https://)"] },
  { label: "Button", hint: "Button on its own line", wrap: ["\n\n[[", " | https://]]\n\n"] },
];

export function MailComposer({ events, canSend, templates: initialTemplates, log, picked, ai }: { events: EventOption[]; canSend: boolean; templates: TemplateRow[]; log: LogRow[]; picked: string[]; ai: boolean }) {
  const [kind, setKind] = useState<Kind>(picked.length ? "picked" : "event");
  const [eventId, setEventId] = useState("");
  const [scope, setScope] = useState<EventScope>("confirmed");
  const [ambStatus, setAmbStatus] = useState<"" | "active" | "pending" | "suspended">("active");
  const [emails, setEmails] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [reach, setReach] = useState<{ key: string; count?: number; samples?: Recipient[]; error?: string } | null>(null);
  const [as, setAs] = useState(0);
  const [templates, setTemplates] = useState(initialTemplates);
  const [saving, setSaving] = useState<string | null>(null);
  const [brief, setBrief] = useState<string | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const { run, pending } = useAction();

  const audience = useMemo<Audience>(() => {
    if (kind === "event") return { kind, eventId, scope };
    if (kind === "ambassadors") return { kind, status: ambStatus };
    if (kind === "emails") return { kind, emails };
    if (kind === "picked") return { kind, refs: picked };
    return { kind };
  }, [kind, eventId, scope, ambStatus, emails, picked]);

  // The count shown always belongs to the audience currently picked.
  const audienceKey = JSON.stringify(audience);
  const complete = !(kind === "event" && !eventId) && !(kind === "emails" && !emails.trim());
  const current = complete && reach?.key === audienceKey ? reach : null;
  const count = current?.count ?? null;
  const samples = current?.samples ?? [];
  useEffect(() => {
    if (!complete) return;
    let live = true;
    const t = setTimeout(async () => {
      const r = await countAudience(audience);
      if (live) setReach(r.ok ? { key: audienceKey, count: r.count, samples: r.samples } : { key: audienceKey, error: r.error });
    }, 400);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [audience, audienceKey, complete]);

  const viewer: MailVars = samples[Math.min(as, samples.length - 1)] ?? SAMPLE;
  const has = { event: kind === "event" || (kind === "picked" && picked.some((r) => /^(reg|team):/.test(r))), ambassador: kind === "ambassadors" || (kind === "picked" && picked.some((r) => r.startsWith("amb:"))) };
  const offered = MAIL_PLACEHOLDERS.filter((p) => p.needs === "any" || (p.needs === "event" && has.event) || (p.needs === "ambassador" && has.ambassador));
  const blanks = unfilled(`${subject}\n${body}`, has);
  const ready = canSend && subject.trim() && body.trim() && count;

  /** Put text at the caret (or around the selection) and keep the caret sensible. */
  const edit = (before: string, after = "", linePrefix = false) => {
    const el = bodyRef.current;
    const start = el?.selectionStart ?? body.length;
    const end = el?.selectionEnd ?? body.length;
    let next: string;
    let caret: number;
    if (linePrefix) {
      const lineStart = body.lastIndexOf("\n", start - 1) + 1;
      next = body.slice(0, lineStart) + before + body.slice(lineStart);
      caret = end + before.length;
    } else {
      next = body.slice(0, start) + before + body.slice(start, end) + after + body.slice(end);
      caret = start === end ? start + before.length : end + before.length + after.length;
    }
    setBody(next);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(caret, caret);
    });
  };

  const audienceLabel = kind === "event" ? `registrants of ${events.find((e) => e.id === eventId)?.name ?? "an event"}` : (KINDS.find((x) => x.k === kind)?.label ?? "hand-picked people");

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
      <div className="flex min-w-0 flex-col gap-5">
        <Panel title="To">
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Audience">
              {picked.length > 0 && (
                <button type="button" role="radio" aria-checked={kind === "picked"} onClick={() => setKind("picked")} className="adm-btn" data-size="sm" data-variant={kind === "picked" ? "primary" : undefined}>
                  The {picked.length === 1 ? "one" : picked.length} you picked
                </button>
              )}
              {KINDS.map(({ k, label }) => (
                <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => { setKind(k); setAs(0); }} className="adm-btn" data-size="sm" data-variant={kind === k ? "primary" : undefined}>
                  {label}
                </button>
              ))}
            </div>
            {kind === "event" && (
              <div className="grid gap-2 sm:grid-cols-2">
                <select className="adm-input" value={eventId} onChange={(e) => setEventId(e.target.value)} aria-label="Event">
                  <option value="">Pick an event</option>
                  {events.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
                <select className="adm-input" value={scope} onChange={(e) => setScope(e.target.value as EventScope)} aria-label="Who in the event">
                  {SCOPES.map((s) => (
                    <option key={s.v} value={s.v}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {kind === "ambassadors" && (
              <select className="adm-input sm:max-w-xs" value={ambStatus} onChange={(e) => setAmbStatus(e.target.value as typeof ambStatus)} aria-label="Which ambassadors">
                <option value="active">Active ambassadors</option>
                <option value="pending">Awaiting approval</option>
                <option value="suspended">Suspended</option>
                <option value="">All of them</option>
              </select>
            )}
            {kind === "emails" && (
              <Field label="Email addresses" hint="Separated by commas, spaces or new lines.">
                <textarea className="adm-input adm-code" rows={4} value={emails} onChange={(e) => setEmails(e.target.value)} />
              </Field>
            )}
            <div className="flex min-h-6 flex-wrap items-center gap-x-3 gap-y-1.5 text-[13.5px]">
              {current?.error ? (
                <span className="text-[#f0a093]">{current.error}</span>
              ) : count === null ? (
                <span className="text-parchment/40">{complete ? "Counting…" : "Pick who gets this."}</span>
              ) : (
                <>
                  <span className="text-parchment/80">
                    <span className="adm-num text-parchment">{num(count)}</span> {count === 1 ? "person" : "people"} will get this
                  </span>
                  {samples.length > 0 && (
                    <span className="truncate text-parchment/45">
                      {samples.slice(0, 3).map((s) => s.name).join(", ")}
                      {count > 3 && ` and ${num(count - 3)} more`}
                    </span>
                  )}
                </>
              )}
            </div>
          </div>
        </Panel>

        <Panel
          title="Message"
          action={
            <div className="flex flex-wrap items-center gap-2">
              {templates.length > 0 && (
                <select
                  className="adm-input w-auto"
                  data-size="sm"
                  value=""
                  aria-label="Load a template"
                  onChange={(e) => {
                    const t = templates.find((x) => x.id === e.target.value);
                    if (t && (!body.trim() || window.confirm("Replace the current message with this template?"))) {
                      setSubject(t.subject);
                      setBody(t.body);
                    }
                  }}
                >
                  <option value="">Load a template</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              )}
              {ai && (
                <Button size="sm" onClick={() => setBrief("")}>
                  Draft with AI
                </Button>
              )}
            </div>
          }
        >
          <div className="flex flex-col gap-4">
            <Field label="Subject">
              <input className="adm-input" maxLength={150} value={subject} onChange={(e) => setSubject(e.target.value)} />
            </Field>
            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <span className="adm-label">Body</span>
                <div className="flex flex-wrap gap-1">
                  {FORMAT.map((f) => (
                    <button key={f.label} type="button" title={f.hint} className="adm-btn" data-size="sm" data-variant="ghost" onClick={() => (f.line ? edit(f.line, "", true) : edit(f.wrap![0], f.wrap![1]))}>
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
              <textarea ref={bodyRef} className="adm-input" rows={14} value={body} onChange={(e) => setBody(e.target.value)} placeholder={"Hi {{firstName}},\n\nWrite the announcement here. A blank line starts a new paragraph."} />
            </div>
            <div>
              <div className="adm-label mb-1.5">Fill in per person</div>
              <div className="flex flex-wrap gap-1.5">
                {offered.map((p) => (
                  <button key={p.key} type="button" title={p.desc} className="adm-btn adm-code" data-size="sm" onClick={() => edit(p.key)}>
                    {p.key}
                  </button>
                ))}
              </div>
              {blanks.length > 0 && <p className="mt-2 text-[12.5px] text-[#f0d28c]">{blanks.join(", ")} will be blank for this audience: it has no such detail.</p>}
            </div>
            <div className="adm-rule" />
            <div className="flex flex-wrap items-center gap-2">
              <ConfirmButton variant="primary" disabled={!ready || pending} confirm={`Send to ${num(count ?? 0)}?`} onConfirm={() => run(() => sendMail({ audience, subject, body }), { success: (r) => `Sent to ${num(r.sent)} ${r.sent === 1 ? "person" : "people"}`, onOk: () => { setSubject(""); setBody(""); } })}>
                {pending ? "Working…" : "Send"}
              </ConfirmButton>
              {canSend && (
                <>
                  <Button disabled={pending || !subject.trim() || !body.trim()} onClick={() => run(() => sendTestMail({ subject, body, as: viewer }), { success: (r) => `Test sent to ${r.to}`, refresh: false })}>
                    Send me a test
                  </Button>
                  <Button variant="ghost" disabled={!subject.trim() || !body.trim()} onClick={() => setSaving("")}>
                    Save as template
                  </Button>
                </>
              )}
              {!canSend && <span className="text-[13px] text-parchment/50">Your role can draft but not send.</span>}
              {pending && <span className="text-[13px] text-parchment/50">Keep this tab open until it finishes.</span>}
            </div>
          </div>
        </Panel>

        {templates.length > 0 && canSend && (
          <Panel title="Templates">
            <ul className="divide-y divide-[var(--a-line)]">
              {templates.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <div className="truncate text-[14px] text-parchment">{t.name}</div>
                    <div className="truncate text-[12.5px] text-parchment/50">{t.subject}</div>
                  </div>
                  <ConfirmButton size="sm" variant="ghost" confirm="Delete?" disabled={pending} onConfirm={() => run(() => deleteTemplate(t.id), { success: "Template deleted", onOk: () => setTemplates((l) => l.filter((x) => x.id !== t.id)), refresh: false })}>
                    Delete
                  </ConfirmButton>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-5">
        <section>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="adm-label">Preview</h2>
            {samples.length > 0 ? (
              <label className="flex items-center gap-2 text-[12.5px] text-parchment/55">
                As
                <select className="adm-input w-auto" data-size="sm" value={Math.min(as, samples.length - 1)} onChange={(e) => setAs(Number(e.target.value))}>
                  {samples.map((s, i) => (
                    <option key={s.email} value={i}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <span className="text-[12.5px] text-parchment/40">As a sample recipient</span>
            )}
          </div>
          <div className="adm-panel min-h-[22rem] bg-[#05080b] px-6 py-8">
            <div className="adm-label text-center !text-gold/70">ECLECIA&apos;27 DISPATCH</div>
            <div className="mt-3 text-center font-display text-[28px] font-semibold leading-tight text-parchment">{fillVars(subject, viewer) || <span className="text-parchment/30">Subject</span>}</div>
            <div className="adm-rule-gold mx-auto my-6 max-w-[120px]" />
            <div
              className="adm-mailbody text-[14.5px] leading-[1.7] text-parchment/90 [overflow-wrap:anywhere]"
              dangerouslySetInnerHTML={{ __html: body ? textToEmailHtml(fillVars(body, viewer)) : '<p style="opacity:.4">Your message appears here as you type.</p>' }}
            />
          </div>
        </section>

        <Panel title="Recently sent" pad={false}>
          {log.length ? (
            <ul className="divide-y divide-[var(--a-line)]">
              {log.map((l) => (
                <li key={l.id} className="flex items-start justify-between gap-4 px-5 py-3">
                  <div className="min-w-0">
                    <div className="truncate text-[14px] text-parchment">{l.subject}</div>
                    <div className="truncate text-[12.5px] text-parchment/50">
                      {l.audience} · {l.by} · {fmtDate(l.at)}
                    </div>
                  </div>
                  <Badge tone={l.error ? "bad" : "ok"}>
                    {num(l.sent)}
                    {l.sent !== l.total && ` of ${num(l.total)}`}
                  </Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-6 text-[13.5px] text-parchment/45">Nothing sent from here yet.</p>
          )}
        </Panel>
      </div>

      <Modal
        open={saving !== null}
        onClose={() => setSaving(null)}
        eyebrow="Mail"
        title="Save as template"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSaving(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={pending || !saving?.trim()}
              onClick={() => run(() => saveTemplate({ name: saving ?? "", subject, body }), { success: "Template saved", refresh: false, onOk: (r) => { setTemplates((l) => [...l.filter((x) => x.id !== r.template.id), r.template].sort((a, b) => a.name.localeCompare(b.name))); setSaving(null); } })}
            >
              Save
            </Button>
          </>
        }
      >
        <Field label="Name" hint="Saving under an existing name replaces that template.">
          <input className="adm-input" autoFocus maxLength={80} list="mail-template-names" value={saving ?? ""} onChange={(e) => setSaving(e.target.value)} placeholder="Reporting time reminder" />
        </Field>
        <datalist id="mail-template-names">
          {templates.map((t) => (
            <option key={t.id} value={t.name} />
          ))}
        </datalist>
      </Modal>

      <Modal
        open={brief !== null}
        onClose={() => setBrief(null)}
        eyebrow="Mail"
        title="Draft with AI"
        footer={
          <>
            <Button variant="ghost" onClick={() => setBrief(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={pending || (brief ?? "").trim().length < 8}
              onClick={() => run(() => draftMail({ brief: brief ?? "", placeholders: offered.map((p) => p.key), audience: audienceLabel, current: body }), { success: "Draft ready. Read it before sending.", refresh: false, onOk: (r) => { setSubject(r.subject); setBody(r.body); setBrief(null); } })}
            >
              {pending ? "Writing…" : body.trim() ? "Rewrite my draft" : "Write a draft"}
            </Button>
          </>
        }
      >
        <p className="mb-3 text-[13.5px] leading-relaxed text-parchment/60">
          Say what the email is for and give the facts: times, venue, links, deadlines. Anything you leave out comes back as a marked gap like [TIME], never a guess.{body.trim() && " Your current message is sent along to be improved."}
        </p>
        <textarea className="adm-input" rows={6} autoFocus maxLength={2000} value={brief ?? ""} onChange={(e) => setBrief(e.target.value)} placeholder="Remind confirmed Rangamancha teams: reporting 9:30 am on 16 Jan at the main auditorium, bring college ID, props list due by the 14th." />
      </Modal>
    </div>
  );
}
