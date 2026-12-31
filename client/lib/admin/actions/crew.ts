"use server";

import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import connect from "@/lib/mongoose";
import CrewTeam from "@/lib/models/CrewTeam";
import CrewMember, { CREW_TIERS, type CrewTier } from "@/lib/models/CrewMember";
import CrewPhoto from "@/lib/models/CrewPhoto";
import { TEAM_GROUPS } from "@/constants/team";
import { guard } from "@/lib/admin/session";
import { audit } from "@/lib/admin/audit";
import { firstIssue } from "@/lib/admin/event-input";
import { personInput, teamInput, UPLOADED_PHOTO, type PersonInput, type TeamInput } from "@/lib/admin/crew-input";
import type { ActionResult } from "./events";

const isId = (id: unknown): id is string => typeof id === "string" && /^[a-f\d]{24}$/i.test(id);
const isIdList = (ids: unknown): ids is string[] => Array.isArray(ids) && ids.length <= 500 && ids.every(isId);
const NO_TEAM = { ok: false, error: "That team no longer exists. Reload the page." } as const;
const NO_PERSON = { ok: false, error: "That person is no longer on the list. Reload the page." } as const;

/** The public page is prerendered: redraw it. */
const publish = () => revalidatePath("/team");

/** Copies the built-in list (constants/team.ts) into the database, once. From then on the panel owns the page. */
export async function importCrew(): Promise<ActionResult> {
  const g = await guard("crew", true);
  if (!g.ok) return g;
  await connect();
  const already = { ok: false, error: "The list is already here. Reload the page." } as const;
  if (await CrewTeam.exists({})) return already;
  // The unique slug below is what stops two people importing at once.
  await CrewTeam.init();

  const teams = TEAM_GROUPS.map((t, order) => ({ _id: new mongoose.Types.ObjectId(), slug: t.slug, name: t.name, about: t.about, order }));
  const members = TEAM_GROUPS.flatMap((t, i) =>
    ([["head", t.heads], ["lead", t.leads], ["member", t.members]] as const).flatMap(([tier, list]) => list.map((p, order) => ({ ...p, team: teams[i]._id, tier, order }))),
  );
  // People first: the page switches over when the teams appear, and by then everyone is in.
  await CrewMember.insertMany(members);
  try {
    await CrewTeam.insertMany(teams);
  } catch (err) {
    const mine = { $in: teams.map((t) => t._id) };
    await Promise.all([CrewMember.deleteMany({ team: mine }), CrewTeam.deleteMany({ _id: mine })]);
    if ((err as { code?: number }).code === 11000) return already;
    throw err;
  }
  publish();
  await audit(g.admin, "filled the team page from the sheet", "", `${teams.length} teams, ${members.length} people`);
  return { ok: true };
}

/* ---------- Teams ---------- */

/** The next free place at the end of a list. */
const last = (rows: { order: number }[]) => (rows[0]?.order ?? -1) + 1;

export async function saveTeam(id: string | null, input: TeamInput): Promise<ActionResult<{ id: string }>> {
  const g = await guard("crew", true);
  if (!g.ok) return g;
  const parsed = teamInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  await connect();

  if (id) {
    if (!isId(id)) return NO_TEAM;
    const res = await CrewTeam.updateOne({ _id: id }, { $set: parsed.data });
    if (!res.matchedCount) return NO_TEAM;
    publish();
    await audit(g.admin, "edited a team on the team page", parsed.data.name);
    return { ok: true, id };
  }

  if (!(await CrewTeam.exists({}))) return { ok: false, error: "Fill the list from the sheet first." };
  const base = parsed.data.name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "team";
  const taken = new Set((await CrewTeam.find().select("slug").lean<{ slug: string }[]>()).map((t) => t.slug));
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  const order = last(await CrewTeam.find().sort({ order: -1 }).limit(1).select("order").lean<{ order: number }[]>());
  const created = await CrewTeam.create({ ...parsed.data, slug, order });
  publish();
  await audit(g.admin, "added a team to the team page", parsed.data.name);
  return { ok: true, id: created._id.toString() };
}

/** Team ids from the top of the page down. */
export async function reorderTeams(ids: string[]): Promise<ActionResult> {
  const g = await guard("crew", true);
  if (!g.ok) return g;
  if (!isIdList(ids) || !ids.length) return NO_TEAM;
  await connect();
  await CrewTeam.bulkWrite(ids.map((_id, order) => ({ updateOne: { filter: { _id: new mongoose.Types.ObjectId(_id) }, update: { $set: { order } } } })));
  publish();
  await audit(g.admin, "reordered the teams on the team page");
  return { ok: true };
}

/** Deletes a team with everyone in it, and their uploaded photos. */
export async function deleteTeam(id: string): Promise<ActionResult> {
  const g = await guard("crew", true);
  if (!g.ok) return g;
  if (!isId(id)) return NO_TEAM;
  await connect();
  // With no teams left the page would go back to the built-in list.
  if ((await CrewTeam.countDocuments()) <= 1) return { ok: false, error: "This is the only team left. Add another before deleting it." };
  const team = await CrewTeam.findOneAndDelete({ _id: id }).select("name");
  if (!team) return NO_TEAM;
  const people = await CrewMember.find({ team: id }).select("photo").lean<{ photo?: string }[]>();
  await CrewMember.deleteMany({ team: id });
  await dropPhotos(people.map((p) => p.photo));
  publish();
  await audit(g.admin, "deleted a team from the team page", team.name, `${people.length} people`);
  return { ok: true };
}

/* ---------- People ---------- */

async function dropPhotos(photos: (string | undefined)[]) {
  const ids = photos.map((p) => p && UPLOADED_PHOTO.exec(p)?.[1]).filter(Boolean);
  if (ids.length) await CrewPhoto.deleteMany({ _id: { $in: ids } });
}

const MAX_FULL = 700_000;
const MAX_SMALL = 200_000;

/** WebP or JPEG by its first bytes, whatever the browser says it is. */
function imageType(b: Buffer) {
  if (b.length > 12 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "image/webp" as const;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg" as const;
  return null;
}

async function readUpload(form: FormData) {
  const [full, small] = [form.get("full"), form.get("small")];
  if (!(full instanceof File) || !(small instanceof File) || full.size > MAX_FULL || small.size > MAX_SMALL) return null;
  const [a, b] = await Promise.all([full, small].map(async (f) => Buffer.from(await f.arrayBuffer())));
  const mime = imageType(a);
  return mime && imageType(b) === mime ? { mime, full: a, small: b } : null;
}

/** Add (no id) or edit a person. `upload` carries a new photo in two sizes, made by the browser. */
export async function savePerson(id: string | null, input: PersonInput, upload: FormData | null): Promise<ActionResult<{ id: string }>> {
  const g = await guard("crew", true);
  if (!g.ok) return g;
  const parsed = personInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const data = parsed.data;
  if (id && !isId(id)) return NO_PERSON;

  await connect();
  const team = await CrewTeam.findById(data.team).select("name").lean<{ name: string }>();
  if (!team) return NO_TEAM;
  const before = id ? await CrewMember.findById(id).select("team tier order photo").lean<{ team: mongoose.Types.ObjectId; tier: CrewTier; order: number; photo?: string }>() : null;
  if (id && !before) return NO_PERSON;
  // An uploaded photo belongs to one person; its address can't be borrowed.
  if (UPLOADED_PHOTO.test(data.photo) && data.photo !== before?.photo) return { ok: false, error: "Photo: upload it again for this person." };

  if (upload) {
    const image = await readUpload(upload);
    if (!image) return { ok: false, error: "That photo couldn't be read. Try a JPG or PNG." };
    const saved = await CrewPhoto.create(image);
    data.photo = `/api/team-photo/${saved._id}`;
  }

  // Someone new to a team or tier joins at the end of it.
  const stays = before && before.team.equals(data.team) && before.tier === data.tier;
  const order = stays ? before.order : last(await CrewMember.find({ team: data.team, tier: data.tier }).sort({ order: -1 }).limit(1).select("order").lean<{ order: number }[]>());

  let saved = id;
  if (id) {
    const res = await CrewMember.updateOne({ _id: id }, { $set: { ...data, order } });
    if (!res.matchedCount) {
      await dropPhotos([upload ? data.photo : undefined]);
      return NO_PERSON;
    }
    if (before?.photo !== data.photo) await dropPhotos([before?.photo]);
  } else {
    saved = (await CrewMember.create({ ...data, order }))._id.toString();
  }
  publish();
  await audit(g.admin, id ? "edited a person on the team page" : "added a person to the team page", data.name, team.name);
  return { ok: true, id: saved! };
}

/** Ids of everyone in one tier of one team, in their new order. */
export async function reorderPeople(team: string, tier: CrewTier, ids: string[]): Promise<ActionResult> {
  const g = await guard("crew", true);
  if (!g.ok) return g;
  if (!isId(team) || !CREW_TIERS.includes(tier) || !isIdList(ids) || !ids.length) return NO_TEAM;
  await connect();
  const row = await CrewTeam.findById(team).select("name").lean<{ name: string }>();
  if (!row) return NO_TEAM;
  const teamId = new mongoose.Types.ObjectId(team);
  // Filtered by team and tier, so someone moved away meanwhile keeps their new place.
  await CrewMember.bulkWrite(ids.map((_id, order) => ({ updateOne: { filter: { _id: new mongoose.Types.ObjectId(_id), team: teamId, tier }, update: { $set: { order } } } })));
  publish();
  await audit(g.admin, "reordered people on the team page", row.name);
  return { ok: true };
}

export async function deletePerson(id: string): Promise<ActionResult> {
  const g = await guard("crew", true);
  if (!g.ok) return g;
  if (!isId(id)) return NO_PERSON;
  await connect();
  const gone = await CrewMember.findOneAndDelete({ _id: id }).select("name photo");
  if (!gone) return NO_PERSON;
  await dropPhotos([gone.photo]);
  publish();
  await audit(g.admin, "removed a person from the team page", gone.name);
  return { ok: true };
}
