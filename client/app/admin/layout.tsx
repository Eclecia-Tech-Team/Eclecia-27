import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { adminBase, adminPath } from "@/lib/admin/path";
import { AdminBaseProvider } from "@/components/admin/base";
import { Meteors } from "@/components/common/Meteors";
import { ASSETS } from "@/constants/assets";
import "@/styles/admin.css";

export function generateMetadata(): Metadata {
  return {
    title: { default: "Control room · Eclecia'27", template: "%s · Control room" },
    robots: { index: false, follow: false },
    manifest: adminPath("/manifest.webmanifest"),
    appleWebApp: { capable: true, title: "Control Room", statusBarStyle: "black-translucent" },
  };
}

export const viewport: Viewport = { themeColor: "#050507" };

export default function AdminRootLayout({ children }: { children: ReactNode }) {
  // Belt and braces: proxy.ts already 404s /admin, and without ADMIN_PATH there is no panel.
  const base = adminBase();
  if (!base) notFound();
  return (
    <AdminBaseProvider base={base}>
      <div className="adm">
        {/* The site's night sky and its meteors, as on every inner page, turned down for a working desk. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={ASSETS.cloudinary.bg} alt="" aria-hidden className="adm-backdrop" />
        <div className="adm-backdrop" aria-hidden>
          <Meteors rate={0.5} />
        </div>
        {children}
      </div>
    </AdminBaseProvider>
  );
}
