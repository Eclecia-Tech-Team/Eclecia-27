"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { adminLogin, adminMasterKey, adminVerify } from "@/lib/admin/actions/auth";
import { CodeField, Collapse, Field, Messages, Submit, TextButton } from "@/components/auth/AuthPanel";
import { AdminAuthCard } from "./AdminAuthCard";
import { useAdminHref } from "./base";

function deviceId() {
  const KEY = "ecl-admin-device";
  let id = sessionStorage.getItem(KEY);
  if (!id) {
    id = crypto.randomUUID().replaceAll("-", "");
    sessionStorage.setItem(KEY, id);
  }
  return id;
}

type Step = "password" | "code" | "master";

/** Email + password, then the emailed 6-digit code. Invited admins choose their password on first sign-in. */
export function AdminLogin({ masterKeyEnabled }: { masterKeyEnabled: boolean }) {
  const ah = useAdminHref();
  const router = useRouter();
  const [step, setStep] = useState<Step>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [key, setKey] = useState("");
  const [firstLogin, setFirstLogin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const enter = () => {
    router.replace(ah());
    router.refresh();
  };
  const go = (next: Step) => {
    setError(null);
    setNotice(null);
    setStep(next);
  };

  const sendCode = (e?: FormEvent) => {
    e?.preventDefault();
    setError(null);
    start(async () => {
      const r = await adminLogin({ email, password, deviceId: deviceId() });
      if (!r.ok) return setError(r.error);
      setFirstLogin(Boolean(r.firstLogin));
      setNotice(`We sent a 6-digit code to ${email.trim().toLowerCase()}`);
      setStep("code");
    });
  };

  const verify = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await adminVerify({ email, otp, deviceId: deviceId() });
      if (!r.ok) return setError(r.error);
      enter();
    });
  };

  const master = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await adminMasterKey({ key });
      if (!r.ok) return setError(r.error);
      enter();
    });
  };

  return (
    <AdminAuthCard
      view={step}
      titles={{
        password: { title: "Sign in", sub: "For the crew running Eclecia'27. Use the email you were invited on." },
        code: { title: "Check your inbox", sub: firstLogin ? "Enter the code we emailed you. Your new password is saved once it checks out." : "Enter the code we emailed you. It expires in 10 minutes." },
        master: { title: "Master key", sub: "For setting up the first admins. Use your own account for everything else." },
      }}
    >
      <Messages error={error} notice={notice} />

      <Collapse open={step === "password"}>
        <form onSubmit={sendCode} noValidate>
          <Field label="Email" name="email" type="email" value={email} onChange={setEmail} autoComplete="username" placeholder="you@hitk.in" />
          <Field
            label="Password"
            name="password"
            type="password"
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
            hint="First time here? Choose your password now: at least 8 characters."
          />
          <Submit disabled={pending || !email || !password}>{pending ? "One moment…" : "Continue"}</Submit>
          {masterKeyEnabled && (
            <div className="flex justify-center pb-8">
              <TextButton onClick={() => go("master")}>Use the master key</TextButton>
            </div>
          )}
        </form>
      </Collapse>

      <Collapse open={step === "code"}>
        <form onSubmit={verify} noValidate>
          <CodeField value={otp} onChange={setOtp} />
          <Submit disabled={pending || otp.length !== 6}>{pending ? "One moment…" : "Enter the control room"}</Submit>
          <div className="flex justify-between pb-8">
            <TextButton onClick={() => { setOtp(""); go("password"); }}>← Back to sign in</TextButton>
            <TextButton onClick={() => sendCode()} disabled={pending}>
              Resend code
            </TextButton>
          </div>
        </form>
      </Collapse>

      <Collapse open={step === "master"}>
        <form onSubmit={master} noValidate>
          <Field label="Master key" name="master-key" type="password" value={key} onChange={setKey} autoComplete="off" />
          <Submit disabled={pending || !key}>{pending ? "One moment…" : "Enter"}</Submit>
          <div className="flex pb-8">
            <TextButton onClick={() => go("password")}>← Back to sign in</TextButton>
          </div>
        </form>
      </Collapse>
    </AdminAuthCard>
  );
}
