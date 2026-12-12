import { redirect } from "next/navigation";
import { getAdmin, getLockedAdmin } from "@/lib/admin/session";
import { ROLE_INFO } from "@/lib/admin/access";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { AdminUnlock } from "@/components/admin/AdminUnlock";
import { adminPath } from "@/lib/admin/path";

export default async function AdminLoginPage() {
  if (await getAdmin()) redirect(adminPath());
  // A locked panel opens again with the password (or master key) alone.
  const locked = await getLockedAdmin();
  if (locked) {
    const master = locked.id === "master";
    return <AdminUnlock master={master} who={master ? "Super Admin" : locked.email} role={master ? "Master key" : ROLE_INFO[locked.role].label} />;
  }
  return <AdminLogin masterKeyEnabled={Boolean(process.env.ADMIN_MASTER_KEY)} />;
}
