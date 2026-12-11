import { auth } from "@/auth";
import Registration from "@/lib/models/Registrations";
import connect from "@/lib/mongoose";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connect();

    const docs = await Registration.find({ participant: session.user.id })
      .populate("eventId", "slug eventName category scheduleDate startTime endTime venue banner isPaidEvent minMembersPerTeam")
      .populate("teamId", "teamLeader paymentStatus team")
      .select("-checkedIn -foodServedCount")
      .lean<(Record<string, unknown> & { verified?: boolean; teamId?: { teamLeader?: unknown; paymentStatus?: string; team?: unknown[] } | null; eventId?: { minMembersPerTeam?: number } })[]>();

    // Solo registrants and team leaders pay with their registration ID; members don't.
    // payment: the same answer the Teams tab gives. For a team event that is the team's payment
    // status (one payment covers everyone); for a solo entry, whether it has been verified.
    const registrations = docs.map(({ teamId, ...reg }) => ({
      ...reg,
      isPayer: !teamId || String(teamId.teamLeader) === session.user!.id,
      // Members still needed before the team can pay (0 for solo entries and full teams).
      membersShort: teamId ? Math.max(0, (reg.eventId?.minMembersPerTeam ?? 1) - (teamId.team?.length ?? 0)) : 0,
      payment: teamId
        ? teamId.paymentStatus === "completed"
          ? "verified"
          : teamId.paymentStatus === "failed"
            ? "failed"
            : "pending"
        : reg.verified
          ? "verified"
          : "pending",
    }));

    return NextResponse.json({ registrations }, { status: 200 });
  } catch (error) {
    console.error("Error in Fetching Registered events:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
