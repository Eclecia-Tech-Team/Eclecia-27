"use client";

import { ViewTransition, type ReactNode } from "react";
import { usePathname } from "next/navigation";

/**
 * Every move to another screen animates: the screen leaving dims away and the
 * one arriving rises in. Keyed by the whole path (not just the first folder, which
 * is all a template re-mounts on), so /results → /results/<event> and back, or
 * /events → /events/new, animate too. Query-string changes (filters, search)
 * keep the key and cross-fade the results in place instead ("adm-filter").
 * The dock and status strip sit outside and never move.
 * Styles: `.adm-page` and `.adm-refresh` in styles/admin.css.
 */
export default function PanelTemplate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <ViewTransition key={pathname} enter="adm-page" exit="adm-page" update={{ "adm-filter": "adm-refresh", default: "none" }} default="none">
      <div>{children}</div>
    </ViewTransition>
  );
}
