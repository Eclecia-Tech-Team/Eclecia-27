import type mongoose from "mongoose";
import connect from "@/lib/mongoose";
import CrewTeam, { type ICrewTeam } from "@/lib/models/CrewTeam";
import CrewMember, { type CrewTier, type ICrewMember } from "@/lib/models/CrewMember";
import { TEAM_GROUPS, type TeamGroup, type TeamPerson } from "@/constants/team";

type Id = { _id: mongoose.Types.ObjectId };

export interface CrewPerson {
  id: string;
  tier: CrewTier;
  name: string;
  role: string;
  study: string;
  line: string;
  photo: string;
  instagram: string;
  linkedin: string;
  email: string;
}
export interface CrewGroup {
  id: string;
  slug: string;
  name: string;
  about: string;
  people: CrewPerson[];
}

/** Every team and person as stored, in page order. Empty until the built-in list has been brought in. */
export async function listCrew(): Promise<CrewGroup[]> {
  await connect();
  const [teams, members] = await Promise.all([
    CrewTeam.find().sort({ order: 1, _id: 1 }).lean<(ICrewTeam & Id)[]>(),
    CrewMember.find().sort({ order: 1, _id: 1 }).lean<(ICrewMember & Id)[]>(),
  ]);
  return teams.map((t) => ({
    id: t._id.toString(),
    slug: t.slug,
    name: t.name,
    about: t.about ?? "",
    people: members
      .filter((m) => m.team.equals(t._id))
      .map((m) => ({
        id: m._id.toString(),
        tier: m.tier,
        name: m.name,
        role: m.role ?? "",
        study: m.study ?? "",
        line: m.line ?? "",
        photo: m.photo ?? "",
        instagram: m.instagram ?? "",
        linkedin: m.linkedin ?? "",
        email: m.email ?? "",
      })),
  }));
}

const FALLBACK_ROLE: Record<CrewTier, string> = { head: "Head", lead: "Lead", member: "Team" };

const toPerson = (p: CrewPerson): TeamPerson => ({
  name: p.name,
  role: p.role || FALLBACK_ROLE[p.tier],
  photo: p.photo || undefined,
  line: p.line || undefined,
  study: p.study || undefined,
  instagram: p.instagram || undefined,
  linkedin: p.linkedin || undefined,
  email: p.email || undefined,
});

/**
 * The teams on /team. Until the list has been brought into the panel, the one
 * in constants/team.ts. If the database can't be reached, a live site throws so
 * Next keeps serving the last good page; builds and local dev use the built-in list.
 */
export async function getTeamGroups(): Promise<TeamGroup[]> {
  let crew: CrewGroup[];
  try {
    crew = await listCrew();
  } catch (err) {
    if (process.env.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build") throw err;
    console.warn("[team] database unreachable, using the built-in list");
    return TEAM_GROUPS;
  }
  if (!crew.length) return TEAM_GROUPS;
  const tier = (g: CrewGroup, t: CrewTier) => g.people.filter((p) => p.tier === t).map(toPerson);
  return crew
    .filter((g) => g.people.length)
    .map((g) => ({ slug: g.slug, name: g.name, about: g.about, heads: tier(g, "head"), leads: tier(g, "lead"), members: tier(g, "member") }));
}
