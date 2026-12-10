"use client";

import { Board, Cell, RankList, Reading, Readings } from "./board";
import { FilterBar, useGrouped } from "./FilterBar";
import { Empty, Pager, fmtDate, useQueryState } from "./ui";

type Data = { total: number; page: number; pages: number; people: string[]; rows: { id: string; by: string; action: string; target: string; detail: string; at: string }[] };

export function ActivityLog({ data }: { data: Data }) {
  const { get, set, pending } = useQueryState();
  type Row = Data["rows"][number];
  const GROUPS: Record<string, (r: Row) => string> = { by: (r) => r.by, action: (r) => r.action, day: (r) => fmtDate(r.at).split(",")[0] };
  const grouped = useGrouped<Row>(GROUPS[get("group")], 3);
  return (
    <>
      <Board>
        <Readings>
          <Reading label="Actions matching" value={data.total.toLocaleString("en-IN")} note={`page ${data.page} of ${data.pages}`} tone="gold" />
          <Reading label="Admins on record" value={String(data.people.length)} note="have done something" />
          <Reading label="On this page" value={String(data.rows.length)} note={data.rows.length ? `since ${fmtDate(data.rows[data.rows.length - 1].at)}` : "nothing"} />
          <Reading label="Latest" value={data.rows[0] ? fmtDate(data.rows[0].at).split(",")[0] : "—"} note={data.rows[0]?.by.split("@")[0] ?? ""} />
        </Readings>
        <Cell span={6} title="Who did the most" meta="on this page">
          <RankList rows={data.rows} by={(r) => r.by} limit={5} empty="Nothing logged." />
        </Cell>
        <Cell span={6} title="What was done" meta="on this page">
          <RankList rows={data.rows} by={(r) => r.action} limit={5} empty="Nothing logged." />
        </Cell>
      </Board>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <FilterBar
          storageKey="activity"
          placeholder="Search what happened, or to whom…"
          sections={[{ param: "by", title: "Who", typeahead: true, options: data.people.map((p) => ({ value: p, label: p })) }]}
          groups={[
            { value: "by", label: "Who" },
            { value: "action", label: "What" },
            { value: "day", label: "Day" },
          ]}
        />
      </div>
      {data.rows.length ? (
        <div className={`adm-panel overflow-x-auto transition-opacity ${pending ? "opacity-60" : ""}`}>
          <table className="adm-table min-w-[720px]">
            <thead>
              <tr>
                <th className="w-[150px]">When</th>
                <th className="w-[230px]">Who</th>
                <th>What</th>
              </tr>
            </thead>
            <tbody>
              {grouped(data.rows, (r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap text-[12.5px] text-parchment/55">{fmtDate(r.at)}</td>
                  <td>
                    <button type="button" className="adm-link max-w-[210px] truncate text-left text-[13px]" onClick={() => set({ by: r.by })} title="Show only this person">
                      {r.by}
                    </button>
                  </td>
                  <td>
                    <span className="text-parchment">{r.action}</span>
                    {r.target && <span className="text-gold/90"> · {r.target}</span>}
                    {r.detail && <div className="mt-0.5 text-[12.5px] text-parchment/50">{r.detail}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="Nothing recorded">Actions taken in the control room appear here as they happen.</Empty>
      )}
      <Pager page={data.page} pages={data.pages} total={data.total} noun="entry" />
    </>
  );
}
