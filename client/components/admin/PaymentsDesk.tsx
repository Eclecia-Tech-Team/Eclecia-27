"use client";

import { useState } from "react";
import type { PaymentRow } from "@/lib/admin/payments";
import { confirmPaidCodes, markPayments, type CodeOutcome } from "@/lib/admin/actions/payments";
import { Board, Cell, RankList, Reading, Readings, Split } from "./board";
import { FilterBar, useGrouped } from "./FilterBar";
import { TeamDrawer } from "./TeamDrawer";
import { Badge, Button, CheckAll, Copy, Empty, Modal, fmtDate, num, pct, rupees, useAction, useQueryState, useSelection } from "./ui";

type Data = { rows: PaymentRow[]; totals: { collected: number; outstanding: number; paid: number; pending: number; failed: number }; events: { id: string; name: string; kind: string }[] };
const TONE = { paid: "ok", pending: "warn", failed: "bad" } as const;
const LABEL = { paid: "Paid", pending: "Pending", failed: "Failed" } as const;

export function PaymentsDesk({ data, writable }: { data: Data; writable: boolean }) {
  const { get, pending: filtering } = useQueryState();
  const { run, pending } = useAction();
  const [team, setTeam] = useState<string | null>(null);
  const [paste, setPaste] = useState<{ text: string; outcomes: CodeOutcome[] | null } | null>(null);
  const byKey = new Map(data.rows.map((r) => [r.key, r]));
  const sel = useSelection(data.rows.map((r) => r.key));
  const GROUPS: Record<string, (r: PaymentRow) => string> = { event: (r) => (r.eventKind ? `${r.eventName} (${r.eventKind})` : r.eventName), status: (r) => LABEL[r.status], kind: (r) => (r.kind === "team" ? "Teams" : "Solo entries") };
  const grouped = useGrouped<PaymentRow>(GROUPS[get("group")], writable ? 8 : 6);
  const picked = sel.selected.map((k) => byKey.get(k)!).filter(Boolean);
  const items = (rows: PaymentRow[]) => rows.map((r) => ({ kind: r.kind, id: r.id }));

  const mark = (rows: PaymentRow[], status: "paid" | "pending" | "failed") =>
    run(() => markPayments(items(rows), status), {
      success: (r) => `${r.changed} marked ${status}${r.problems.length ? ` · ${r.problems.length} skipped (${r.problems[0]})` : ""}`,
      onOk: sel.clear,
    });

  return (
    <>
      <Board>
        <Readings>
          <Reading label="Collected" value={rupees(data.totals.collected)} note={`${num(data.totals.paid)} paid`} tone="gold" />
          <Reading label="Still due" value={rupees(data.totals.outstanding)} note={`${num(data.totals.pending)} pending`} />
          <Reading label="Collection rate" value={pct(data.totals.collected, data.totals.collected + data.totals.outstanding)} note="of money expected" />
          <Reading label="Marked failed" value={num(data.totals.failed)} note="by staff" />
          <Reading label="Solo entries" value={num(data.rows.filter((r) => r.kind === "solo").length)} note="in this list" />
          <Reading label="Teams" value={num(data.rows.filter((r) => r.kind === "team").length)} note="pay once per team" />
          <Reading label="Teams too small" value={num(data.rows.filter((r) => r.kind === "team" && r.members < r.min).length)} note="cannot be marked paid" />
          <div className="flex flex-col justify-between gap-2">
            <p className="text-[11.5px] leading-snug text-parchment/58">Paste the registration IDs the payment provider reports as paid.</p>
            {writable && (
              <Button size="sm" variant="primary" className="self-start" onClick={() => setPaste({ text: "", outcomes: null })}>
                Paste paid IDs
              </Button>
            )}
          </div>
        </Readings>
        <Cell span={4} title="Status" meta={`${num(data.rows.length)} in this list`}>
          <Split parts={(["paid", "pending", "failed"] as const).map((k) => ({ name: LABEL[k], n: data.rows.filter((r) => r.status === k).length }))} />
        </Cell>
        <Cell span={4} title="Still due, by event" meta="rupees">
          <RankList rows={data.rows.filter((r) => r.status !== "paid")} by={(r) => (r.eventKind ? `${r.eventName} (${r.eventKind})` : r.eventName)} weight={(r) => r.amount} limit={5} format={rupees} empty="Nothing is due in this list." />
        </Cell>
        <Cell span={4} title="Collected, by event" meta="rupees">
          <RankList rows={data.rows.filter((r) => r.status === "paid")} by={(r) => (r.eventKind ? `${r.eventName} (${r.eventKind})` : r.eventName)} weight={(r) => r.amount} limit={5} format={rupees} empty="Nothing collected in this list yet." />
        </Cell>
      </Board>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <FilterBar
          storageKey="payments"
          placeholder="Search by registration ID, name, email or team…"
          sections={[{ param: "status", title: "Status", options: [{ value: "pending", label: "Pending" }, { value: "paid", label: "Paid" }, { value: "failed", label: "Failed" }] }, { param: "event", title: "Paid event", typeahead: true, options: data.events.map((e) => ({ value: e.id, label: e.kind ? `${e.name} (${e.kind})` : e.name })) }]}
          groups={[
            { value: "event", label: "Event" },
            { value: "status", label: "Status" },
            { value: "kind", label: "Solo or team" },
          ]}
        />
        <span className="adm-num ml-auto text-[13px] text-parchment/45">{num(data.rows.length)} shown</span>
      </div>

      {data.rows.length ? (
        <div className={`adm-panel overflow-x-auto transition-opacity ${filtering ? "opacity-60" : ""}`}>
          <table className="adm-table min-w-[920px]">
            <thead>
              <tr>
                {writable && (
                  <th className="w-10">
                    <CheckAll sel={sel} />
                  </th>
                )}
                <th>Pays with</th>
                <th>Payer</th>
                <th>For</th>
                <th className="r">Amount</th>
                <th>Status</th>
                <th className="r">Registered</th>
                {writable && <th />}
              </tr>
            </thead>
            <tbody>
              {grouped(data.rows, (r) => (
                <tr key={r.key} data-selected={sel.has(r.key)}>
                  {writable && (
                    <td>
                      <input type="checkbox" className="adm-check" aria-label={`Select ${r.payer}`} checked={sel.has(r.key)} onChange={() => sel.toggle(r.key)} />
                    </td>
                  )}
                  <td>{r.code ? <Copy text={r.code} /> : <span className="text-parchment/35">No ID</span>}</td>
                  <td>
                    <div className="font-medium text-parchment">{r.payer}</div>
                    <div className="text-[12px] text-parchment/50">
                      {r.email}
                      {r.phone && ` · ${r.phone}`}
                    </div>
                  </td>
                  <td>
                    <div className="text-parchment/80">{r.eventName}</div>
                    {r.eventKind && <div className="text-[12px] text-parchment/45">{r.eventKind}</div>}
                    {r.kind === "team" ? (
                      <button type="button" className="text-[12px] text-parchment/50 hover:text-[#ffd875]" onClick={() => setTeam(r.id)}>
                        Team {r.team} · <span className="adm-num">{r.members}</span> member{r.members === 1 ? "" : "s"}
                        {r.members < r.min && <span className="text-[#e6c06a]"> · needs {r.min - r.members} more</span>}
                      </button>
                    ) : (
                      <div className="text-[12px] text-parchment/45">Solo</div>
                    )}
                  </td>
                  <td className="r adm-num text-parchment">{rupees(r.amount)}</td>
                  <td>
                    <Badge tone={TONE[r.status]}>{LABEL[r.status]}</Badge>
                  </td>
                  <td className="r whitespace-nowrap text-[12.5px] text-parchment/50">{fmtDate(r.createdAt)}</td>
                  {writable && (
                    <td className="r whitespace-nowrap">
                      {r.status === "paid" ? (
                        <Button size="sm" variant="ghost" disabled={pending} onClick={() => mark([r], "pending")}>
                          Undo
                        </Button>
                      ) : (
                        <Button size="sm" disabled={pending || (r.kind === "team" && r.members < r.min)} title={r.kind === "team" && r.members < r.min ? "Team is below the minimum size" : undefined} onClick={() => mark([r], "paid")}>
                          Mark paid
                        </Button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="Nothing here">No payments match. Paid events show up here as soon as someone registers.</Empty>
      )}

      {picked.length > 0 && (
        <div className="adm-bulk">
          <span className="adm-num text-[13px] text-parchment/80">
            {picked.length} selected · {rupees(picked.reduce((n, r) => n + r.amount, 0))}
          </span>
          <Button size="sm" variant="primary" disabled={pending} onClick={() => mark(picked, "paid")}>
            Mark paid
          </Button>
          <Button size="sm" disabled={pending} onClick={() => mark(picked, "pending")}>
            Mark pending
          </Button>
          <Button size="sm" disabled={pending} onClick={() => mark(picked.filter((r) => r.kind === "team"), "failed")}>
            Mark failed
          </Button>
          <Button size="sm" variant="ghost" onClick={sel.clear}>
            Clear
          </Button>
        </div>
      )}

      <Modal
        open={Boolean(paste)}
        onClose={() => setPaste(null)}
        eyebrow="Payments"
        title={paste?.outcomes ? "Done" : "Paste paid registration IDs"}
        footer={
          paste?.outcomes ? (
            <Button variant="primary" onClick={() => setPaste(null)}>
              Close
            </Button>
          ) : (
            <>
              <Button variant="ghost" onClick={() => setPaste(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={pending || !paste?.text.trim()}
                onClick={() => run(() => confirmPaidCodes(paste!.text), { success: (r) => `${r.paid} marked paid`, onOk: (r) => setPaste({ text: "", outcomes: r.outcomes }) })}
              >
                {pending ? "Checking…" : "Confirm these"}
              </Button>
            </>
          )
        }
      >
        {paste?.outcomes ? (
          <ul className="divide-y divide-[var(--a-line)]">
            {paste.outcomes.map((o) => (
              <li key={o.code} className="flex items-center justify-between gap-4 py-2.5">
                <div className="min-w-0">
                  <span className="adm-code text-gold">{o.code}</span>
                  {o.who && (
                    <span className="ml-3 text-[13px] text-parchment/65">
                      {o.who} · {o.event}
                    </span>
                  )}
                </div>
                <Badge tone={o.result === "paid" ? "ok" : o.result === "already paid" ? "info" : "bad"}>{o.result}</Badge>
              </li>
            ))}
          </ul>
        ) : (
          <>
            <p className="mb-3 text-[13.5px] leading-relaxed text-parchment/60">
              Paste anything containing the IDs (a column from a spreadsheet, a message, a report). Every <span className="adm-code text-gold">REG-…</span> found is matched to its solo entry or its team and marked paid. You&apos;ll see what happened to each one.
            </p>
            <textarea className="adm-input adm-code" rows={9} autoFocus placeholder={"REG-AB12CD34\nREG-EF56GH78"} value={paste?.text ?? ""} onChange={(e) => setPaste({ text: e.target.value, outcomes: null })} />
          </>
        )}
      </Modal>

      <TeamDrawer id={team} onClose={() => setTeam(null)} perms={{ manage: false, pay: writable, mail: false }} />
    </>
  );
}
