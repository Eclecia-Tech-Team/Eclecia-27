import { one, requireArea } from "@/lib/admin/page-guard";
import { can } from "@/lib/admin/access";
import { eventOptions, mailDesk } from "@/lib/admin/queries";
import { PageHeader } from "@/components/admin/ui";
import { MailComposer } from "@/components/admin/MailComposer";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mail" };
/** Big sends run for a while (Resend batches of 100). */
export const maxDuration = 300;

export default async function AdminMailPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await requireArea("mail");
  const [events, desk, sp] = await Promise.all([eventOptions(), mailDesk(), searchParams]);
  const refs = one(sp.to)
    .split(",")
    .filter((r) => /^(person|team|reg|amb):[a-f\d]{24}$/i.test(r))
    .slice(0, 500);
  return (
    <>
      <PageHeader eyebrow="On the day" title="Mail" sub="Announcements in the festival email style, to an event, a team, the ambassadors, or exactly the people you picked." />
      <MailComposer events={events} canSend={can(admin, "mail", true)} templates={desk.templates} log={desk.log} picked={refs} ai={Boolean(process.env.ANTHROPIC_API_KEY)} />
    </>
  );
}
