import { one, requireArea } from "@/lib/admin/page-guard";
import { eventOptions } from "@/lib/admin/queries";
import { PageHeader } from "@/components/admin/ui";
import { CheckInDesk } from "@/components/admin/CheckInDesk";

export const dynamic = "force-dynamic";
export const metadata = { title: "Check-in" };

export default async function CheckInPage({ searchParams }: { searchParams: Promise<{ event?: string | string[] }> }) {
  await requireArea("checkin");
  const [events, { event }] = await Promise.all([eventOptions(), searchParams]);
  return (
    <>
      <PageHeader eyebrow="On the day" title="Check-in" sub="Scan the pass QR from the participant's profile. Works on any phone; add this page to the home screen for a full-screen desk." />
      <CheckInDesk events={events} initialEventId={events.some((e) => e.id === one(event)) ? one(event) : ""} />
    </>
  );
}
