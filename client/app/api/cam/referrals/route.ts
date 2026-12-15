import { NextResponse } from "next/server";
import { auth } from "@/auth";
import connect from "@/lib/mongoose";
import CampusAmbassador from "@/lib/models/CampusAmbassador";
import { getAmbassadorReferrals } from "@/lib/referrals";

export const dynamic = "force-dynamic";

/** The signed-in ambassador's referrals: everyone who registered for an event with their code. */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    await connect();
    const ambassador = await CampusAmbassador.findOne({ userId: session.user.id })
      .select("ambassadorCode status")
      .lean<{ ambassadorCode: string; status: string } | null>();
    if (!ambassador) return NextResponse.json({ error: "Not an ambassador" }, { status: 404 });
    const referrals = await getAmbassadorReferrals(ambassador.ambassadorCode);
    return NextResponse.json({ code: ambassador.ambassadorCode, status: ambassador.status, referrals });
  } catch (error) {
    console.error("GET /api/cam/referrals error:", error);
    return NextResponse.json({ error: "Couldn't load your referrals." }, { status: 500 });
  }
}
