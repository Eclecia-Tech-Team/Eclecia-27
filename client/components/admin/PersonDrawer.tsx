"use client";

/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getAvatarSrc } from "@/constants/avatars";
import type { PersonDetail } from "@/lib/admin/teams";
import { cancelRegistration, loadPerson } from "@/lib/admin/actions/teams";
import { updateRegistration } from "@/lib/admin/actions/registrations";
import { updateParticipant } from "@/lib/admin/actions/participants";
import { Badge, Button, ConfirmButton, Copy, Drawer, Field, Switch, Tag, fmtDate, fmtDay, rupees, toast, useAction } from "./ui";
import { useAdminHref } from "./base";

export interface PersonPerms {
  editPeople: boolean;
  manageRegs: boolean;
  verify: boolean;
  checkin: boolean;
  mail: boolean;
}

/** One participant: who they are, everything they're registered for, and what staff can do about it. */
export function PersonDrawer({ id, onClose, perms, onOpenTeam }: { id: string | null; onClose: () => void; perms: PersonPerms; onOpenTeam?: (teamId: string) => void }) {
  const ah = useAdminHref();
  const [state, setState] = useState<{ for: string; person: PersonDetail | null; error?: string } | null>(null);
  const [editing, setEditing] = useState<null | { username: string; fullName: string; phoneNumber: string; college: string; stream: string }>(null);
  const { run, pending } = useAction();

  const load = useCallback(async (pid: string) => {
    const r = await loadPerson(pid);
    setState(r.ok ? { for: pid, person: r.person } : { for: pid, person: null, error: r.error });
  }, []);
  useEffect(() => {
    if (!id) return;
    let live = true;
    void loadPerson(id).then((r) => live && setState(r.ok ? { for: id, person: r.person } : { for: id, person: null, error: r.error }));
    return () => {
      live = false;
    };
  }, [id]);

  const p = id && state?.for === id ? state.person : null;
  const reload = () => id && void load(id);
  const close = () => {
    setEditing(null);
    onClose();
  };

  return (
    <Drawer
      open={Boolean(id)}
      onClose={close}
      eyebrow="Participant"
      title={p ? p.fullName || p.username : id && state?.for === id && state.error ? "Not found" : "Loading…"}
      footer={
        p && (
          <>
            {perms.mail && (
              <Link href={`${ah()}/mail?to=person:${p.id}`} className="adm-btn">
                Email
              </Link>
            )}
            {p.phone && (
              <a href={`tel:+91${p.phone}`} className="adm-btn">
                Call
              </a>
            )}
            {perms.editPeople && !editing && (
              <Button onClick={() => setEditing({ username: p.username, fullName: p.fullName, phoneNumber: p.phone, college: p.college, stream: p.stream })}>Edit details</Button>
            )}
          </>
        )
      }
    >
      {id && state?.for === id && state.error && <p className="text-[#f0a093]">{state.error}</p>}
      {p && (
        <div className="flex flex-col gap-7">
          <div className="flex items-center gap-4">
            <img src={getAvatarSrc(p.avatar)} alt="" className="h-16 w-16 rounded-full border border-[rgba(217,164,65,0.4)] object-cover" />
            <div className="min-w-0">
              <div className="adm-code text-gold/80">@{p.username}</div>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                <Badge tone={p.complete ? "ok" : "warn"}>{p.complete ? "Profile complete" : "Profile incomplete"}</Badge>
                {!p.verified && <Badge tone="bad">Email not verified</Badge>}
                {p.provider === "google" && <Badge tone="info">Google sign-in</Badge>}
              </div>
            </div>
          </div>

          {editing ? (
            <form
              className="grid gap-4 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                run(() => updateParticipant(p.id, editing), { success: "Details saved", onOk: () => { setEditing(null); reload(); } });
              }}
            >
              {(
                [
                  ["fullName", "Full name"],
                  ["username", "Username"],
                  ["phoneNumber", "Phone (10 digits)"],
                  ["college", "College"],
                  ["stream", "Stream"],
                ] as const
              ).map(([k, label]) => (
                <Field key={k} label={label} className={k === "college" ? "sm:col-span-2" : ""}>
                  <input className="adm-input" value={editing[k]} inputMode={k === "phoneNumber" ? "numeric" : undefined} onChange={(e) => setEditing({ ...editing, [k]: e.target.value })} />
                </Field>
              ))}
              <div className="flex gap-2 sm:col-span-2">
                <Button type="submit" variant="primary" disabled={pending}>
                  {pending ? "Saving…" : "Save"}
                </Button>
                <Button variant="ghost" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
              </div>
            </form>
          ) : (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
              <Info label="Email" wide>
                <Copy text={p.email} />
              </Info>
              <Info label="Phone">{p.phone ? <Copy text={p.phone} label={`+91 ${p.phone.slice(0, 5)} ${p.phone.slice(5)}`} /> : <Muted />}</Info>
              <Info label="College">{p.college || <Muted />}</Info>
              <Info label="Stream">{p.stream || <Muted />}</Info>
              <Info label="Joined">{fmtDay(p.joined)}</Info>
              <Info label="Ambassador">
                {p.ambassador ? (
                  <Link href={`${ah()}/ambassadors?q=${p.ambassador.code}`} className="adm-link">
                    <span className="adm-code text-gold">{p.ambassador.code}</span> · {p.ambassador.referrals} referred
                  </Link>
                ) : (
                  <Muted>No</Muted>
                )}
              </Info>
            </dl>
          )}

          <section>
            <h3 className="adm-label mb-3">
              Registrations <span className="adm-num">· {p.registrations.length}</span>
            </h3>
            {p.registrations.length ? (
              <ul className="divide-y divide-[var(--a-line)] border-y border-[var(--a-line)]">
                {p.registrations.map((r) => (
                  <li key={r.id} className="py-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="text-[15px] font-medium text-parchment">
                          {r.event}
                          {r.eventKind && <span className="ml-2 text-[12.5px] font-normal text-parchment/50">{r.eventKind}</span>}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-parchment/55">
                          {r.code && <Copy text={r.code} />}
                          {r.team ? (
                            <button type="button" className="adm-link" onClick={() => onOpenTeam?.(r.team!.id)}>
                              Team {r.team.name}
                              {r.team.isLeader && " (leader)"}
                            </button>
                          ) : (
                            <span>Solo</span>
                          )}
                          {r.paid && <span className="adm-num">{rupees(r.fee)}</span>}
                          {r.referredBy && <Tag tone="gold">via {r.referredBy}</Tag>}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        <Badge tone={r.verified ? "ok" : "warn"}>{r.verified ? "Confirmed" : r.paid ? "Payment due" : "Unverified"}</Badge>
                        {r.checkedIn && <Badge tone="info">In · {fmtDate(r.checkedInAt)}</Badge>}
                      </div>
                    </div>
                    {(perms.verify || perms.checkin || perms.manageRegs) && (
                      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-parchment/65">
                        {perms.verify && !r.team?.payment && (
                          <label className="flex items-center gap-2">
                            <Switch checked={r.verified} disabled={pending} label="Confirmed" onChange={(v) => run(() => updateRegistration(r.id, { verified: v }), { success: v ? "Confirmed" : "Marked unconfirmed", onOk: reload })} />
                            Confirmed
                          </label>
                        )}
                        {perms.checkin && (
                          <label className="flex items-center gap-2">
                            <Switch checked={r.checkedIn} disabled={pending || (!r.verified && !r.checkedIn)} label="Checked in" onChange={(v) => run(() => updateRegistration(r.id, { checkedIn: v }), { success: v ? "Checked in" : "Check-in undone", onOk: reload })} />
                            Checked in
                          </label>
                        )}
                        {perms.manageRegs && !r.team && (
                          <ConfirmButton
                            size="sm"
                            variant="danger"
                            className="ml-auto"
                            disabled={pending}
                            confirm="Cancel it for good?"
                            onConfirm={() => run(() => cancelRegistration(r.id), { onOk: () => { toast("Registration cancelled"); reload(); } })}
                          >
                            Cancel registration
                          </ConfirmButton>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-parchment/50">Not registered for anything yet.</p>
            )}
          </section>
        </div>
      )}
    </Drawer>
  );
}

function Info({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "col-span-2 min-w-0 sm:col-span-1" : "min-w-0"}>
      <dt className="adm-label">{label}</dt>
      <dd className="mt-1.5 text-[14px] text-parchment/90 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}
const Muted = ({ children = "—" }: { children?: React.ReactNode }) => <span className="text-parchment/35">{children}</span>;
