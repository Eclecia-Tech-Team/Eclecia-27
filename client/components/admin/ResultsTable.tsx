"use client";

import Link from "next/link";
import { categoryLabel } from "@/constants/event-categories";
import type { listResults } from "@/lib/admin/queries";
import { ago } from "@/lib/admin/format";
import { FilterBar, useGrouped } from "./FilterBar";
import { Badge, Empty, useQueryState } from "./ui";
import { useAdminHref } from "./base";

type Row = Awaited<ReturnType<typeof listResults>>[number];
const STATE: Record<string, string> = { published: "Published", draft: "Draft", none: "Not started" };
const stateOf = (e: Row) => (e.state === "published" || e.state === "draft" ? e.state : "none");

export function ResultsTable({ events }: { events: Row[] }) {
  const ah = useAdminHref();
  const { get } = useQueryState();
  const q = get("q").toLowerCase();
  const worlds = Array.from(new Set(events.map((e) => e.category))).sort();
  const rows = events.filter(
    (e) =>
      (!q || `${e.name} ${e.kind} ${e.category} ${e.headline ?? ""}`.toLowerCase().includes(q)) &&
      (!get("state") || stateOf(e) === get("state")) &&
      (!get("world") || e.category === get("world")) &&
      (!get("type") || (get("type") === "team") === e.isTeamEvent),
  );
  const GROUPS: Record<string, (e: Row) => string> = { world: (e) => categoryLabel(e.category), state: (e) => STATE[stateOf(e)], type: (e) => (e.isTeamEvent ? "Team events" : "Solo events") };
  const grouped = useGrouped<Row>(GROUPS[get("group")], 5);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <FilterBar
          storageKey="results"
          placeholder="Search events or winners…"
          sections={[
            { param: "state", title: "Results", options: Object.entries(STATE).map(([value, label]) => ({ value, label })) },
            { param: "type", title: "Entry", options: [{ value: "solo", label: "Solo events" }, { value: "team", label: "Team events" }] },
            { param: "world", title: "Category", typeahead: true, options: worlds.map((w) => ({ value: w, label: categoryLabel(w) })) },
          ]}
          groups={[
            { value: "world", label: "Category" },
            { value: "state", label: "Status" },
            { value: "type", label: "Solo or team" },
          ]}
        />
        <span className="adm-num ml-auto text-[13px] text-parchment/45">
          {rows.length} of {events.length}
        </span>
      </div>
      {rows.length ? (
        <div className="adm-panel overflow-x-auto">
          <table className="adm-table min-w-[640px]">
            <thead>
              <tr>
                <th>Event</th>
                <th>Category</th>
                <th>Winner</th>
                <th>Status</th>
                <th className="r">Edited</th>
              </tr>
            </thead>
            <tbody>
              {grouped(rows, (e) => (
                <tr key={e.id}>
                  <td>
                    <Link href={`${ah()}/results/${e.id}`} className="font-medium text-parchment hover:text-[#ffd875]">
                      {e.name}
                    </Link>
                    <div className="text-[12px] text-parchment/45">
                      {e.kind && `${e.kind} · `}
                      {e.isTeamEvent ? "Team" : "Solo"}
                    </div>
                  </td>
                  <td className="text-parchment/65">{categoryLabel(e.category)}</td>
                  <td className="max-w-[260px] truncate text-parchment/80">{e.headline || <span className="text-parchment/30">—</span>}</td>
                  <td>
                    {e.state === "published" ? <Badge tone="ok">Published · {e.winners}</Badge> : e.state === "draft" ? <Badge tone="warn">Draft</Badge> : <Badge tone="mute">Not started</Badge>}
                  </td>
                  <td className="r whitespace-nowrap text-[12.5px] text-parchment/50">{e.updatedAt ? ago(e.updatedAt) : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="Nothing matches">Clear the search or filters.</Empty>
      )}
    </>
  );
}
