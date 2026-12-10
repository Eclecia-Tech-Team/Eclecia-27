"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { EventRow } from "@/lib/admin/queries";
import { bulkSetOpen, duplicateEvent, setEventOpen } from "@/lib/admin/actions/events";
import { Badge, Button, CheckAll, Meter, SortTh, Stat, StatStrip, Switch, num, rupees, useAction, useSelection, useSort } from "./ui";

export function EventsTable({ events, writable }: { events: EventRow[]; writable: boolean }) {
  const router = useRouter();
  const { run, pending } = useAction();
  const [q, setQ] = useState("");
  const [world, setWorld] = useState("");
  const [state, setState] = useState("");
  const worlds = useMemo(() => Array.from(new Set(events.map((e) => e.category))).sort(), [events]);

  const filtered = useMemo(
    () =>
      events.filter(
        (e) =>
          (!world || e.category === world) &&
          (!q || `${e.name} ${e.slug} ${e.kind} ${e.venue}`.toLowerCase().includes(q.toLowerCase())) &&
          (state === "open" ? e.isActive : state === "closed" ? !e.isActive : state === "paid" ? e.isPaidEvent : state === "team" ? e.isTeamEvent : state === "norules" ? e.rules === 0 : state === "unscheduled" ? !e.when : true),
      ),
    [events, q, world, state],
  );
  const { sorted, sort, toggle } = useSort<EventRow>(filtered, { key: "name" });
  const sel = useSelection(sorted.map((e) => e.id));

  return (
    <>
      <StatStrip className="mb-6">
        <Stat label="Events" value={num(events.length)} sub={`${events.filter((e) => e.isActive).length} open`} />
        <Stat label="Registrations" value={num(events.reduce((n, e) => n + e.registrations, 0))} />
        <Stat label="Team events" value={num(events.filter((e) => e.isTeamEvent).length)} sub={`${num(events.reduce((n, e) => n + e.teams, 0))} teams`} />
        <Stat label="Paid" value={num(events.filter((e) => e.isPaidEvent).length)} />
        <Stat label="Unscheduled" value={num(events.filter((e) => !e.when).length)} sub={`${events.filter((e) => e.rules === 0).length} without rules`} />
      </StatStrip>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input type="search" className="adm-input sm:max-w-xs" placeholder="Search events" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="adm-input sm:max-w-[11rem]" value={world} onChange={(e) => setWorld(e.target.value)} aria-label="World">
          <option value="">All worlds</option>
          {worlds.map((w) => (
            <option key={w}>{w}</option>
          ))}
        </select>
        <select className="adm-input sm:max-w-[12rem]" value={state} onChange={(e) => setState(e.target.value)} aria-label="Show">
          <option value="">Everything</option>
          <option value="open">Open</option>
          <option value="closed">Closed</option>
          <option value="paid">Paid</option>
          <option value="team">Team events</option>
          <option value="unscheduled">Not scheduled</option>
          <option value="norules">No rules yet</option>
        </select>
        <span className="adm-num ml-auto text-[13px] text-parchment/45">
          {sorted.length} of {events.length}
        </span>
      </div>

      <div className="adm-panel overflow-x-auto">
        <table className="adm-table min-w-[940px]">
          <thead>
            <tr>
              {writable && (
                <th className="w-10">
                  <CheckAll sel={sel} />
                </th>
              )}
              <SortTh<EventRow> k="name" sort={sort} toggle={toggle}>Event</SortTh>
              <SortTh<EventRow> k="category" sort={sort} toggle={toggle}>World</SortTh>
              <SortTh<EventRow> k="when" sort={sort} toggle={toggle}>When</SortTh>
              <SortTh<EventRow> k="fees" sort={sort} toggle={toggle} className="r">Entry</SortTh>
              <SortTh<EventRow> k="registrations" sort={sort} toggle={toggle} className="w-[190px]">Registered</SortTh>
              <SortTh<EventRow> k="rules" sort={sort} toggle={toggle} className="r">Rules</SortTh>
              <SortTh<EventRow> k="isActive" sort={sort} toggle={toggle}>Open</SortTh>
              {writable && <th />}
            </tr>
          </thead>
          <tbody>
            {sorted.map((e) => (
              <tr key={e.id} data-selected={sel.has(e.id)}>
                {writable && (
                  <td>
                    <input type="checkbox" className="adm-check" aria-label={`Select ${e.name}`} checked={sel.has(e.id)} onChange={() => sel.toggle(e.id)} />
                  </td>
                )}
                <td>
                  <Link href={`/admin/events/${e.id}`} className="font-medium text-parchment hover:text-[#ffd875]">
                    {e.name}
                  </Link>
                  <div className="text-[12px] text-parchment/45">
                    {e.kind || `/${e.slug}`} · {e.isTeamEvent ? "Team" : "Solo"}
                  </div>
                </td>
                <td className="text-parchment/70">{e.category}</td>
                <td>
                  {e.whenLabel ? (
                    <>
                      <div className="text-parchment/80">{e.whenLabel}</div>
                      {e.venue && <div className="text-[12px] text-parchment/45">{e.venue}</div>}
                    </>
                  ) : (
                    <Badge tone="warn">Not scheduled</Badge>
                  )}
                </td>
                <td className="r adm-num text-parchment/75">{e.isPaidEvent ? rupees(e.fees) : "Free"}</td>
                <td>
                  <Link href={`/admin/registrations?event=${e.id}`} className="group block">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="adm-num text-parchment group-hover:text-[#ffd875]">{num(e.registrations)}</span>
                      <span className="adm-num text-[12px] text-parchment/45">
                        {e.cap ? `${e.entries}/${e.cap} ${e.isTeamEvent ? "teams" : "seats"}` : e.isTeamEvent ? `${e.teams} teams` : ""}
                      </span>
                    </div>
                    {e.cap ? <div className="mt-1.5"><Meter value={e.entries} max={e.cap} /></div> : null}
                  </Link>
                </td>
                <td className="r">{e.rules ? <span className="adm-num text-parchment/65">{e.rules}</span> : <Badge tone="warn">None</Badge>}</td>
                <td>
                  <Switch
                    checked={e.isActive}
                    disabled={!writable || pending}
                    label={`${e.isActive ? "Close" : "Open"} registrations for ${e.name}`}
                    onChange={(v) => run(() => setEventOpen(e.id, v), { success: `${e.name}: registration ${v ? "open" : "closed"}` })}
                  />
                </td>
                {writable && (
                  <td className="r whitespace-nowrap">
                    <a href={`/events/${e.slug}`} target="_blank" rel="noreferrer" className="adm-btn" data-variant="ghost" data-size="sm">
                      View ↗
                    </a>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={pending}
                      onClick={() => run(() => duplicateEvent(e.id), { success: "Copied. It starts closed.", refresh: false, onOk: (r) => router.push(`/admin/events/${r.id}`) })}
                    >
                      Duplicate
                    </Button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {!sorted.length && <p className="px-5 py-10 text-center text-parchment/50">Nothing matches.</p>}
      </div>

      {sel.selected.length > 0 && (
        <div className="adm-bulk">
          <span className="adm-num text-[13px] text-parchment/80">{sel.selected.length} selected</span>
          <Button size="sm" variant="primary" disabled={pending} onClick={() => run(() => bulkSetOpen(sel.selected, true), { success: (r) => `${r.changed} opened`, onOk: sel.clear })}>
            Open registration
          </Button>
          <Button size="sm" disabled={pending} onClick={() => run(() => bulkSetOpen(sel.selected, false), { success: (r) => `${r.changed} closed`, onOk: sel.clear })}>
            Close registration
          </Button>
          <Button size="sm" variant="ghost" onClick={sel.clear}>
            Clear
          </Button>
        </div>
      )}
    </>
  );
}
