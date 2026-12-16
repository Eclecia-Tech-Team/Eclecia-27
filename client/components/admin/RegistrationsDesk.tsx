"use client";

import { Fragment, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { EntriesData, EntryRow, EventOption, RegistrationRow } from "@/lib/admin/queries";
import type { TeamRow } from "@/lib/admin/teams";
import type { TeamMember } from "@/lib/admin/teams";
import { bulkVerify, updateRegistration } from "@/lib/admin/actions/registrations";
import { Board, Reading, Readings } from "./board";
import { FilterBar, useGrouped } from "./FilterBar";
import { PersonDrawer } from "./PersonDrawer";
import { TeamDrawer } from "./TeamDrawer";
import { Badge, Button, CheckAll, Copy, Drawer, Empty, Pager, Segmented, Switch, Tag, fmtDate, num, pct, rupees, useAction, useQueryState, useSelection } from "./ui";
import { useAdminHref } from "./base";

type Perms = { manage: boolean; verify: boolean; checkin: boolean; editPeople: boolean; mail: boolean };

const COLS = 7;
const keyOf = (r: EntryRow) => (r.kind === "solo" ? r.reg.id : `team:${r.team.id}`);
const eventOf = (r: EntryRow) => {
  const e = r.kind === "solo" ? { name: r.reg.eventName, kind: r.reg.eventKind } : { name: r.team.eventName, kind: r.team.eventKind };
  return e.kind ? `${e.name} (${e.kind})` : e.name;
};
const teamConfirmed = (t: TeamRow) => t.size > 0 && t.verified >= t.size;

/**
 * Registrations as people think of them: one row per solo entry, one row per
 * team. Open a team to see its members right there in the list.
 */
type Kind = "solo" | "team";

/** Excel and CSV downloads for whatever the list is showing right now (tab switches included). */
export function ExportLinks({ base, fallbackKind }: { base: string; fallbackKind: Kind }) {
  const params = useSearchParams();
  const qs = new URLSearchParams();
  for (const k of ["event", "status", "q", "ref"]) if (params.get(k)) qs.set(k, params.get(k)!);
  qs.set("kind", params.get("kind") === "team" ? "team" : params.get("kind") === "solo" ? "solo" : fallbackKind);
  return (
    <>
      <a className="adm-btn" href={`${base}?format=xlsx&${qs}`}>
        Excel
      </a>
      <a className="adm-btn" href={`${base}?format=csv&${qs}`}>
        CSV
      </a>
    </>
  );
}

export function RegistrationsDesk({ data: byKind, tab: serverTab, filtered, tabs, events: eventsByKind, perms, initialPerson, initialTeam }: { data: Partial<Record<Kind, EntriesData>>; tab: Kind; filtered: boolean; tabs: Kind[]; events: Record<Kind, EventOption[]>; perms: Perms; initialPerson: string; initialTeam: string }) {
  const ah = useAdminHref();
  const router = useRouter();
  const { get, set, pending: filtering } = useQueryState();
  // The tab follows the address, so Back and shared links still work; the data for both is already here.
  const urlKind = get("kind") === "team" ? "team" : get("kind") === "solo" ? "solo" : tabs.length === 1 ? tabs[0] : "solo";
  const tab: Kind = tabs.includes(urlKind) && byKind[urlKind] ? urlKind : serverTab;
  const data = byKind[tab]!;
  const events = eventsByKind[tab];
  const switchTab = (v: Kind) => {
    // The server's tab was loaded with filters the address is about to drop: ask the server again.
    if (v === serverTab && filtered) return set({ kind: v === "team" ? "team" : null, event: null, status: null, page: null, group: null });
    const next = new URLSearchParams(window.location.search);
    for (const k of ["event", "status", "page", "group", "kind"]) next.delete(k);
    if (v === "team") next.set("kind", "team");
    else if (tabs.length > 1) next.set("kind", "solo");
    const qs = next.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  };
  const { run, pending } = useAction();
  const [person, setPerson] = useState<string | null>(initialPerson || null);
  const [team, setTeam] = useState<string | null>(initialTeam || null);
  // Teams start closed; click one to show its members.
  const [open, setOpen] = useState<Set<string>>(new Set());
  // On a phone the table slides sideways, so a team's members open in a
  // panel of their own instead of inside the table.
  const [sheet, setSheet] = useState<string | null>(null);
  // The last team shown stays in the panel while it slides out.
  const [sheetTeam, setSheetTeam] = useState<string | null>(null);
  const toggle = (id: string) => {
    if (window.matchMedia("(max-width: 767px)").matches) {
      setSheetTeam(id);
      return setSheet(id);
    }
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  };
  const sel = useSelection(data.rows.map(keyOf));
  const grouped = useGrouped<EntryRow>(get("group") === "event" ? eventOf : null, COLS);
  const s = data.stats;

  const selectedSolos = sel.selected.filter((k) => !k.startsWith("team:"));
  const mailSelected = () => {
    const to = sel.selected.map((k) => (k.startsWith("team:") ? k : `reg:${k}`));
    router.push(`${ah()}/mail?to=${to.join(",")}`);
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {tabs.length > 1 && (
        <Segmented
          label="Entries"
          value={tab}
          onChange={(v) => {
            sel.clear();
            setOpen(new Set());
            switchTab(v === "team" ? "team" : "solo");
          }}
          options={[
            { value: "solo", label: "Solo events" },
            { value: "team", label: "Team events" },
          ]}
        />
        )}
        <FilterBar
          key={tab}
          storageKey={`registrations-${tab}`}
          placeholder={tab === "team" ? "Search by team, member, email, phone or registration ID…" : "Search by name, email, phone or registration ID…"}
          sections={[
            {
              param: "status",
              title: "Status",
              options: [
                { value: "verified", label: "Confirmed" },
                { value: "unverified", label: "Not confirmed" },
              ],
            },
            { param: "event", title: "Event", typeahead: true, options: events.map((e) => ({ value: e.id, label: e.kind ? `${e.name} (${e.kind})` : e.name })) },
          ]}
          groups={[{ value: "event", label: "Event" }]}
        />
        {get("ref") && <RefTag code={get("ref")} />}
      </div>

      <Board>
        {tab === "solo" ? (
          <Readings>
            <Reading label="Solo entries" value={num(s.solo)} tone="gold" />
            <Reading label="Confirmed" value={num(s.confirmed)} note={pct(s.confirmed, s.solo)} />
            <Reading label="Checked in" value={num(s.checkedIn)} note="at the gate" />
            <Reading label="Via an ambassador" value={num(s.referred)} note={pct(s.referred, s.solo)} />
          </Readings>
        ) : (
          <Readings>
            <Reading label="Teams" value={num(s.teams)} note={`${num(s.members)} members`} tone="gold" />
            <Reading label="Confirmed" value={num(s.confirmed)} note={`${pct(s.confirmed, s.teams)} of teams`} />
            <Reading label="Checked in" value={num(s.checkedIn)} note="members at the gate" />
            <Reading label="Via an ambassador" value={num(s.referred)} note="teams" />
          </Readings>
        )}
      </Board>

      {data.rows.length ? (
        <div className={`adm-panel overflow-x-auto transition-opacity ${filtering ? "opacity-60" : ""}`}>
          <table className={`adm-table min-w-[960px]${tab === "team" ? " adm-teams" : ""}`}>
            <thead>
              <tr>
                <th className="w-10">
                  <CheckAll sel={sel} />
                </th>
                <th>{tab === "team" ? "Team and members" : "Participant"}</th>
                <th>Event</th>
                <th>Contact</th>
                <th>Confirmed</th>
                <th>Checked in</th>
                <th className="r">Registered</th>
              </tr>
            </thead>
            <tbody>
              {grouped(data.rows, (r) =>
                r.kind === "solo" ? (
                  <SoloRow key={keyOf(r)} r={r.reg} sel={sel} perms={perms} busy={pending} run={run} onPerson={setPerson} />
                ) : (
                  <Fragment key={keyOf(r)}>
                    <TeamRowView t={r.team} sel={sel} expanded={open.has(r.team.id)} onToggle={() => toggle(r.team.id)} onDetails={() => setTeam(r.team.id)} />
                    {open.has(r.team.id) && <Members
                      team={r.team}
                      members={r.members}
                      perms={perms}
                      busy={pending}
                      onPerson={setPerson}
                      onCheckIn={(regId, v) => run(() => updateRegistration(regId, { checkedIn: v }), { success: v ? "Checked in" : "Check-in undone" })}
                    />}
                  </Fragment>
                ),
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title={tab === "team" ? "No teams match" : "No solo entries match"}>Try a different event, status or search.</Empty>
      )}
      <Pager page={data.page} pages={data.pages} total={data.total} noun={tab === "team" ? "team" : "entry"} />

      {sel.selected.length > 0 && (
        <div className="adm-bulk">
          <span className="adm-num text-[13px] text-parchment/80">{sel.selected.length} selected</span>
          {perms.verify && selectedSolos.length > 0 && (
            <>
              <Button size="sm" variant="primary" disabled={pending} onClick={() => run(() => bulkVerify(selectedSolos, true), { success: (r) => `${r.changed} confirmed`, onOk: sel.clear })}>
                Confirm
              </Button>
              <Button size="sm" disabled={pending} onClick={() => run(() => bulkVerify(selectedSolos, false), { success: (r) => `${r.changed} marked unconfirmed`, onOk: sel.clear })}>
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

      {(() => {
        const row = sheetTeam ? data.rows.find((r) => r.kind === "team" && r.team.id === sheetTeam) : undefined;
        const t = row?.kind === "team" ? row : null;
        return (
          <Drawer
            open={Boolean(sheet && t)}
            onClose={() => setSheet(null)}
            eyebrow={t ? (t.team.eventKind ? `${t.team.eventName} · ${t.team.eventKind}` : t.team.eventName) : undefined}
            title={t?.team.name || "Unnamed team"}
            footer={t && <Button onClick={() => { setSheet(null); setTeam(t.team.id); }}>Details</Button>}
          >
            {t && (
              <Crew
                team={t.team}
                members={t.members}
                perms={perms}
                busy={pending}
                onPerson={(id) => { setSheet(null); setPerson(id); }}
                onCheckIn={(regId, v) => run(() => updateRegistration(regId, { checkedIn: v }), { success: v ? "Checked in" : "Check-in undone" })}
              />
            )}
          </Drawer>
        );
      })()}

      <PersonDrawer id={person} onClose={() => setPerson(null)} perms={{ editPeople: perms.editPeople, manageRegs: perms.manage, verify: perms.verify, checkin: perms.checkin, mail: perms.mail }} onOpenTeam={(id) => { setPerson(null); setTeam(id); }} />
      <TeamDrawer id={team} onClose={() => setTeam(null)} perms={{ manage: perms.manage, pay: perms.verify, mail: perms.mail }} onOpenPerson={(id) => { setTeam(null); setPerson(id); }} />
    </>
  );
}

function RefTag({ code }: { code: string }) {
  const { set } = useQueryState();
  return (
    <button type="button" className="adm-tag" data-tone="gold" onClick={() => set({ ref: null })} title="Clear">
      via {code} ✕
    </button>
  );
}

type Sel = ReturnType<typeof useSelection>;
type Run = ReturnType<typeof useAction>["run"];

function SoloRow({ r, sel, perms, busy, run, onPerson }: { r: RegistrationRow; sel: Sel; perms: Perms; busy: boolean; run: Run; onPerson: (id: string) => void }) {
  return (
    <tr data-selected={sel.has(r.id)}>
      <td>
        <input type="checkbox" className="adm-check" aria-label={`Select ${r.participant.name}`} checked={sel.has(r.id)} onChange={() => sel.toggle(r.id)} />
      </td>
      <td>
        <button type="button" className="text-left font-medium text-parchment hover:text-[#ffd875]" onClick={() => onPerson(r.participant.id)}>
          {r.participant.name}
        </button>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-parchment/45">
          <span>Solo{r.paidEvent && <span className="adm-num"> · {rupees(r.fee)}</span>}</span>
          {r.code && <Copy text={r.code} />}
          {r.referredBy && <Tag tone="gold">via {r.referredBy}</Tag>}
        </div>
      </td>
      <td>
        <div className="text-parchment/80">{r.eventName}</div>
        {r.eventKind && <div className="text-[12px] text-parchment/45">{r.eventKind}</div>}
      </td>
      <td className="text-[12.5px] text-parchment/60">
        <div>{r.participant.email}</div>
        {r.participant.phone && <div className="adm-num">{r.participant.phone}</div>}
        {r.participant.college && <div className="text-parchment/38">{r.participant.college}</div>}
      </td>
      <td>
        <Switch
          checked={r.verified}
          disabled={!perms.verify || busy}
          label={`Confirmed: ${r.participant.name}`}
          onChange={(v) => run(() => updateRegistration(r.id, { verified: v }), { success: v ? "Confirmed" : "Marked unconfirmed" })}
        />
      </td>
      <td>
        <div className="flex items-center gap-2.5">
          <Switch
            checked={r.checkedIn}
            disabled={!perms.checkin || busy || (!r.verified && !r.checkedIn)}
            label={`Checked in: ${r.participant.name}`}
            onChange={(v) => run(() => updateRegistration(r.id, { checkedIn: v }), { success: v ? "Checked in" : "Check-in undone" })}
          />
          {r.checkedInAt && <span className="text-[12px] text-parchment/45">{fmtDate(r.checkedInAt)}</span>}
        </div>
      </td>
      <td className="r whitespace-nowrap text-[12.5px] text-parchment/50">{fmtDate(r.createdAt)}</td>
    </tr>
  );
}

function TeamRowView({ t, sel, expanded, onToggle, onDetails }: { t: TeamRow; sel: Sel; expanded: boolean; onToggle: () => void; onDetails: () => void }) {
  const k = `team:${t.id}`;
  const ok = teamConfirmed(t);
  return (
    <tr data-selected={sel.has(k)} data-open={expanded || undefined} className="adm-team-row adm-rowlink" onClick={onToggle} aria-expanded={expanded}>
      <td onClick={(e) => e.stopPropagation()}>
        <input type="checkbox" className="adm-check" aria-label={`Select ${t.name || t.code}`} checked={sel.has(k)} onChange={() => sel.toggle(k)} />
      </td>
      <td>
        <div className="flex items-center gap-2">
          <span className="adm-team-caret" aria-hidden>
            ›
          </span>
          <span className="font-display text-[17px] font-semibold text-parchment">{t.name || "Unnamed team"}</span>
          <button type="button" className="adm-link ml-1 text-[12px]" onClick={(e) => { e.stopPropagation(); onDetails(); }}>
            Details
          </button>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 pl-4 text-[12px] text-parchment/45" onClick={(e) => e.stopPropagation()}>
          <span className="adm-num">
            {t.size}/{t.max} members
          </span>
          <Copy text={t.code} />
          {t.size < t.min && <Badge tone="warn">Needs {t.min - t.size}</Badge>}
        </div>
      </td>
      <td>
        <div className="text-parchment/80">{t.eventName}</div>
        {t.eventKind && <div className="text-[12px] text-parchment/45">{t.eventKind}</div>}
      </td>
      <td />
      <td>
        {t.paid ? (
          <Badge tone={t.payment === "completed" ? "ok" : t.payment === "failed" ? "bad" : "warn"}>
            {t.payment === "completed" ? "Paid" : t.payment === "failed" ? "Payment failed" : "Unpaid"} · <span className="adm-num">{rupees(t.fee)}</span>
          </Badge>
        ) : (
          <Badge tone={ok ? "ok" : "warn"}>{ok ? "Confirmed" : "Not confirmed"}</Badge>
        )}
      </td>
      <td className="adm-num text-[12.5px] text-parchment/60">
        {t.checkedIn}/{t.size} in
      </td>
      <td className="r whitespace-nowrap text-[12.5px] text-parchment/50">{fmtDate(t.createdAt)}</td>
    </tr>
  );
}

type CrewProps = { team: TeamRow; members: TeamMember[]; perms: Perms; busy: boolean; onPerson: (id: string) => void; onCheckIn: (regId: string, v: boolean) => void };

function Members(props: CrewProps) {
  return (
    <tr className="adm-crew-row">
      <td colSpan={COLS}>
        <Crew {...props} />
      </td>
    </tr>
  );
}

/** A team's members: inside the table on wide screens, in a panel on phones. */
function Crew({ team, members, perms, busy, onPerson, onCheckIn }: CrewProps) {
  const confirmed = members.filter((m) => m.verified).length;
  const inside = members.filter((m) => m.checkedIn).length;
  return (
    <div className="adm-crew">
      <div className="adm-crew-head">
        <span>{members.length} {members.length === 1 ? "member" : "members"}</span>
        <i />
        <span>{confirmed} confirmed</span>
        <i />
        <span>{inside} checked in</span>
        {team.size < team.min && (
          <>
            <i />
            <span className="text-[var(--a-warn)]">needs {team.min - team.size} more to enter</span>
          </>
        )}
      </div>
      {members.length ? (
        <ol className="adm-crew-list">
          {members.map((m) => (
            <li key={m.regId} data-leader={m.isLeader || undefined}>
              <span className="adm-crew-mark" aria-hidden>
                {(m.name.trim()[0] ?? "?").toUpperCase()}
              </span>
              <div className="adm-crew-who">
                <span className="adm-crew-name">
                  <button type="button" onClick={() => onPerson(m.userId)}>
                    {m.name}
                  </button>
                  {m.isLeader && <em>Leader</em>}
                </span>
                <small>{m.college || "No college on file"}</small>
              </div>
              <div className="adm-crew-contact">
                <a href={`mailto:${m.email}`}>{m.email}</a>
                {m.phone ? <a href={`tel:${m.phone}`} className="adm-num">{m.phone}</a> : <small>No phone</small>}
              </div>
              <div className="adm-crew-id">{m.regCode ? <Copy text={m.regCode} /> : <small>No ID yet</small>}</div>
              <div className="adm-crew-state">
                <span data-ok={m.verified || undefined}>{m.verified ? "Confirmed" : "Not confirmed"}</span>
              </div>
              <label className="adm-crew-in">
                <Switch checked={m.checkedIn} disabled={!perms.checkin || busy || (!m.verified && !m.checkedIn)} label={`Checked in: ${m.name}`} onChange={(v) => onCheckIn(m.regId, v)} />
                <span>{m.checkedIn ? "In" : "Not in"}</span>
              </label>
            </li>
          ))}
        </ol>
      ) : (
        <p className="adm-crew-empty">Nobody in this team yet.</p>
      )}
    </div>
  );
}
