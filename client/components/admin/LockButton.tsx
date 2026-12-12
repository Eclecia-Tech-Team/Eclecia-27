"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { lockAdmin } from "@/lib/admin/actions/auth";
import { useAdminHref } from "./base";

/** Where to come back to after unlocking (this tab only). */
export const RETURN_KEY = "ecl-admin-return";

/** Locks the panel at once; it opens again with the password (or master key) alone. */
export function LockButton() {
  const ah = useAdminHref();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="adm-sbar-lock"
      disabled={pending}
      title="Lock the panel. Unlock with your password (or the master key)."
      aria-label={pending ? "Locking" : "Lock the panel"}
      onClick={() =>
        start(async () => {
          try {
            sessionStorage.setItem(RETURN_KEY, location.pathname + location.search);
          } catch {}
          await lockAdmin();
          router.replace(ah("/login"));
          router.refresh();
        })
      }
    >
      <Lock aria-hidden strokeWidth={1.6} />
    </button>
  );
}
