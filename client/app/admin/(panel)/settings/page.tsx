import { requireArea } from "@/lib/admin/page-guard";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/admin/ui";
import { SettingsForm } from "@/components/admin/SettingsForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

export default async function AdminSettingsPage() {
  await requireArea("admins");
  return (
    <>
      <PageHeader eyebrow="House" title="Settings" sub="Site-wide switches. Each one takes effect for visitors within about twenty seconds, with no deploy." />
      <SettingsForm initial={await getSettings()} mailConfigured={Boolean(process.env.RESEND_API_KEY)} aiConfigured={Boolean(process.env.ANTHROPIC_API_KEY)} masterKey={Boolean(process.env.ADMIN_MASTER_KEY)} />
    </>
  );
}
