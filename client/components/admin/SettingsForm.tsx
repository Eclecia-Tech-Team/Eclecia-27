"use client";

import { useState } from "react";
import type { SiteSettings } from "@/lib/settings-defaults";
import { updateSettings } from "@/lib/admin/actions/settings";
import { Badge, Button, Field, Panel, SwitchRow, useAction } from "./ui";

export function SettingsForm({ initial, mailConfigured, aiConfigured, masterKey }: { initial: SiteSettings; mailConfigured: boolean; aiConfigured: boolean; masterKey: boolean }) {
  const [s, setS] = useState(initial);
  const [link, setLink] = useState(initial.ambassadorWhatsappLink);
  const { run, pending } = useAction();

  const flip = (key: "registrationsOpen" | "ambassadorProgramOpen" | "ambassadorAutoApprove" | "resultsPublic", value: boolean, done: string) =>
    run(() => updateSettings({ [key]: value }), { success: done, onOk: (r) => setS(r.settings) });

  return (
    <div className="grid max-w-5xl gap-6 lg:grid-cols-2">
      <Panel title="Registration">
        <SwitchRow
          label="Registration is open"
          hint={
            s.registrationsOpen
              ? "People can register for any event that is itself open."
              : "Off: every event reads “Opening soon” and nobody can register, whatever each event's own switch says."
          }
          checked={s.registrationsOpen}
          disabled={pending}
          onChange={(v) => flip("registrationsOpen", v, v ? "Registration is open" : "Registration is closed site-wide")}
        />
      </Panel>

      <Panel title="Results">
        <SwitchRow
          label="Results page is public"
          hint="Controls /results. Each event still shows its own published results on its page."
          checked={s.resultsPublic}
          disabled={pending}
          onChange={(v) => flip("resultsPublic", v, v ? "Results page is visible" : "Results page is hidden")}
        />
      </Panel>

      <Panel title="Ambassador programme" className="lg:col-span-2">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="flex flex-col gap-5">
            <SwitchRow
              label="Taking new ambassadors"
              hint="Off: the CAP page stops accepting sign-ups. Existing ambassadors and their codes keep working."
              checked={s.ambassadorProgramOpen}
              disabled={pending}
              onChange={(v) => flip("ambassadorProgramOpen", v, v ? "Ambassador sign-ups are open" : "Ambassador sign-ups are closed")}
            />
            <SwitchRow
              label="Approve new ambassadors automatically"
              hint="Off: new ambassadors wait as “awaiting approval” and their code doesn't count until someone approves them."
              checked={s.ambassadorAutoApprove}
              disabled={pending}
              onChange={(v) => flip("ambassadorAutoApprove", v, v ? "New ambassadors are active at once" : "New ambassadors now wait for approval")}
            />
          </div>
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => updateSettings({ ambassadorWhatsappLink: link }), { success: "WhatsApp link saved", onOk: (r) => { setS(r.settings); setLink(r.settings.ambassadorWhatsappLink); } });
            }}
          >
            <Field label="WhatsApp group link" hint="Sent in the welcome email every new ambassador gets.">
              <input className="adm-input" type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://chat.whatsapp.com/…" />
            </Field>
            <Button type="submit" className="self-start" disabled={pending || link.trim() === s.ambassadorWhatsappLink}>
              Save link
            </Button>
          </form>
        </div>
      </Panel>

      <Panel title="What's connected" className="lg:col-span-2">
        <ul className="grid gap-x-8 gap-y-3 text-[13.5px] sm:grid-cols-3">
          <li>
            <Badge tone={mailConfigured ? "ok" : "bad"}>{mailConfigured ? "Email sending is set up" : "Email isn't set up"}</Badge>
            <p className="mt-1 text-[12.5px] text-parchment/50">{mailConfigured ? "Codes, confirmations and announcements go out through Resend." : "Add RESEND_API_KEY to the hosting environment."}</p>
          </li>
          <li>
            <Badge tone={aiConfigured ? "ok" : "mute"}>{aiConfigured ? "AI drafting is on" : "AI drafting is off"}</Badge>
            <p className="mt-1 text-[12.5px] text-parchment/50">{aiConfigured ? "The mail desk can draft announcements." : "Add ANTHROPIC_API_KEY to turn on drafts in the mail desk."}</p>
          </li>
          <li>
            <Badge tone={masterKey ? "warn" : "ok"}>{masterKey ? "Master key sign-in is on" : "Master key sign-in is off"}</Badge>
            <p className="mt-1 text-[12.5px] text-parchment/50">{masterKey ? "Remove ADMIN_MASTER_KEY once every admin has their own account." : "Everyone signs in with their own account."}</p>
          </li>
        </ul>
      </Panel>
    </div>
  );
}
