"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { GRAD_YEARS } from "@/constants/graduation";
import type { AmbassadorReferral, AmbassadorRow } from "@/lib/admin/ambassadors";
import { loadReferrals, recountReferrals, removeAmbassador, setAmbassadorStatus, updateAmbassador } from "@/lib/admin/actions/ambassadors";
import { Board, Cell, RankList, Reading, Readings, Split, tally } from "./board";
import { FilterBar, useGrouped } from "./FilterBar";
import { Badge, Button, CheckAll, ConfirmButton, Copy, Drawer, Empty, Field, Segmented, SortTh, Stat, fmtDate, fmtDay, num, pct, toast, useAction, useQueryState, useSelection, useSort } from "./ui";
import { ap } from "@/lib/admin/path";

type Row = AmbassadorRow & { rank: number };
type Totals = { all: number; active: number; pending: number; suspended: number; referrals: number; confirmed: number; colleges: number };
const TONE = { active: "ok", pending: "warn", suspended: "bad" } as const;
const LABEL = { active: "Active", pending: "Awaiting approval", suspended: "Suspended" } as const;

export function AmbassadorsDesk({ rows, totals, programOpen, autoApprove, writable, canMail, canSeeRegs }: { rows: Row[]; totals: Totals; programOpen: boolean; autoApprove: boolean; writable: boolean; canMail: boolean; canSeeRegs: boolean }) {
  const router = useRouter();
  const { get, pending: filtering } = useQueryState();
  const { run, pending } = useAction();
  const { sorted, sort, toggle } = useSort<Row>(rows, { key: "rank" });
  const sel = useSelection(sorted.map((a) => a.id));
  const GROUPS: Record<string, (a: Row) => string> = { college: (a) => a.college, status: (a) => LABEL[a.status], year: (a) => `Class of ${a.year}` };
  const grouped = useGrouped<Row>(GROUPS[get("group")], writable ? 9 : 8);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = rows.find((a) => a.id === openId) ?? null;

  return (
    <>
      <Board>
        <Readings>
          <Reading label="Ambassadors" value={num(totals.all)} note={`${num(totals.colleges)} colleges`} tone="gold" />
          <Reading label="Active" value={num(totals.active)} note={pct(totals.active, totals.all)} />
          <Reading label="Awaiting approval" value={num(totals.pending)} note={autoApprove ? "new ones go live at once" : "need an admin"} tone={totals.pending ? "gold" : undefined} />
          <Reading label="Suspended" value={num(totals.suspended)} note="codes switched off" />
          <Reading label="Confirmed referrals" value={num(totals.confirmed)} note={`${num(totals.referrals)} including unpaid`} />
          <Reading label="People brought in" value={num(rows.reduce((n, a) => n + a.people, 0))} note="in this list" />
          <Reading label="With no referrals" value={num(rows.filter((a) => !a.referrals).length)} note="in this list" />
          <div className="flex flex-col gap-1.5">
            <Badge tone={programOpen ? "ok" : "bad"}>{programOpen ? "Taking new ambassadors" : "Closed to new ones"}</Badge>
            <Badge tone="mute">{autoApprove ? "Approved automatically" : "Approved by hand"}</Badge>
            <Link href={ap("/admin/settings")} className="adm-link text-[12px]">
              Change in settings →
            </Link>
          </div>
        </Readings>
        <Cell span={4} title="Status" meta={`${num(rows.length)} in this list`}>
          <Split parts={(["active", "pending", "suspended"] as const).map((k) => ({ name: LABEL[k], n: rows.filter((a) => a.status === k).length }))} />
        </Cell>
        <Cell span={4} title="Top ambassadors" meta="confirmed referrals">
          <RankList rows={rows} by={(a) => `${a.name} · ${a.college}`} weight={(a) => a.confirmed} limit={5} empty="No confirmed referrals yet." />
        </Cell>
        <Cell span={4} title="Colleges" meta="by referrals">
          {rows.some((a) => a.referrals) ? <RankList rows={rows} by={(a) => a.college} weight={(a) => a.referrals} limit={5} /> : <Split parts={tally(rows, (a) => a.college).slice(0, 6)} />}
        </Cell>
      </Board>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <FilterBar
          storageKey="ambassadors"
          placeholder="Search by name, college, code or email…"
          sections={[
            {
              param: "status",
              title: "Status",
              options: [
                { value: "active", label: "Active" },
                { value: "pending", label: `Awaiting approval${totals.pending ? ` · ${totals.pending}` : ""}` },
                { value: "suspended", label: "Suspended" },
              ],
            },
          ]}
          groups={[
            { value: "college", label: "College" },
            { value: "status", label: "Status" },
            { value: "year", label: "Graduation year" },
          ]}
        />
        {writable && (
          <Button variant="ghost" className="ml-auto" disabled={pending} title="Rewrite every stored count from the registrations that carry each code" onClick={() => run(() => recountReferrals(), { success: (r) => `Recounted ${r.ambassadors} ambassadors` })}>
            Recount referrals
          </Button>
        )}
      </div>

      {sorted.length ? (
        <div className={`adm-panel overflow-x-auto transition-opacity ${filtering ? "opacity-60" : ""}`}>
          <table className="adm-table min-w-[940px]">
            <thead>
              <tr>
                {writable && (
                  <th className="w-10">
                    <CheckAll sel={sel} />
                  </th>
                )}
                <SortTh<Row> k="rank" sort={sort} toggle={toggle} className="w-14">#</SortTh>
                <SortTh<Row> k="name" sort={sort} toggle={toggle}>Ambassador</SortTh>
                <SortTh<Row> k="college" sort={sort} toggle={toggle}>College</SortTh>
                <th>Code</th>
                <SortTh<Row> k="confirmed" sort={sort} toggle={toggle} className="r">Confirmed</SortTh>
                <SortTh<Row> k="referrals" sort={sort} toggle={toggle} className="r">All</SortTh>
                <SortTh<Row> k="people" sort={sort} toggle={toggle} className="r">People</SortTh>
                <SortTh<Row> k="status" sort={sort} toggle={toggle}>Status</SortTh>
              </tr>
            </thead>
            <tbody>
              {grouped(sorted, (a) => (
                <tr key={a.id} data-selected={sel.has(a.id)} className="adm-rowlink" onClick={() => setOpenId(a.id)}>
                  {writable && (
                    <td onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" className="adm-check" aria-label={`Select ${a.name}`} checked={sel.has(a.id)} onChange={() => sel.toggle(a.id)} />
                    </td>
                  )}
                  <td>
                    <span className={`adm-figure text-[22px] ${a.rank <= 3 && a.confirmed > 0 ? "text-[#ffd875]" : "text-parchment/40"}`}>{a.rank}</span>
                  </td>
                  <td>
                    <div className="font-medium text-parchment">{a.name}</div>
                    <div className="text-[12px] text-parchment/50">{a.email}</div>
                  </td>
                  <td>
                    <div className="max-w-[260px] truncate text-parchment/75">{a.college}</div>
                    <div className="adm-num text-[12px] text-parchment/45">Class of {a.year}</div>
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <Copy text={a.code} />
                  </td>
                  <td className="r adm-num text-[15px] text-parchment">{num(a.confirmed)}</td>
                  <td className="r adm-num text-parchment/60">{num(a.referrals)}</td>
                  <td className="r adm-num text-parchment/60">{num(a.people)}</td>
                  <td>
                    <Badge tone={TONE[a.status]}>{LABEL[a.status]}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="No ambassadors match">People join from the CAP page on the site. They show up here the moment they do.</Empty>
      )}

      {sel.selected.length > 0 && (
        <div className="adm-bulk">
          <span className="adm-num text-[13px] text-parchment/80">{sel.selected.length} selected</span>
          <Button size="sm" variant="primary" disabled={pending} onClick={() => run(() => setAmbassadorStatus(sel.selected, "active"), { success: (r) => `${r.changed} now active`, onOk: sel.clear })}>
            Approve
          </Button>
          <Button size="sm" disabled={pending} onClick={() => run(() => setAmbassadorStatus(sel.selected, "suspended"), { success: (r) => `${r.changed} suspended`, onOk: sel.clear })}>
            Suspend
          </Button>
          {canMail && (
            <Button size="sm" onClick={() => router.push(ap(`/admin/mail?to=${sel.selected.map((id) => `amb:${id}`).join(",")}`))}>
              Email them
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={sel.clear}>
            Clear
          </Button>
        </div>
      )}

      <AmbassadorDrawer a={open} onClose={() => setOpenId(null)} writable={writable} canMail={canMail} canSeeRegs={canSeeRegs} />
    </>
  );
}

function AmbassadorDrawer({ a, onClose, writable, canMail, canSeeRegs }: { a: Row | null; onClose: () => void; writable: boolean; canMail: boolean; canSeeRegs: boolean }) {
  const { run, pending } = useAction();
  const [refs, setRefs] = useState<{ for: string; list: AmbassadorReferral[] } | null>(null);
  const [form, setForm] = useState<null | { name: string; college: string; year: number; note: string }>(null);
  const id = a?.id ?? null;

  useEffect(() => {
    if (!id) return;
    let live = true;
    void loadReferrals(id).then((r) => live && r.ok && setRefs({ for: id, list: r.referrals }));
    return () => {
      live = false;
    };
  }, [id]);
  const list = a && refs?.for === a.id ? refs.list : null;

  return (
    <Drawer
      open={Boolean(a)}
      onClose={() => {
        setForm(null);
        onClose();
      }}
      eyebrow={a ? `Ambassador · rank ${a.rank}` : "Ambassador"}
      title={a?.name ?? ""}
      footer={
        a && (
          <>
            {canMail && (
              <Link href={ap(`/admin/mail?to=amb:${a.id}`)} className="adm-btn">
                Email
              </Link>
            )}
            {a.userId && (
              <Link href={ap(`/admin/participants?person=${a.userId}`)} className="adm-btn">
                Open profile
              </Link>
            )}
            {writable && !form && <Button onClick={() => setForm({ name: a.name, college: a.college, year: a.year, note: a.note })}>Edit</Button>}
            {writable && (
              <ConfirmButton variant="danger" className="ml-auto" disabled={pending} confirm="Remove from the programme?" onConfirm={() => run(() => removeAmbassador(a.id), { onOk: () => { toast("Ambassador removed"); onClose(); } })}>
                Remove
              </ConfirmButton>
            )}
          </>
        )
      }
    >
      {a && (
        <div className="flex flex-col gap-7">
          <section className="adm-panel-foil grid grid-cols-3 gap-4 px-5 py-5">
            <Stat label="Confirmed" value={num(a.confirmed)} tone="gold" />
            <Stat label="All referrals" value={num(a.referrals)} />
            <Stat label="People" value={num(a.people)} />
          </section>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="adm-label">Referral code</div>
              <div className="mt-1.5">
                <Copy text={a.code} />
              </div>
            </div>
            {writable ? (
              <Segmented
                label="Status"
                value={a.status}
                onChange={(v) => run(() => setAmbassadorStatus([a.id], v), { success: v === "active" ? "Active: their code counts" : v === "suspended" ? "Suspended: their code stops counting" : "Set to awaiting approval" })}
                options={[
                  { value: "active", label: "Active" },
                  { value: "pending", label: "Awaiting" },
                  { value: "suspended", label: "Suspended" },
                ]}
              />
            ) : (
              <Badge tone={TONE[a.status]}>{LABEL[a.status]}</Badge>
            )}
          </div>

          {form ? (
            <form
              className="grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                run(() => updateAmbassador(a.id, form), { success: "Saved", onOk: () => setForm(null) });
              }}
            >
              <Field label="Name">
                <input className="adm-input" value={form.name} maxLength={80} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </Field>
              <Field label="College">
                <input className="adm-input" value={form.college} maxLength={120} onChange={(e) => setForm({ ...form, college: e.target.value })} />
              </Field>
              <Field label="Graduation year">
                <select className="adm-input" value={form.year} onChange={(e) => setForm({ ...form, year: Number(e.target.value) })}>
                  {GRAD_YEARS.map((y) => (
                    <option key={y}>{y}</option>
                  ))}
                </select>
              </Field>
              <Field label="Private note" hint="Only organisers see this: rewards promised, why suspended, and so on.">
                <textarea className="adm-input" rows={3} maxLength={500} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
              </Field>
              <div className="flex gap-2">
                <Button type="submit" variant="primary" disabled={pending}>
                  Save
                </Button>
                <Button variant="ghost" onClick={() => setForm(null)}>
                  Cancel
                </Button>
              </div>
            </form>
          ) : (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-[14px]">
              <div className="col-span-2">
                <dt className="adm-label">College</dt>
                <dd className="mt-1.5 text-parchment/90">
                  {a.college} · class of {a.year}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="adm-label">Email</dt>
                <dd className="mt-1.5">{a.email ? <Copy text={a.email} /> : "—"}</dd>
              </div>
              <div>
                <dt className="adm-label">Phone</dt>
                <dd className="mt-1.5">{a.phone ? <Copy text={a.phone} /> : <span className="text-parchment/35">—</span>}</dd>
              </div>
              <div>
                <dt className="adm-label">Joined</dt>
                <dd className="mt-1.5 text-parchment/90">{fmtDay(a.joined)}</dd>
              </div>
              {a.note && (
                <div className="col-span-2">
                  <dt className="adm-label">Private note</dt>
                  <dd className="mt-1.5 whitespace-pre-line text-parchment/75">{a.note}</dd>
                </div>
              )}
            </dl>
          )}

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="adm-label">Who they brought in</h3>
              {canSeeRegs && a.referrals > 0 && (
                <Link href={ap(`/admin/registrations?ref=${a.code}`)} className="adm-link text-[12.5px]">
                  Open in registrations →
                </Link>
              )}
            </div>
            {list === null ? (
              <p className="text-parchment/45">Loading…</p>
            ) : list.length ? (
              <ul className="divide-y divide-[var(--a-line)] border-y border-[var(--a-line)]">
                {list.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-4 py-3">
                    <div className="min-w-0">
                      <div className="truncate text-[14px] text-parchment">{r.name}</div>
                      <div className="truncate text-[12.5px] text-parchment/50">
                        {r.event} · {fmtDate(r.at)}
                      </div>
                    </div>
                    <Badge tone={r.verified ? "ok" : "warn"}>{r.verified ? "Confirmed" : "Not yet"}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-parchment/50">Nobody has registered with this code yet.</p>
            )}
          </section>
        </div>
      )}
    </Drawer>
  );
}
