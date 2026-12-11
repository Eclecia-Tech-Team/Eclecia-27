"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ParticipantRow } from "@/lib/admin/queries";
import { Board, Cell, RankList, Reading, Readings, Split } from "./board";
import { FilterBar, useGrouped } from "./FilterBar";
import { PersonDrawer, type PersonPerms } from "./PersonDrawer";
import { TeamDrawer } from "./TeamDrawer";
import { Badge, Button, CheckAll, Empty, Initial, Pager, SortTh, fmtDay, num, pct, useQueryState, useSelection, useSort } from "./ui";
import { ap } from "@/lib/admin/path";

type Data = { total: number; page: number; pages: number; rows: ParticipantRow[] };
type Totals = { total: number; complete: number; unverified: number; google: number; thisWeek: number; registered: number; days: number[]; collegeCount: number; colleges: { name: string; n: number }[]; streams: { name: string; n: number }[] };

export function ParticipantsDesk({ data, totals, perms, initialPerson }: { data: Data; totals: Totals; perms: PersonPerms; initialPerson: string }) {
  const router = useRouter();
  const { get, pending: filtering } = useQueryState();
  const [person, setPerson] = useState<string | null>(initialPerson || null);
  const [team, setTeam] = useState<string | null>(null);
  const { sorted, sort, toggle } = useSort<ParticipantRow>(data.rows, { key: "createdAt", dir: "desc" });
  const sel = useSelection(sorted.map((p) => p.id));
  const GROUPS: Record<string, (p: ParticipantRow) => string> = {
    college: (p) => p.college || "No college on file",
    profile: (p) => (p.isProfileComplete ? "Profile complete" : "Profile incomplete"),
    signin: (p) => (p.provider === "google" ? "Google sign-in" : "Email and password"),
    events: (p) => (p.events ? `${p.events} event${p.events === 1 ? "" : "s"}` : "Not registered for anything"),
  };
  const grouped = useGrouped<ParticipantRow>(GROUPS[get("group")], 7);

  return (
    <>
      <Board>
        <Readings>
          <Reading label="Accounts" value={num(totals.total)} note={`+${num(totals.thisWeek)} this week`} tone="gold" spark={totals.days} />
          <Reading label="Registered for an event" value={num(totals.registered)} note={pct(totals.registered, totals.total)} />
          <Reading label="Not registered" value={num(totals.total - totals.registered)} note="worth a reminder mail" />
          <Reading label="Profile complete" value={num(totals.complete)} note={pct(totals.complete, totals.total)} />
          <Reading label="Profile incomplete" value={num(totals.total - totals.complete)} note="cannot register yet" />
          <Reading label="Email not verified" value={num(totals.unverified)} note={pct(totals.unverified, totals.total)} />
          <Reading label="Google sign-in" value={num(totals.google)} note={pct(totals.google, totals.total)} />
          <Reading label="Colleges" value={num(totals.collegeCount)} note="as typed by people" />
        </Readings>
        <Cell span={4} title="Sign-up to registration" meta={`${num(totals.total)} accounts`}>
          <Split
            parts={[
              { name: "Registered for an event", n: totals.registered },
              { name: "Profile done, not registered", n: Math.max(0, totals.complete - totals.registered) },
              { name: "Profile incomplete", n: totals.total - totals.complete },
            ]}
          />
        </Cell>
        <Cell span={4} title="Colleges" meta="by accounts">
          <RankList rows={totals.colleges} by={(c) => c.name} weight={(c) => c.n} limit={5} empty="No colleges on file yet." />
        </Cell>
        <Cell span={4} title="Course or stream" meta="by accounts">
          <RankList rows={totals.streams} by={(c) => c.name} weight={(c) => c.n} limit={5} empty="Nobody has filled this in yet." />
        </Cell>
      </Board>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <FilterBar
          storageKey="participants"
          placeholder="Search accounts…"
          fields={[
            { id: "", label: "Anything" },
            { id: "name", label: "Name" },
            { id: "email", label: "Email" },
            { id: "phone", label: "Phone" },
            { id: "college", label: "College" },
          ]}
          sections={[
            {
              param: "filter",
              title: "Accounts",
              options: [
                { value: "complete", label: "Profile complete" },
                { value: "incomplete", label: "Profile incomplete" },
                { value: "unregistered", label: "Not registered for anything" },
                { value: "unverified", label: "Email not verified" },
                { value: "google", label: "Google sign-in" },
              ],
            },
          ]}
          groups={[
            { value: "college", label: "College" },
            { value: "profile", label: "Profile" },
            { value: "signin", label: "Sign-in" },
            { value: "events", label: "Events registered" },
          ]}
        />
      </div>

      {sorted.length ? (
        <div className={`adm-panel overflow-x-auto transition-opacity ${filtering ? "opacity-60" : ""}`}>
          <table className="adm-table min-w-[900px]">
            <thead>
              <tr>
                <th className="w-10">
                  <CheckAll sel={sel} />
                </th>
                <SortTh<ParticipantRow> k="fullName" sort={sort} toggle={toggle}>Name</SortTh>
                <SortTh<ParticipantRow> k="email" sort={sort} toggle={toggle}>Contact</SortTh>
                <SortTh<ParticipantRow> k="college" sort={sort} toggle={toggle}>College</SortTh>
                <SortTh<ParticipantRow> k="isProfileComplete" sort={sort} toggle={toggle}>Profile</SortTh>
                <SortTh<ParticipantRow> k="events" sort={sort} toggle={toggle} className="r">Events</SortTh>
                <SortTh<ParticipantRow> k="createdAt" sort={sort} toggle={toggle} className="r">Joined</SortTh>
              </tr>
            </thead>
            <tbody>
              {grouped(sorted, (p) => (
                <tr key={p.id} data-selected={sel.has(p.id)} className="adm-rowlink" onClick={() => setPerson(p.id)}>
                  <td onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" className="adm-check" aria-label={`Select ${p.fullName || p.username}`} checked={sel.has(p.id)} onChange={() => sel.toggle(p.id)} />
                  </td>
                  <td>
                    <div className="flex items-center gap-3">
                      <Initial name={p.fullName || p.username} size={30} />
                      <div className="min-w-0">
                        <div className="truncate font-medium text-parchment">{p.fullName || <span className="text-parchment/40">No name yet</span>}</div>
                        <div className="adm-code truncate !text-[11.5px] text-parchment/45">@{p.username}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="text-parchment/80">{p.email}</div>
                    <div className="adm-num text-[12px] text-parchment/45">{p.phoneNumber}</div>
                  </td>
                  <td>
                    <div className="max-w-[240px] truncate text-parchment/75">{p.college}</div>
                    <div className="text-[12px] text-parchment/45">{p.stream}</div>
                  </td>
                  <td>
                    <div className="flex flex-col gap-0.5">
                      <Badge tone={p.isProfileComplete ? "ok" : "warn"}>{p.isProfileComplete ? "Complete" : "Incomplete"}</Badge>
                      {!p.verified && <Badge tone="bad">Email unverified</Badge>}
                    </div>
                  </td>
                  <td className="r adm-num">{p.events ? <span className="text-parchment">{p.events}</span> : <span className="text-parchment/30">0</span>}</td>
                  <td className="r whitespace-nowrap text-[12.5px] text-parchment/50">{fmtDay(p.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="Nobody matches">Try a different search or filter.</Empty>
      )}
      <Pager page={data.page} pages={data.pages} total={data.total} noun="account" />

      {sel.selected.length > 0 && (
        <div className="adm-bulk">
          <span className="adm-num text-[13px] text-parchment/80">{sel.selected.length} selected</span>
          {perms.mail && (
            <Button size="sm" variant="primary" onClick={() => router.push(ap(`/admin/mail?to=${sel.selected.map((id) => `person:${id}`).join(",")}`))}>
              Email them
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={sel.clear}>
            Clear
          </Button>
        </div>
      )}

      <PersonDrawer id={person} onClose={() => setPerson(null)} perms={perms} onOpenTeam={(id) => { setPerson(null); setTeam(id); }} />
      <TeamDrawer id={team} onClose={() => setTeam(null)} perms={{ manage: perms.manageRegs, pay: perms.verify, mail: perms.mail }} onOpenPerson={(id) => { setTeam(null); setPerson(id); }} />
    </>
  );
}
