import mongoose from "mongoose";
import connect from "@/lib/mongoose";
import Event from "@/lib/models/Events";
import EventResult, { PLACE_LABEL, type IResultEntry } from "@/lib/models/EventResult";

export interface PublicResult {
  slug: string;
  name: string;
  world: string;
  entries: { place: string; headline: string; names: string[]; note: string }[];
}

/** Every published podium, grouped by world, for the public results page. */
export async function getPublicResults(): Promise<{ world: string; events: PublicResult[] }[]> {
  await connect();
  const results = await EventResult.find({ isPublished: true, "entries.0": { $exists: true } })
    .sort({ publishedAt: -1 })
    .lean<{ eventId: mongoose.Types.ObjectId; entries: IResultEntry[] }[]>();
  if (!results.length) return [];
  const events = await Event.find({ _id: { $in: results.map((r) => r.eventId) } })
    .select("eventName slug category")
    .lean<{ _id: mongoose.Types.ObjectId; eventName: string; slug: string; category: string }[]>();
  const byId = new Map(events.map((e) => [e._id.toString(), e]));
  const worlds = new Map<string, PublicResult[]>();
  for (const r of results) {
    const e = byId.get(r.eventId.toString());
    if (!e) continue;
    const item: PublicResult = {
      slug: e.slug,
      name: e.eventName,
      world: e.category,
      entries: r.entries.map((x) => ({
        place: x.label || (PLACE_LABEL[x.place] ?? x.place),
        headline: x.teamName || (x.names ?? []).join(", "),
        names: x.teamName ? (x.names ?? []) : [],
        note: x.note ?? "",
      })),
    };
    worlds.set(e.category, [...(worlds.get(e.category) ?? []), item]);
  }
  return [...worlds].sort((a, b) => a[0].localeCompare(b[0])).map(([world, list]) => ({ world, events: list.sort((a, b) => a.name.localeCompare(b.name)) }));
}
