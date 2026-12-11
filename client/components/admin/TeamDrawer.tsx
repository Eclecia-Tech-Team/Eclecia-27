"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { TeamDetail } from "@/lib/admin/teams";
import { disbandTeam, loadTeam, removeTeamMember, renameTeam } from "@/lib/admin/actions/teams";
import { setTeamPayment } from "@/lib/admin/actions/registrations";
import { Badge, Button, ConfirmButton, Copy, Drawer, Initial, Segmented, Tag, fmtDay, rupees, toast, useAction } from "./ui";
import { useAdminHref } from "./base";

export interface TeamPerms {
  manage: boolean;
  pay: boolean;
  mail: boolean;
}

/** One team: its members, its payment, and the things only staff can do to it. */
export function TeamDrawer({ id, onClose, perms, onOpenPerson }: { id: string | null; onClose: () => void; perms: TeamPerms; onOpenPerson?: (userId: string) => void }) {
  const ah = useAdminHref();
  const [state, setState] = useState<{ for: string; team: TeamDetail | null; error?: string } | null>(null);
  const [name, setName] = useState<string | null>(null);
  const { run, pending } = useAction();

  const load = useCallback(async (tid: string) => {
    const r = await loadTeam(tid);
    setState(r.ok ? { for: tid, team: r.team } : { for: tid, team: null, error: r.error });
  }, []);
  useEffect(() => {
    if (!id) return;
    let live = true;
    void loadTeam(id).then((r) => live && setState(r.ok ? { for: id, team: r.team } : { for: id, team: null, error: r.error }));
    return () => {
      live = false;
    };
  }, [id]);

  const t = id && state?.for === id ? state.team : null;
  const reload = () => id && void load(id);
  const short = t ? t.size < t.min : false;

  return (
    <Drawer
      open={Boolean(id)}
      onClose={() => {
        setName(null);
        onClose();
      }}
      eyebrow={t ? `Team · ${t.eventName}${t.eventKind ? ` (${t.eventKind})` : ""}` : "Team"}
      title={t ? t.name || t.code : id && state?.for === id && state.error ? "Not found" : "Loading…"}
      footer={
        t && (
          <>
            {perms.mail && (
              <Link href={`${ah()}/mail?to=team:${t.id}`} className="adm-btn">
                Email team
              </Link>
            )}
            {perms.manage && name === null && <Button onClick={() => setName(t.name)}>Rename</Button>}
            {perms.manage && (
              <ConfirmButton
                variant="danger"
                className="ml-auto"
                disabled={pending}
                confirm={`Delete team and ${t.size} registration${t.size === 1 ? "" : "s"}?`}
                onConfirm={() => run(() => disbandTeam(t.id), { onOk: () => { toast("Team disbanded"); onClose(); } })}
              >
                Disband
              </ConfirmButton>
            )}
          </>
        )
      }
    >
      {id && state?.for === id && state.error && <p className="text-[#f0a093]">{state.error}</p>}
      {t && (
        <div className="flex flex-col gap-7">
          {name !== null && (
            <form
              className="flex items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                run(() => renameTeam(t.id, name), { success: "Team renamed", onOk: () => { setName(null); reload(); } });
              }}
            >
              <input className="adm-input" value={name} maxLength={40} autoFocus onChange={(e) => setName(e.target.value)} aria-label="Team name" />
              <Button type="submit" variant="primary" disabled={pending}>
                Save
              </Button>
              <Button variant="ghost" onClick={() => setName(null)}>
                Cancel
              </Button>
            </form>
          )}

          <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
            <div>
              <dt className="adm-label">Join code</dt>
              <dd className="mt-1.5">
                <Copy text={t.code} />
              </dd>
            </div>
            <div>
              <dt className="adm-label">Members</dt>
              <dd className="mt-1.5 text-[14px]">
                <span className="adm-num">
                  {t.size} of {t.min === t.max ? t.max : `${t.min}–${t.max}`}
                </span>
                {short && (
                  <span className="ml-3">
                    <Badge tone="warn">Needs {t.min - t.size} more</Badge>
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt className="adm-label">Created</dt>
              <dd className="mt-1.5 text-[14px] text-parchment/85">{fmtDay(t.createdAt)}</dd>
            </div>
            <div>
              <dt className="adm-label">Checked in</dt>
              <dd className="adm-num mt-1.5 text-[14px] text-parchment/85">
                {t.checkedIn} of {t.size}
              </dd>
            </div>
          </dl>

          {t.paid && (
            <section className="adm-panel-foil px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="adm-label">Team fee</div>
                  <div className="adm-figure mt-1.5 text-[30px] text-parchment">{rupees(t.fee)}</div>
                  {t.payCode && (
                    <div className="mt-1.5 text-[12.5px] text-parchment/55">
                      Leader pays with <Copy text={t.payCode} />
                    </div>
                  )}
                </div>
                {perms.pay ? (
                  <Segmented
                    label="Payment"
                    value={t.payment ?? "pending"}
                    onChange={(v) => run(() => setTeamPayment(t.id, v), { success: v === "completed" ? "Marked paid: all members confirmed" : `Payment marked ${v}`, onOk: reload })}
                    options={[
                      { value: "pending", label: "Pending" },
                      { value: "completed", label: "Paid" },
                      { value: "failed", label: "Failed" },
                    ]}
                  />
                ) : (
                  <Badge tone={t.payment === "completed" ? "ok" : t.payment === "failed" ? "bad" : "warn"}>{t.payment === "completed" ? "Paid" : t.payment === "failed" ? "Payment failed" : "Payment pending"}</Badge>
                )}
              </div>
              {short && perms.pay && <p className="mt-3 text-[12.5px] text-[#e6c06a]">It can&apos;t be marked paid until the team has {t.min} members.</p>}
            </section>
          )}

          <section>
            <h3 className="adm-label mb-3">Members</h3>
            <ul className="divide-y divide-[var(--a-line)] border-y border-[var(--a-line)]">
              {t.members.map((m) => (
                <li key={m.regId} className="flex items-center gap-3 py-3.5">
                  <Initial name={m.name} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <button type="button" className="truncate text-left text-[14.5px] font-medium text-parchment hover:text-[#ffd875]" onClick={() => onOpenPerson?.(m.userId)}>
                        {m.name}
                      </button>
                      {m.isLeader && <Tag tone="gold">Leader</Tag>}
                      {m.checkedIn && <Badge tone="info">In</Badge>}
                    </div>
                    <div className="truncate text-[12.5px] text-parchment/50">
                      {m.email}
                      {m.phone && ` · ${m.phone}`}
                    </div>
                    {m.college && <div className="truncate text-[12px] text-parchment/38">{m.college}</div>}
                  </div>
                  {perms.manage && !m.isLeader && (
                    <ConfirmButton
                      size="sm"
                      variant="ghost"
                      disabled={pending}
                      confirm="Remove?"
                      onConfirm={() => run(() => removeTeamMember(t.id, m.userId), { success: `${m.name} removed`, onOk: reload })}
                    >
                      Remove
                    </ConfirmButton>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </Drawer>
  );
}
