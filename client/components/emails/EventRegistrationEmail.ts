import { esc, getEmailLayout } from "./EmailLayout";

interface EventRegistrationEmailProps {
  participantName: string;
  eventName: string;
  category: string;
  registrationCode: string;
  /** Pay links open the event page, where the registration and its Pay now button are. */
  eventSlug: string;
  /** Team events: members needed before the leader can pay. */
  minMembers?: number;
  isPayer: boolean;
  isPaidEvent: boolean;
  teamName?: string;
  isTeamLeader?: boolean;
  teamCode?: string;
  venue?: string;
  schedule?: string;
}

/**
 * Registration confirmation, sent on registering for an event (solo or team).
 * Plain words throughout. For a paid event it says clearly that the place is
 * booked but the payment is yet to be verified: payments go through an outside
 * provider and are checked once a day, so it can take 24 to 48 hours to show
 * as verified on the profile dashboard.
 */
export function getEventRegistrationEmailHtml({
  participantName,
  eventName,
  category,
  registrationCode,
  eventSlug,
  minMembers,
  isPayer,
  isPaidEvent,
  teamName,
  isTeamLeader = false,
  teamCode,
  venue = "To be announced",
  schedule = "15–17 January 2027 (exact time to be announced)",
}: EventRegistrationEmailProps): string {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.eclecia-hitk.in").replace(/\/+$/, "");
  const profileUrl = `${siteUrl}/profile`;
  const eventUrl = `${siteUrl}/events/${encodeURIComponent(eventSlug)}`;
  const fillFirst = teamName && minMembers && minMembers > 1 ? `Your team needs at least ${minMembers} members before you can pay, so share the team code first. ` : "";
  const row = (label: string, value: string, style = "color: #ffffff;") => `
        <tr>
          <td style="padding: 6px 0; font-size: 13px; color: rgba(236,228,210,0.6); width: 40%;">${label}</td>
          <td style="padding: 6px 0; font-size: 14px; ${style}">${value}</td>
        </tr>`;
  const code = "font-family: 'Courier New', monospace; font-size: 15px; font-weight: bold; letter-spacing: 0.12em;";

  const payment = !isPaidEvent
    ? `<div style="margin: 20px 0; padding: 16px 20px; background: rgba(110,231,183,0.06); border-left: 3px solid #6ee7b7;">
      <p style="margin: 0 0 6px; font-size: 12px; font-weight: bold; color: #6ee7b7; letter-spacing: 0.12em; text-transform: uppercase;">No fee to pay</p>
      <p style="margin: 0; font-size: 14px; line-height: 22px; color: #ece4d2;">This event is free, so your place is confirmed. There's nothing else you need to do.</p>
    </div>`
    : isPayer
      ? `<div style="margin: 20px 0; padding: 16px 20px; background: rgba(255,216,117,0.07); border-left: 3px solid #ffd875;">
      <p style="margin: 0 0 6px; font-size: 12px; font-weight: bold; color: #ffd875; letter-spacing: 0.12em; text-transform: uppercase;">Payment yet to be verified</p>
      <p style="margin: 0 0 10px; font-size: 14px; line-height: 22px; color: #ece4d2;">
        Your registration is confirmed, but your payment is yet to be verified. ${teamName ? "As team leader, you pay for your whole team. " : ""}${fillFirst}To pay, open <a href="${eventUrl}" style="color: #ffd875;">your registration on the event page</a>, press Pay now there and enter your registration ID <strong style="color: #ffd875;">${esc(registrationCode)}</strong>.
      </p>
      <p style="margin: 0 0 14px;">
        <a href="${eventUrl}" style="display: inline-block; padding: 10px 22px; background: #d9a441; color: #0a0a0a; font-size: 13px; font-weight: bold; letter-spacing: 0.12em; text-transform: uppercase; text-decoration: none;">View registration &amp; pay</a>
      </p>
      <p style="margin: 0; font-size: 14px; line-height: 22px; color: #ece4d2;">
        Payment confirmation is processed within <strong>24 to 48 hours</strong> of paying. You can see whether your payment is verified on your <strong>profile dashboard</strong>, in the Events tab.
      </p>
    </div>`
      : `<div style="margin: 20px 0; padding: 16px 20px; background: rgba(255,216,117,0.07); border-left: 3px solid #ffd875;">
      <p style="margin: 0 0 6px; font-size: 12px; font-weight: bold; color: #ffd875; letter-spacing: 0.12em; text-transform: uppercase;">Payment yet to be verified</p>
      <p style="margin: 0 0 10px; font-size: 14px; line-height: 22px; color: #ece4d2;">
        You've joined the team, but the team's payment is yet to be verified. Your team leader pays for the whole team with their registration ID, so you don't need to pay.
      </p>
      <p style="margin: 0; font-size: 14px; line-height: 22px; color: #ece4d2;">
        Payment confirmation is processed within <strong>24 to 48 hours</strong> of your leader paying. You can see whether it's verified on your <strong>profile dashboard</strong>, in the Teams tab.
      </p>
    </div>`;

  const content = `
    <p style="margin: 0 0 16px; font-size: 16px; line-height: 26px; color: #ece4d2;">
      Hi <strong style="color: #ffd875;">${esc(participantName)}</strong>,
    </p>

    <p style="margin: 0 0 20px; font-size: 15px; line-height: 26px; color: rgba(236,228,210,0.85);">
      You're registered for <strong>${esc(eventName)}</strong> (${esc(category)}) at Eclecia'27.${isPaidEvent ? (isPayer ? " Your payment is yet to be verified: details below." : " Your team's payment is yet to be verified: details below.") : ""}
    </p>

    <div style="margin: 24px 0; padding: 22px; background: #0c1117; border: 1px solid rgba(217,164,65,0.4);">
      <p style="margin: 0 0 14px; padding-bottom: 8px; font-size: 12px; font-weight: bold; letter-spacing: 0.12em; color: #ffd875; text-transform: uppercase; border-bottom: 1px solid rgba(217,164,65,0.2);">
        Your registration
      </p>
      <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
        ${row("Event", esc(eventName), "color: #ffffff; font-weight: bold;")}
        ${row("Category", esc(category), "color: #ffd875;")}
        ${row("Registration ID", esc(registrationCode), `${code} color: #ffd875;`)}
        ${teamName ? row("Team", `${esc(teamName)}${isTeamLeader ? ' <span style="color:#6ee7b7; font-size:12px;">(you lead)</span>' : ""}`, "color: #ffffff; font-weight: bold;") : ""}
        ${teamCode ? row("Team code", esc(teamCode), `${code} color: #6ee7b7;`) : ""}
        ${teamCode && isTeamLeader ? `<tr><td></td><td style="padding: 0 0 6px; font-size: 12px; color: rgba(236,228,210,0.6);">Share this code so your teammates can join.</td></tr>` : ""}
        ${isPaidEvent ? row("Payment", "Yet to be verified", "color: #ffd875; font-weight: bold;") : ""}
        ${row("Venue", esc(venue), "color: #ece4d2;")}
        ${row("Date and time", esc(schedule), "color: #ece4d2;")}
      </table>
    </div>

    ${payment}

    <div style="margin: 20px 0; padding: 16px 20px; background: rgba(217,164,65,0.06); border-left: 3px solid #6ee7b7;">
      <p style="margin: 0 0 6px; font-size: 12px; font-weight: bold; color: #6ee7b7; letter-spacing: 0.12em; text-transform: uppercase;">
        On the day
      </p>
      <p style="margin: 0; font-size: 14px; line-height: 22px; color: #ece4d2;">
        Complete your profile to get your entry pass with its QR code on your profile dashboard. Show the QR code at the gate to get in.
      </p>
    </div>
  `;

  return getEmailLayout({
    previewText: isPaidEvent ? `Registered for ${eventName}. Payment yet to be verified.` : `You're registered for ${eventName} at Eclecia'27.`,
    badge: isPaidEvent ? "PAYMENT YET TO BE VERIFIED" : "REGISTRATION CONFIRMED",
    headline: isPaidEvent ? "Registration confirmed, payment yet to be verified" : "Registration confirmed",
    subheadline: `${eventName} · Eclecia'27`,
    content,
    actionButton: {
      label: "Open your profile dashboard",
      url: profileUrl,
    },
    footerNote: "Eclecia'27 &bull; Heritage Institute of Technology &bull; 15–17 January 2027",
    siteUrl,
  });
}
