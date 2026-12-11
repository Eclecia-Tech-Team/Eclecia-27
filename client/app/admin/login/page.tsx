import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/admin/session";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { ap } from "@/lib/admin/path";

export default async function AdminLoginPage() {
  if (await getAdmin()) redirect(ap("/admin"));
  return <AdminLogin masterKeyEnabled={Boolean(process.env.ADMIN_MASTER_KEY)} />;
}
