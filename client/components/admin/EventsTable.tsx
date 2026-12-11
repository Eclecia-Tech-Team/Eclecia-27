"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { categoryLabel } from "@/constants/event-categories";
import type { EventRow } from "@/lib/admin/queries";
import { bulkSetOpen, duplicateEvent, setEventOpen } from "@/lib/admin/actions/events";
import { Board, Cell, Fact, Facts, RankList, Reading, Readings, Split, tally } from "./board";
import { FilterBar, useGrouped } from "./FilterBar";
import { Badge, Button, CheckAll, Meter, SortTh, Switch, num, rupees, useAction, useQueryState, useSelection, useSort } from "./ui";
import { ap } from "@/lib/admin/path";

export function EventsTable({ events, writable }: { events: EventRow[]; writable: boolean }) {
  const router = useRouter();
  const { run, pending } = useAction();
  const { get } = useQueryState();
  const q = get("q");
  const world = get("world");
  const state = get("show");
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
  const GROUPS: Record<string, (e: EventRow) => string> = {
    world: (e) => categoryLabel(e.category),
    kind: (e) => e.kind || "No type set",
    open: (e) => (e.isActive ? "Open for registration" : "Closed"),
    entry: (e) => (e.isTeamEvent ? "Team events" : "Solo events"),
    paid: (e) => (e.isPaidEvent ? "Paid" : "Free"),
    venue: (e) => e.venue || "No venue yet",
  };
  const regs = events.reduce((n, e) => n + e.registrations, 0);
  const grouped = useGrouped<EventRow>(GROUPS[get("group")], writable ? 9 : 7);

  return (
    <>
      <Board>
        <Readings>
          <Reading label="Events" value={num(events.length)} note={`${num(events.filter((e) => e.isActive).length)} open`} tone="gold" />
          <Reading label="Entries" value={num(regs)} note={`${num(events.reduce((n, e) => n + e.verified, 0))} confirmed`} />
          <Reading label="Checked in" value={num(events.reduce((n, e) => n + e.checkedIn, 0))} note="across all events" />
          <Reading label="Team events" value={num(events.filter((e) => e.isTeamEvent).length)} note={`${num(events.reduce((n, e) => n + e.teams, 0))} teams`} />
          <Reading label="Paid events" value={num(events.filter((e) => e.isPaidEvent).length)} note={`${num(events.filter((e) => e.isPaidEvent && !e.fees).length)} with no fee set`} />
          <Reading label="No entries yet" value={num(events.filter((e) => !e.registrations).length)} note="events nobody picked" />
          <Reading label="Not scheduled" value={num(events.filter((e) => !e.when).length)} note="no day or time" />
          <Reading label="No rules yet" value={num(events.filter((e) => e.rules === 0).length)} note="rules list empty" />
        </Readings>
        <Cell span={4} title="Entries by category" meta={`${num(regs)} entries`}>
          <Split parts={tally(events, (e) => categoryLabel(e.category), (e) => e.registrations)} />
        </Cell>
        <Cell span={4} title="Busiest events" meta="by entries">
          <RankList rows={events} by={(e) => (e.kind ? `${e.name} (${e.kind})` : e.name)} weight={(e) => e.registrations} limit={5} empty="No entries yet." />
        </Cell>
        <Cell span={4} title="Still to set up" meta="before the fest">
          <Facts>
            <Fact k="No day or time" v={num(events.filter((e) => !e.when).length)} />
            <Fact k="No venue" v={num(events.filter((e) => !e.venue).length)} />
            <Fact k="No rules" v={num(events.filter((e) => e.rules === 0).length)} />
            <Fact k="Paid, fee missing" v={num(events.filter((e) => e.isPaidEvent && !e.fees).length)} />
            <Fact k="No type of event" v={num(events.filter((e) => !e.kind).length)} />
            <Fact k="Closed for registration" v={num(events.filter((e) => !e.isActive).length)} />
          </Facts>
        </Cell>
      </Board>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <FilterBar
          storageKey="events"
          placeholder="Search events by name, kind or venue…"
          sections={[
            {
              param: "show",
              title: "Show",
              options: [
                { value: "open", label: "Open" },
                { value: "closed", label: "Closed" },
                { value: "paid", label: "Paid" },
                { value: "team", label: "Team events" },
                { value: "unscheduled", label: "Not scheduled" },
                { value: "norules", label: "No rules yet" },
              ],
            },
            { param: "world", title: "Category", typeahead: true, options: worlds.map((w) => ({ value: w, label: categoryLabel(w) })) },
          ]}
          groups={[
            { value: "world", label: "Category" },
            { value: "kind", label: "Type of event" },
            { value: "open", label: "Open or closed" },
            { value: "entry", label: "Solo or team" },
            { value: "paid", label: "Paid or free" },
            { value: "venue", label: "Venue" },
          ]}
        />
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
              <SortTh<EventRow> k="category" sort={sort} toggle={toggle}>Category</SortTh>
              <SortTh<EventRow> k="when" sort={sort} toggle={toggle}>When</SortTh>
              <SortTh<EventRow> k="fees" sort={sort} toggle={toggle} className="r">Entry</SortTh>
              <SortTh<EventRow> k="registrations" sort={sort} toggle={toggle} className="w-[190px]">Registered</SortTh>
              <SortTh<EventRow> k="rules" sort={sort} toggle={toggle} className="r">Rules</SortTh>
              <SortTh<EventRow> k="isActive" sort={sort} toggle={toggle}>Open</SortTh>
              {writable && <th />}
            </tr>
          </thead>
          <tbody>
            {grouped(sorted, (e) => (
              <tr key={e.id} data-selected={sel.has(e.id)}>
                {writable && (
                  <td>
                    <input type="checkbox" className="adm-check" aria-label={`Select ${e.name}`} checked={sel.has(e.id)} onChange={() => sel.toggle(e.id)} />
                  </td>
                )}
                <td>
                  <Link href={ap(`/admin/events/${e.id}`)} className="font-medium text-parchment hover:text-[#ffd875]">
                    {e.name}
                  </Link>
                  <div className="text-[12px] text-parchment/45">
                    {e.kind || `/${e.slug}`} · {e.isTeamEvent ? "Team" : "Solo"}
                  </div>
                </td>
                <td className="text-parchment/70">{categoryLabel(e.category)}</td>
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
                  <Link href={ap(`/admin/registrations?event=${e.id}`)} className="group block">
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
                      onClick={() => run(() => duplicateEvent(e.id), { success: "Copied. It starts closed.", refresh: false, onOk: (r) => router.push(ap(`/admin/events/${r.id}`)) })}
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
