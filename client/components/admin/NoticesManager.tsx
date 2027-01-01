"use client";

import { useEffect, useRef, useState } from "react";
import type { EventOption, NoticeRow } from "@/lib/admin/queries";
import { deleteNotice, saveNotice, type NoticeInput } from "@/lib/admin/actions/notices";
import { FilterBar } from "./FilterBar";
import { Badge, Button, ConfirmButton, Empty, Field, SwitchRow, fmtDate, useAction, useQueryState } from "./ui";
import { Select } from "./Select";

const TONES: { value: NoticeInput["tone"]; label: string; hint: string; badge: "mute" | "info" | "warn" }[] = [
  { value: "info", label: "Info", hint: "A general note", badge: "mute" },
  { value: "update", label: "Update", hint: "Time, venue or rules", badge: "info" },
  { value: "important", label: "Important", hint: "Shown in gold", badge: "warn" },
];

const blank = (eventId: string | null): NoticeInput => ({ eventId, title: "", body: "", tone: "info", pinned: false, expiresOn: "" });

export function NoticesManager({ notices, events, writable }: { notices: NoticeRow[]; events: EventOption[]; writable: boolean }) {
  const { get } = useQueryState();
  const filter = get("event");
  const [editing, setEditing] = useState<{ id: string | null; data: NoticeInput } | null>(null);
  const { run, pending } = useAction();
  const formRef = useRef<HTMLFormElement>(null);
  const editingId = editing ? (editing.id ?? "new") : null;
  // Below the two-column width the form sits above the list: bring it into view when it opens.
  useEffect(() => {
    if (editingId && !window.matchMedia("(min-width: 1280px)").matches) formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [editingId]);
  const patch = (d: Partial<NoticeInput>) => setEditing((e) => (e ? { ...e, data: { ...e.data, ...d } } : e));

  const needle = get("q").toLowerCase();
  const show = get("show");
  const shown = notices.filter(
    (n) =>
      (!needle || `${n.title} ${n.body} ${n.eventName ?? ""}`.toLowerCase().includes(needle)) &&
      (!get("tone") || n.tone === get("tone")) &&
      (show === "pinned" ? n.pinned : show === "live" ? !n.expired : show === "expired" ? n.expired : true),
  );

  const startNew = () => setEditing({ id: null, data: blank(filter && filter !== "all" ? filter : null) });

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_440px] xl:gap-10">
      <div className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <FilterBar
            storageKey="notices"
            placeholder="Search notices…"
            sections={[
              { param: "tone", title: "Type of notice", options: TONES.map((t) => ({ value: t.value, label: t.label })) },
              { param: "show", title: "Show", options: [{ value: "pinned", label: "Pinned" }, { value: "live", label: "Live" }, { value: "expired", label: "Expired" }] },
              { param: "event", title: "Event", typeahead: true, options: [{ value: "all", label: "For every event" }, ...events.map((e) => ({ value: e.id, label: e.kind ? `${e.name} (${e.kind})` : e.name }))] },
            ]}
          />
          {writable && !editing && (
            <Button variant="primary" onClick={startNew}>
              + New notice
            </Button>
          )}
        </div>

        {shown.length ? (
          <ul className="flex flex-col gap-3">
            {shown.map((n) => (
              <li key={n.id} className={`adm-panel p-4 ${n.expired ? "opacity-55" : ""} ${editing?.id === n.id ? "border-gold" : ""}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={TONES.find((t) => t.value === n.tone)?.badge ?? "mute"}>{TONES.find((t) => t.value === n.tone)?.label ?? n.tone}</Badge>
                  {n.pinned && <Badge tone="gold">Pinned</Badge>}
                  {n.expired && <Badge tone="bad">Expired</Badge>}
                  <span className="text-[12px] text-parchment/50">
                    {n.eventName ?? "Every event"} · {fmtDate(n.createdAt)}
                    {n.expiresOn && !n.expired && ` · until ${n.expiresOn}`}
                  </span>
                </div>
                <div className="mt-2 text-[15px] font-medium">{n.title}</div>
                <p className="mt-1 whitespace-pre-line text-[13.5px] leading-relaxed text-parchment/70">{n.body}</p>
                {writable && (
                  <div className="mt-3 flex gap-2">
                    <Button
                      size="sm"
                      onClick={() =>
                        setEditing({ id: n.id, data: { eventId: n.eventId, title: n.title, body: n.body, tone: n.tone, pinned: n.pinned, expiresOn: n.expiresOn } })
                      }
                    >
                      Edit
                    </Button>
                    <ConfirmButton size="sm" variant="danger" disabled={pending} confirm="Delete?" onConfirm={() => run(() => deleteNotice(n.id), { success: "Notice deleted" })}>
                      Delete
                    </ConfirmButton>
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="No notices here yet">Post one and it shows on the event pages straight away.</Empty>
        )}
      </div>

      {editing && (
        <form
          ref={formRef}
          className="adm-notice-form order-first scroll-mt-20 self-start xl:order-none xl:sticky xl:top-6"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => saveNotice(editing.id, editing.data), { success: editing.id ? "Notice updated" : "Notice posted", onOk: () => setEditing(null) });
          }}
        >
          <div className="adm-notice-form-head">
            <div>
              <p className="adm-eyebrow text-gold/80">{editing.id ? "Edit notice" : "New notice"}</p>
              <p className="mt-1 text-[12.5px] text-parchment/50">{editing.id ? "Changes show on the site as soon as you save." : "Shows on the event pages as soon as you post it."}</p>
            </div>
            <Button variant="ghost" size="icon" aria-label="Close" onClick={() => setEditing(null)}>
              ✕
            </Button>
          </div>

          <Field label="Title" hint={`${editing.data.title.length}/120`}>
            <input className="adm-input" maxLength={120} required autoFocus placeholder="e.g. Venue moved to the main auditorium" value={editing.data.title} onChange={(e) => patch({ title: e.target.value })} />
          </Field>
          <Field label="Message" hint={`${editing.data.body.length}/2000 · line breaks are kept`}>
            <textarea className="adm-input" rows={5} maxLength={2000} required value={editing.data.body} onChange={(e) => patch({ body: e.target.value })} />
          </Field>

          <div>
            <span className="adm-label">Type</span>
            <div className="adm-choice mt-2" role="radiogroup" aria-label="Type">
              {TONES.map((t) => (
                <button key={t.value} type="button" role="radio" aria-checked={editing.data.tone === t.value} onClick={() => patch({ tone: t.value })}>
                  <span className="adm-choice-mark" data-tone={t.badge} aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-[13.5px] font-medium">{t.label}</span>
                    <span className="block text-[12px] leading-snug text-parchment/50">{t.hint}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Shown on">
              <Select
                value={editing.data.eventId ?? ""}
                ariaLabel="Shown on"
                onChange={(v) => patch({ eventId: v || null })}
                options={[{ value: "", label: "Every event page" }, ...events.map((e) => ({ value: e.id, label: e.name }))]}
              />
            </Field>
            <Field label="Hide after" hint="Optional. Hidden after this day.">
              <input type="date" className="adm-input [color-scheme:dark]" value={editing.data.expiresOn} onChange={(e) => patch({ expiresOn: e.target.value })} />
            </Field>
          </div>

          <SwitchRow label="Pin to top" hint="Stays above newer notices." checked={editing.data.pinned} onChange={(v) => patch({ pinned: v })} />

          <div className="adm-notice-form-foot">
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={pending}>
              {pending ? "Saving…" : editing.id ? "Save changes" : "Post notice"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
