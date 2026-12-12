"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { adminLogout, unlockAdmin } from "@/lib/admin/actions/auth";
import { Field, Messages, Submit, TextButton } from "@/components/auth/AuthPanel";
import { AdminAuthCard } from "./AdminAuthCard";
import { useAdminHref } from "./base";
import { RETURN_KEY } from "./LockButton";

/** The locked panel: who it belongs to, and one field for their password (or the master key). */
export function AdminUnlock({ master, who, role }: { master: boolean; who: string; role: string }) {
  const ah = useAdminHref();
  const router = useRouter();
  const [secret, setSecret] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const unlock = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await unlockAdmin({ secret });
      if (!r.ok) {
        setSecret("");
        setError(r.error);
        if (r.error.includes("signed out")) router.refresh();
        return;
      }
      let back = "";
      try {
        back = sessionStorage.getItem(RETURN_KEY) ?? "";
        sessionStorage.removeItem(RETURN_KEY);
      } catch {}
      router.replace(back.startsWith(ah()) ? back : ah());
      router.refresh();
    });
  };

  return (
    <AdminAuthCard
      view="locked"
      titles={{
        locked: {
          title: "Locked",
          sub: (
            <>
              <span className="text-parchment">{who}</span> · {role}. {master ? "Enter the master key" : "Enter your password"} to pick up where you left off.
            </>
          ),
        },
      }}
    >
      <Messages error={error} notice={null} />
      <form onSubmit={unlock} noValidate>
        <Field
          label={master ? "Master key" : "Password"}
          name={master ? "master-key" : "password"}
          type="password"
          value={secret}
          onChange={setSecret}
          autoComplete={master ? "off" : "current-password"}
          autoFocus
        />
        <Submit disabled={pending || !secret}>{pending ? "One moment…" : "Unlock"}</Submit>
        <div className="flex justify-center pb-8">
          <TextButton
            onClick={() =>
              start(async () => {
                await adminLogout();
                router.refresh();
              })
            }
          >
            Not you? Sign out
          </TextButton>
        </div>
      </form>
    </AdminAuthCard>
  );
}
