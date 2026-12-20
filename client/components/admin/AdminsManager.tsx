"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { KeyRound, MoreHorizontal, Trash2, UserCog } from "lucide-react";
import type { AdminRow, EventOption } from "@/lib/admin/queries";
import { ROLE_INFO, ROLE_ORDER, type AdminRole } from "@/lib/admin/access";
import { inviteAdmin, removeAdmin, resetAdminPassword, updateAdmin } from "@/lib/admin/actions/admins";
import { FilterBar } from "./FilterBar";
import { Button, ConfirmButton, fmtDate, useAction, useQueryState, useScrollLock } from "./ui";

type RoleValue = { role: AdminRole; events: string[] };

/** Opens and closes by easing its height, so panels slide rather than jump. */
function Reveal({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <div className="adm-reveal" data-open={open || undefined} inert={!open}>
      <div>{children}</div>
    </div>
  );
}

/** The role as four tiles, and for an Event POC the events they get, as toggles. */
function RolePicker({ value, events, onChange }: { value: RoleValue; events: EventOption[]; onChange: (v: RoleValue) => void }) {
  const [q, setQ] = useState("");
  const shown = q.trim() ? events.filter((e) => `${e.name} ${e.kind}`.toLowerCase().includes(q.trim().toLowerCase())) : events;
  return (
    <div className="flex flex-col gap-5">
      <div role="radiogroup" aria-label="Role" className="adm-rolepick">
        {ROLE_ORDER.map((r) => (
          <button key={r} type="button" role="radio" aria-checked={value.role === r} onClick={() => onChange({ ...value, role: r })}>
            <span className="adm-rolepick-top">
              <span className="adm-rolepick-name">{ROLE_INFO[r].label}</span>
              <i aria-hidden />
            </span>
            <span className="adm-rolepick-blurb">{ROLE_INFO[r].blurb}</span>
          </button>
        ))}
      </div>
      <Reveal open={value.role === "event_poc"}>
        <div className="adm-evpick">
          <div className="adm-evpick-head">
            <span>
              Their events <b className="adm-num">{value.events.length}</b>
            </span>
            <input data-size="sm" className="adm-input max-w-[16rem]" placeholder="Find an event…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="adm-evpick-list">
            {shown.map((e) => {
              const on = value.events.includes(e.id);
              return (
                <button key={e.id} type="button" aria-pressed={on} title={e.kind || e.category} onClick={() => onChange({ ...value, events: on ? value.events.filter((x) => x !== e.id) : [...value.events, e.id] })}>
                  {on && <span aria-hidden>✓</span>}
                  {e.name}
                </button>
              );
            })}
            {!shown.length && <span className="text-[12.5px] text-parchment/45">No event matches.</span>}
          </div>
        </div>
      </Reveal>
    </div>
  );
}

export function AdminsManager({ admins, meId, events }: { admins: AdminRow[]; meId: string; events: EventOption[] }) {
  const eventName = new Map(events.map((e) => [e.id, e.name]));
  const { run, pending } = useAction();
  const [invite, setInvite] = useState<{ email: string; role: AdminRole; events: string[] }>({ email: "", role: "volunteer", events: [] });
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editing, setEditing] = useState<{ id: string; role: AdminRole; events: string[] } | null>(null);
  // Which row's editor is open; `editing` stays set while it slides shut.
  const [editId, setEditId] = useState<string | null>(null);
  const { get } = useQueryState();
  const needle = get("q").toLowerCase();
  const shown = admins.filter(
    (a) =>
      (!needle || `${a.email} ${a.invitedBy}`.toLowerCase().includes(needle)) &&
      (!get("role") || a.role === get("role")) &&
      (get("joined") === "yes" ? a.joined : get("joined") === "no" ? !a.joined : true),
  );

  const count = (r: AdminRole) => admins.filter((a) => a.role === r).length;

  return (
    <div className="adm-crew-page">
      <div className="adm-crew-bar">
        <div className="min-w-0 flex-1">
          <FilterBar
            storageKey="team"
            placeholder="Search the team by email…"
            sections={[
              { param: "role", title: "Role", options: ROLE_ORDER.map((r) => ({ value: r, label: ROLE_INFO[r].label })) },
              { param: "joined", title: "Invite", options: [{ value: "yes", label: "Joined" }, { value: "no", label: "Not joined yet" }] },
            ]}
          />
        </div>
        {!inviteOpen && (
          <Button
            variant="primary"
            onClick={() => {
              setInvite({ email: "", role: "volunteer", events: [] });
              setInviteOpen(true);
            }}
          >
            + Invite someone
          </Button>
        )}
      </div>

      <p className="adm-crew-counts">
        {ROLE_ORDER.map((r) => (
          <span key={r} title={ROLE_INFO[r].blurb}>
            <b className="adm-num">{count(r)}</b> {ROLE_INFO[r].label}
          </span>
        ))}
      </p>

      <Reveal open={inviteOpen}>
        <form
          className="adm-crew-invite"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => inviteAdmin(invite), { success: `Invite sent to ${invite.email}`, onOk: () => setInviteOpen(false) });
          }}
        >
          <div className="adm-crew-invite-head">
            <div>
              <h2>Invite someone</h2>
              <p>They get an email with the sign-in link and choose their own password the first time.</p>
            </div>
            <button type="button" className="adm-crew-invite-x" onClick={() => setInviteOpen(false)}>
              Close
            </button>
          </div>

          <div className="adm-crew-step">
            <p className="adm-desk-label">
              <b>01</b> Their email
            </p>
            <input className="adm-crew-email" type="email" required placeholder="name@example.com" value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} />
          </div>

          <div className="adm-crew-step">
            <p className="adm-desk-label">
              <b>02</b> {invite.role === "event_poc" ? "Role and events" : "Role"}
            </p>
            <RolePicker value={invite} events={events} onChange={(v) => setInvite({ ...invite, ...v })} />
          </div>

          <div className="adm-crew-invite-foot">
            <p>
              {invite.email.trim() ? <span className="text-parchment/85">{invite.email.trim()}</span> : "Someone"} joins as <span className="text-[#ffd875]">{ROLE_INFO[invite.role].label}</span>
              {invite.role === "event_poc" && ` for ${invite.events.length} event${invite.events.length === 1 ? "" : "s"}`}
            </p>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setInviteOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={pending || !invite.email.trim() || (invite.role === "event_poc" && !invite.events.length)}>
                {pending ? "Sending…" : "Send invite →"}
              </Button>
            </div>
          </div>
        </form>
      </Reveal>

      {shown.length ? (
        <div className="adm-roster" role="table" aria-label="Team">
          <div className="adm-roster-head" role="row">
            <span role="columnheader">Person</span>
            <span role="columnheader">Role</span>
            <span role="columnheader">Added by</span>
            <span role="columnheader">Last in</span>
            <span role="columnheader" className="sr-only">Options</span>
          </div>
          {shown.map((a) => {
            const edit = editId === a.id;
            return (
              <div key={a.id} className="adm-roster-item" data-editing={edit || undefined} role="rowgroup">
                <div className="adm-roster-row" role="row">
                  <div className="adm-roster-who" role="cell">
                    <span className="adm-roster-mark" aria-hidden>
                      {a.email[0]?.toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="adm-roster-mail" title={a.email}>
                        {a.email}
                        {a.id === meId && <b>You</b>}
                      </p>
                      <p className="adm-roster-state" data-on={a.joined || undefined}>
                        {a.joined ? "Joined" : "Invited, not joined yet"}
                      </p>
                    </div>
                  </div>
                  <div role="cell">
                    <span className="adm-roster-role" data-role={a.role}>
                      {ROLE_INFO[a.role].label}
                    </span>
                    {a.legacy && <span className="adm-roster-warn">old role, pick again</span>}
                    {a.role === "event_poc" && (
                      <p className="adm-roster-events" title={a.events.map((id) => eventName.get(id) ?? "a deleted event").join(", ")}>
                        {a.events.length ? a.events.map((id) => eventName.get(id) ?? "a deleted event").join(" · ") : "No events assigned"}
                      </p>
                    )}
                  </div>
                  <p className="adm-roster-dim" role="cell" title={a.invitedBy}>
                    {a.invitedBy === "master key" ? "Master key" : a.invitedBy}
                  </p>
                  <p className="adm-roster-dim adm-roster-last" role="cell" data-never={a.lastLoginAt ? undefined : ""}>
                    {a.lastLoginAt ? fmtDate(a.lastLoginAt) : "Never"}
                  </p>
                  <div className="adm-roster-actions" role="cell">
                    {a.id !== meId && !edit && (
                      <RowMenu label={`Options for ${a.email}`} title={a.email} role={ROLE_INFO[a.role].label}>
                        {(close) => (
                          <>
                            <button type="button" role="menuitem" onClick={() => { close(); setEditing({ id: a.id, role: a.role, events: a.events }); setEditId(a.id); }}>
                              <UserCog aria-hidden />
                              Change role
                            </button>
                            {a.joined && (
                              <ConfirmButton role="menuitem" variant="ghost" disabled={pending} confirm={<><KeyRound aria-hidden />Confirm reset · signs them out</>} onConfirm={() => { close(); run(() => resetAdminPassword(a.id), { success: "Password reset. They pick a new one at next sign-in." }); }}>
                                <KeyRound aria-hidden />
                                Reset password
                              </ConfirmButton>
                            )}
                            <ConfirmButton role="menuitem" variant="ghost" data-tone="bad" disabled={pending} confirm={<><Trash2 aria-hidden />Confirm: remove access</>} onConfirm={() => { close(); run(() => removeAdmin(a.id), { success: `${a.email} removed` }); }}>
                              <Trash2 aria-hidden />
                              Remove access
                            </ConfirmButton>
                          </>
                        )}
                      </RowMenu>
                    )}
                  </div>
                </div>
                <Reveal open={edit}>
                  {editing?.id === a.id && (
                  <div className="adm-roster-edit">
                    <RolePicker value={editing} events={events} onChange={(v) => setEditing({ ...editing, ...v })} />
                    <div className="flex gap-2">
                      <Button variant="primary" size="sm" disabled={pending} onClick={() => run(() => updateAdmin(a.id, { role: editing.role, events: editing.events }), { success: "Role updated", onOk: () => setEditId(null) })}>
                        Save
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setEditId(null)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                  )}
                </Reveal>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-[14px] text-parchment/55">{admins.length ? "Nobody matches that search." : "No admins yet. Invite yourself first."}</p>
      )}
    </div>
  );
}

/** A ⋯ button with a person's actions. On phones a sheet pulls up from the
    bottom; on wider screens the same panel opens under the button. */
function RowMenu({ label, title, role, children }: { label: string; title: string; role: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // Where the panel hangs on wider screens; null on phones (bottom sheet).
  const [at, setAt] = useState<{ top?: number; bottom?: number; right: number } | null>(null);
  useScrollLock(open && !at);
  const show = (btn: HTMLElement) => {
    if (window.matchMedia("(min-width: 768px)").matches) {
      const r = btn.getBoundingClientRect();
      const right = document.documentElement.clientWidth - r.right;
      setAt(r.bottom + 300 > window.innerHeight ? { bottom: window.innerHeight - r.top + 6, right } : { top: r.bottom + 6, right });
    } else setAt(null);
    setOpen(true);
  };
  const close = () => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setOpen(false);
    else setLeaving(true);
  };
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => {
      setOpen(false);
      setLeaving(false);
    }, 240);
    return () => clearTimeout(t);
  }, [leaving]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setLeaving(true);
    // The hanging panel would drift from its button, so it closes on scroll.
    const drift = () => at && setOpen(false);
    document.addEventListener("keydown", esc);
    window.addEventListener("scroll", drift, true);
    window.addEventListener("resize", drift);
    return () => {
      document.removeEventListener("keydown", esc);
      window.removeEventListener("scroll", drift, true);
      window.removeEventListener("resize", drift);
    };
  }, [open, at]);
  return (
    <div className="adm-rowmenu" data-open={open || undefined}>
      <button type="button" className="adm-rowmenu-btn" aria-label={label} aria-haspopup="dialog" aria-expanded={open} onClick={(e) => show(e.currentTarget)}>
        <MoreHorizontal aria-hidden />
      </button>
      {open &&
        createPortal(
          <>
            <div className="adm-rowsheet-scrim" data-leaving={leaving || undefined} data-hang={at ? "" : undefined} onClick={close} aria-hidden />
            <div className="adm-rowsheet" role="dialog" aria-modal="true" aria-label={label} data-leaving={leaving || undefined} data-hang={at ? "" : undefined} style={at ?? undefined}>
              <span className="adm-rowsheet-grip" aria-hidden />
              <div className="adm-rowsheet-head">
                <span className="adm-rowsheet-mark" aria-hidden>{title.charAt(0).toUpperCase()}</span>
                <span className="min-w-0">
                  <span className="adm-rowsheet-title">{title}</span>
                  <span className="adm-rowsheet-role">{role}</span>
                </span>
              </div>
              <div className="adm-rowsheet-list" role="menu">
                {children(close)}
              </div>
              <button type="button" className="adm-rowsheet-cancel" onClick={close}>
                Cancel
              </button>
            </div>
          </>,
          document.querySelector(".adm") ?? document.body,
        )}
    </div>
  );
}
