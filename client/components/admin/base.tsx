"use client";

import { createContext, useCallback, useContext, type ReactNode } from "react";

/**
 * The panel's public path (`/<ADMIN_PATH>`), handed down from the server so it
 * never sits in a public bundle. See lib/admin/path.ts.
 */
const Base = createContext("");

export function AdminBaseProvider({ base, children }: { base: string; children: ReactNode }) {
  return <Base.Provider value={base}>{children}</Base.Provider>;
}

/** The panel route of a public pathname: "/<slug>/events/1" → "/events/1". */
export function useAdminRoute(pathname: string) {
  const base = useContext(Base);
  return pathname.startsWith(base) ? pathname.slice(base.length) : pathname;
}

/** `href("/events")` → "/<slug>/events"; `href()` → the overview. */
export function useAdminHref() {
  const base = useContext(Base);
  return useCallback((route = "") => (route === "" || route === "/" ? base : `${base}${route}`), [base]);
}
