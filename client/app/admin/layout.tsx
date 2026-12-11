import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@/styles/admin.css";
import { ap } from "@/lib/admin/path";

export const metadata: Metadata = {
  title: { default: "Control room · Eclecia'27", template: "%s · Control room" },
  robots: { index: false, follow: false },
  manifest: ap("/admin/manifest.webmanifest"),
  appleWebApp: { capable: true, title: "Control Room", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { themeColor: "#07080a" };

export default function AdminRootLayout({ children }: { children: ReactNode }) {
  return <div className="adm">{children}</div>;
}
