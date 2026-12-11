"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { EventOption, RegistrationRow } from "@/lib/admin/queries";
import type { TeamRow } from "@/lib/admin/teams";
import { bulkVerify, updateRegistration } from "@/lib/admin/actions/registrations";
import { Board, Cell, RankList, Reading, Readings, Split, tally } from "./board";
import { FilterBar, useGrouped } from "./FilterBar";
import { PersonDrawer } from "./PersonDrawer";
import { TeamDrawer } from "./TeamDrawer";
import { Badge, Button, CheckAll, Copy, Empty, Pager, Segmented, Switch, Tag, fmtDate, num, pct, rupees, useAction, useQueryState, useSelection } from "./ui";
import { ap } from "@/lib/admin/path";

type Part = { name: string; n: number };
type Data = { total: number; verified: number; checkedIn: number; page: number; pages: number; rows: RegistrationRow[]; breakdown: { solo: number; team: number; referred: number; today: number; people: number; events: Part[]; colleges: Part[] } };
type Perms = { manage: boolean; verify: boolean; checkin: boolean; editPeople: boolean; mail: boolean };

export function RegistrationsDesk({ data, teams, events, perms, initialPerson, initialTeam }: { data: Data | null; teams: TeamRow[] | null; events: EventOption[]; perms: Perms; initialPerson: string; initialTeam: string }) {
  const router = useRouter();
  const { get, set, pending: filtering } = useQueryState();
  const { run, pending } = useAction();
  const [person, setPerson] = useState<string | null>(initialPerson || null);
  const [team, setTeam] = useState<string | null>(initialTeam || null);
  const view = teams ? "teams" : "list";
  const sel = useSelection(data ? data.rows.map((r) => r.id) : teams ? teams.map((t) => t.id) : []);

  const PEOPLE: Record<string, (r: RegistrationRow) => string> = {
    event: (r) => (r.eventKind ? `${r.eventName} (${r.eventKind})` : r.eventName),
    college: (r) => r.participant.college || "No college on file",
    entry: (r) => (r.team ? r.team.name || r.team.code : "Solo"),
    confirmed: (r) => (r.verified ? "Confirmed" : "Not confirmed"),
    ref: (r) => r.referredBy || "No ambassador",
  };
  const TEAMS: Record<string, (t: TeamRow) => string> = {
    event: (t) => (t.eventKind ? `${t.eventName} (${t.eventKind})` : t.eventName),
    payment: (t) => (!t.paid ? "Free event" : t.payment === "completed" ? "Paid" : t.payment === "failed" ? "Payment failed" : "Payment pending"),
  };
  const members = (teams ?? []).reduce((n, t) => n + t.size, 0);
  const groupedPeople = useGrouped<RegistrationRow>(PEOPLE[get("group")], 7);
  const groupedTeams = useGrouped<TeamRow>(TEAMS[get("group")], 7);

  const mailSelected = () => {
    const to = view === "teams" ? sel.selected.map((id) => `team:${id}`) : sel.selected.map((id) => `reg:${id}`);
    router.push(ap(`/admin/mail?to=${to.join(",")}`));
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented
          label="View"
          value={view}
          onChange={(v) => set({ view: v === "teams" ? "teams" : null, status: null, kind: null, state: null, q: null, qin: null, group: null })}
          options={[
            { value: "list", label: "People" },
            { value: "teams", label: "Teams" },
          ]}
        />
        {view === "list" ? (
          <FilterBar
            key="people"
            storageKey="registrations"
            placeholder="Search registrations…"
            fields={[
              { id: "", label: "Anything" },
              { id: "name", label: "Name" },
              { id: "email", label: "Email" },
              { id: "phone", label: "Phone" },
              { id: "college", label: "College" },
              { id: "regid", label: "Registration ID" },
              { id: "team", label: "Team" },
            ]}
            sections={[
              {
                param: "status",
                title: "Status",
                options: [
                  { value: "unverified", label: "Not confirmed" },
                  { value: "verified", label: "Confirmed" },
                  { value: "checked-in", label: "Checked in" },
                  { value: "not-checked-in", label: "Not checked in" },
                  { value: "referred", label: "Came via an ambassador" },
                ],
              },
              { param: "kind", title: "Entry", options: [{ value: "solo", label: "Solo" }, { value: "team", label: "In a team" }] },
              { param: "event", title: "Event", typeahead: true, options: events.map((e) => ({ value: e.id, label: e.kind ? `${e.name} (${e.kind})` : e.name })) },
            ]}
            groups={[
              { value: "event", label: "Event" },
              { value: "college", label: "College" },
              { value: "entry", label: "Team" },
              { value: "confirmed", label: "Confirmed or not" },
              { value: "ref", label: "Ambassador" },
            ]}
          />
        ) : (
          <FilterBar
            key="teams"
            storageKey="teams"
            placeholder="Search teams by name, code or leader…"
            sections={[
              {
                param: "state",
                title: "Team",
                options: [
                  { value: "incomplete", label: "Below minimum size" },
                  { value: "complete", label: "Complete" },
                  { value: "pending", label: "Payment pending" },
                  { value: "completed", label: "Paid" },
                  { value: "failed", label: "Payment failed" },
                ],
              },
              { param: "event", title: "Event", typeahead: true, options: events.map((e) => ({ value: e.id, label: e.kind ? `${e.name} (${e.kind})` : e.name })) },
            ]}
            groups={[
              { value: "event", label: "Event" },
              { value: "payment", label: "Payment" },
            ]}
          />
        )}
        {get("ref") && (
          <button type="button" className="adm-tag" data-tone="gold" onClick={() => set({ ref: null })} title="Clear">
            via {get("ref")} ✕
          </button>
        )}
      </div>

      {data && (
        <>
          <Board>
            <Readings>
              <Reading label="Entries matching" value={num(data.total)} note={`${num(data.breakdown.people)} people`} tone="gold" />
              <Reading label="Confirmed" value={num(data.verified)} note={pct(data.verified, data.total)} />
              <Reading label="Not confirmed" value={num(data.total - data.verified)} note="payment or team pending" />
              <Reading label="Checked in" value={num(data.checkedIn)} note={`${pct(data.checkedIn, data.verified)} of confirmed`} />
              <Reading label="Solo entries" value={num(data.breakdown.solo)} note={pct(data.breakdown.solo, data.total)} />
              <Reading label="In a team" value={num(data.breakdown.team)} note={pct(data.breakdown.team, data.total)} />
              <Reading label="Via an ambassador" value={num(data.breakdown.referred)} note={pct(data.breakdown.referred, data.total)} />
              <Reading label="Came in today" value={num(data.breakdown.today)} note="India time" />
            </Readings>
            <Cell span={4} title="Where they stand" meta={`${num(data.total)} entries`}>
              <Split
                parts={[
                  { name: "Checked in", n: data.checkedIn },
                  { name: "Confirmed, not in yet", n: Math.max(0, data.verified - data.checkedIn) },
                  { name: "Not confirmed", n: data.total - data.verified },
                ]}
              />
            </Cell>
            <Cell span={4} title="Events in this list" meta="by entries">
              <RankList rows={data.breakdown.events} by={(e) => e.name} weight={(e) => e.n} limit={5} empty="No entries match." />
            </Cell>
            <Cell span={4} title="Colleges in this list" meta="by entries">
              <RankList rows={data.breakdown.colleges} by={(e) => e.name} weight={(e) => e.n} limit={5} empty="No entries match." />
            </Cell>
          </Board>
          {data.rows.length ? (
            <div className={`adm-panel overflow-x-auto transition-opacity ${filtering ? "opacity-60" : ""}`}>
              <table className="adm-table min-w-[1020px]">
                <thead>
                  <tr>
                    <th className="w-10">
                      <CheckAll sel={sel} />
                    </th>
                    <th>Participant</th>
                    <th>Event</th>
                    <th>Entry</th>
                    <th>Confirmed</th>
                    <th>Checked in</th>
                    <th className="r">Registered</th>
                  </tr>
                </thead>
                <tbody>
                  {groupedPeople(data.rows, (r) => (
                    <tr key={r.id} data-selected={sel.has(r.id)}>
                      <td>
                        <input type="checkbox" className="adm-check" aria-label={`Select ${r.participant.name}`} checked={sel.has(r.id)} onChange={() => sel.toggle(r.id)} />
                      </td>
                      <td>
                        <button type="button" className="text-left font-medium text-parchment hover:text-[#ffd875]" onClick={() => setPerson(r.participant.id)}>
                          {r.participant.name}
                        </button>
                        <div className="text-[12px] text-parchment/50">
                          {r.participant.email}
                          {r.participant.phone && ` · ${r.participant.phone}`}
                        </div>
                        {r.participant.college && <div className="text-[12px] text-parchment/38">{r.participant.college}</div>}
                      </td>
                      <td>
                        <div className="text-parchment/80">{r.eventName}</div>
                        {r.eventKind && <div className="text-[12px] text-parchment/45">{r.eventKind}</div>}
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          {r.code && <Copy text={r.code} />}
                          {r.referredBy && <Tag tone="gold">via {r.referredBy}</Tag>}
                        </div>
                      </td>
                      <td>
                        {r.team ? (
                          <>
                            <button type="button" className="text-left text-parchment/85 hover:text-[#ffd875]" onClick={() => setTeam(r.team!.id)}>
                              {r.team.name || r.team.code}
                            </button>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-[12px] text-parchment/50">
                              <span className="adm-num">
                                {r.team.size} member{r.team.size === 1 ? "" : "s"}
                              </span>
                              {r.team.isLeader && <Tag tone="gold">Leader</Tag>}
                              {r.team.size < r.team.min && <Badge tone="warn">Needs {r.team.min - r.team.size}</Badge>}
                            </div>
                          </>
                        ) : (
                          <span className="text-parchment/45">Solo{r.paidEvent && <span className="adm-num"> · {rupees(r.fee)}</span>}</span>
                        )}
                      </td>
                      <td>
                        {r.team?.payment ? (
                          <button type="button" onClick={() => setTeam(r.team!.id)} title="Set from the team">
                            <Badge tone={r.verified ? "ok" : r.team.payment === "failed" ? "bad" : "warn"}>{r.verified ? "Team paid" : r.team.payment === "failed" ? "Payment failed" : "Team unpaid"}</Badge>
                          </button>
                        ) : (
                          <Switch
                            checked={r.verified}
                            disabled={!perms.verify || pending}
                            label={`Confirmed: ${r.participant.name}`}
                            onChange={(v) => run(() => updateRegistration(r.id, { verified: v }), { success: v ? "Confirmed" : "Marked unconfirmed" })}
                          />
                        )}
                      </td>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <Switch
                            checked={r.checkedIn}
                            disabled={!perms.checkin || pending || (!r.verified && !r.checkedIn)}
                            label={`Checked in: ${r.participant.name}`}
                            onChange={(v) => run(() => updateRegistration(r.id, { checkedIn: v }), { success: v ? "Checked in" : "Check-in undone" })}
                          />
                          {r.checkedInAt && <span className="text-[12px] text-parchment/45">{fmtDate(r.checkedInAt)}</span>}
                          {r.food > 0 && <span className="adm-num text-[12px] text-parchment/45">· {r.food} fed</span>}
                        </div>
                      </td>
                      <td className="r whitespace-nowrap text-[12.5px] text-parchment/50">{fmtDate(r.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="No registrations match">Try a different event, status or search.</Empty>
          )}
          <Pager page={data.page} pages={data.pages} total={data.total} noun="registration" />
        </>
      )}

      {teams && (
        <>
          <Board>
            <Readings>
              <Reading label="Teams" value={num(teams.length)} note={`${num(new Set(teams.map((t) => t.eventId)).size)} events`} tone="gold" />
              <Reading label="Members" value={num(members)} note={teams.length ? `${(members / teams.length).toFixed(1)} per team` : "no teams"} />
              <Reading label="Below minimum size" value={num(teams.filter((t) => t.size < t.min).length)} note="cannot be confirmed yet" />
              <Reading label="Full" value={num(teams.filter((t) => t.size >= t.max).length)} note="at maximum size" />
              <Reading label="Awaiting payment" value={num(teams.filter((t) => t.paid && t.payment !== "completed").length)} note={rupees(teams.filter((t) => t.paid && t.payment !== "completed").reduce((n, t) => n + t.fee, 0))} />
              <Reading label="Paid" value={num(teams.filter((t) => t.payment === "completed").length)} note={rupees(teams.filter((t) => t.payment === "completed").reduce((n, t) => n + t.fee, 0))} />
              <Reading label="Members confirmed" value={num(teams.reduce((n, t) => n + t.verified, 0))} note={pct(teams.reduce((n, t) => n + t.verified, 0), members)} />
              <Reading label="Members checked in" value={num(teams.reduce((n, t) => n + t.checkedIn, 0))} note="at the gate" />
            </Readings>
            <Cell span={4} title="Payment" meta={`${num(teams.length)} teams`}>
              <Split parts={tally(teams, (t) => (!t.paid ? "Free event" : t.payment === "completed" ? "Paid" : t.payment === "failed" ? "Payment failed" : "Payment pending"))} />
            </Cell>
            <Cell span={4} title="Teams by event">
              <RankList rows={teams} by={(t) => (t.eventKind ? `${t.eventName} (${t.eventKind})` : t.eventName)} limit={5} empty="No teams match." />
            </Cell>
            <Cell span={4} title="Team size" meta="members per team">
              <Split parts={tally(teams, (t) => `${t.size} member${t.size === 1 ? "" : "s"}`).sort((a, b) => parseInt(a.name) - parseInt(b.name))} />
            </Cell>
          </Board>
          {teams.length ? (
            <div className={`adm-panel overflow-x-auto transition-opacity ${filtering ? "opacity-60" : ""}`}>
              <table className="adm-table min-w-[900px]">
                <thead>
                  <tr>
                    <th className="w-10">
                      <CheckAll sel={sel} />
                    </th>
                    <th>Team</th>
                    <th>Event</th>
                    <th>Leader</th>
                    <th>Members</th>
                    <th>Payment</th>
                    <th className="r">Created</th>
                  </tr>
                </thead>
                <tbody>
                  {groupedTeams(teams, (t) => (
                    <tr key={t.id} data-selected={sel.has(t.id)} className="adm-rowlink" onClick={() => setTeam(t.id)}>
                      <td onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" className="adm-check" aria-label={`Select ${t.name || t.code}`} checked={sel.has(t.id)} onChange={() => sel.toggle(t.id)} />
                      </td>
                      <td>
                        <div className="font-medium text-parchment">{t.name || "Unnamed team"}</div>
                        <div onClick={(e) => e.stopPropagation()}>
                          <Copy text={t.code} />
                        </div>
                      </td>
                      <td className="text-parchment/75">
                        {t.eventName}
                        {t.eventKind && <div className="text-[12px] text-parchment/45">{t.eventKind}</div>}
                      </td>
                      <td>
                        <div className="text-parchment/85">{t.leader}</div>
                        <div className="text-[12px] text-parchment/45">{t.leaderEmail}</div>
                      </td>
                      <td>
                        <span className="adm-num text-parchment/85">
                          {t.size}/{t.max}
                        </span>
                        {t.size < t.min && (
                          <span className="ml-3">
                            <Badge tone="warn">Needs {t.min - t.size}</Badge>
                          </span>
                        )}
                        {t.checkedIn > 0 && <span className="adm-num ml-3 text-[12px] text-parchment/45">{t.checkedIn} in</span>}
                      </td>
                      <td>
                        {t.paid ? (
                          <Badge tone={t.payment === "completed" ? "ok" : t.payment === "failed" ? "bad" : "warn"}>
                            {t.payment === "completed" ? "Paid" : t.payment === "failed" ? "Failed" : "Pending"} · <span className="adm-num">{rupees(t.fee)}</span>
                          </Badge>
                        ) : (
                          <span className="text-parchment/40">Free</span>
                        )}
                      </td>
                      <td className="r whitespace-nowrap text-[12.5px] text-parchment/50">{fmtDate(t.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="No teams match">Teams appear here once someone creates one from a team event&apos;s page.</Empty>
          )}
        </>
      )}

      {sel.selected.length > 0 && (
        <div className="adm-bulk">
          <span className="adm-num text-[13px] text-parchment/80">{sel.selected.length} selected</span>
          {view === "list" && perms.verify && (
            <>
              <Button size="sm" variant="primary" disabled={pending} onClick={() => run(() => bulkVerify(sel.selected, true), { success: (r) => `${r.changed} confirmed${r.skipped ? `, ${r.skipped} paid-team members skipped` : ""}`, onOk: sel.clear })}>
                Confirm
              </Button>
              <Button size="sm" disabled={pending} onClick={() => run(() => bulkVerify(sel.selected, false), { success: (r) => `${r.changed} marked unconfirmed`, onOk: sel.clear })}>
                Unconfirm
              </Button>
            </>
          )}
          {perms.mail && (
            <Button size="sm" onClick={mailSelected}>
              Email them
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={sel.clear}>
            Clear
          </Button>
        </div>
      )}

      <PersonDrawer id={person} onClose={() => setPerson(null)} perms={{ editPeople: perms.editPeople, manageRegs: perms.manage, verify: perms.verify, checkin: perms.checkin, mail: perms.mail }} onOpenTeam={(id) => { setPerson(null); setTeam(id); }} />
      <TeamDrawer id={team} onClose={() => setTeam(null)} perms={{ manage: perms.manage, pay: perms.verify, mail: perms.mail }} onOpenPerson={(id) => { setTeam(null); setPerson(id); }} />
    </>
  );
}
