"use server";

import Anthropic from "@anthropic-ai/sdk";
import { guard } from "@/lib/admin/session";
import { audit } from "@/lib/admin/audit";
import type { ActionResult } from "./events";

const SYSTEM = `You draft announcement emails for Eclecia'27, the annual cultural fest of Heritage Institute of Technology, Kolkata (15 to 17 January 2027). They go from the organising team to participants, campus ambassadors or fellow organisers, inside a fixed festival email frame that already shows the fest name, so write only a subject and a message body.

Voice: warm, clear and brisk, the way a well-organised student committee writes. Plain words, short paragraphs, the practical details first. No hype, no exclamation marks in a row, no emoji unless the brief asks.

Only state facts given in the brief. Where a needed detail is missing (a time, a venue, a link, a deadline), put a clearly marked gap such as [TIME] or [LINK] for the organiser to fill, never an invented value.

The body uses light markup: a blank line starts a new paragraph; "# " starts a heading; lines starting "- " are bullets; **bold**; [label](https://link); and a line that is only [[Button label | https://link]] becomes a button. Per-recipient placeholders may be used exactly as written, and only the ones the brief says are available.

Reply in exactly this shape and nothing else:
SUBJECT: <one line, under 90 characters>

<the body>`;

/** Draft a subject and body from a short brief. Off unless ANTHROPIC_API_KEY is set. */
export async function draftMail(input: { brief: string; placeholders: string[]; audience: string; current?: string }): Promise<ActionResult<{ subject: string; body: string }>> {
  const g = await guard("mail", true);
  if (!g.ok) return g;
  if (!process.env.ANTHROPIC_API_KEY) return { ok: false, error: "AI drafting isn't set up. Add ANTHROPIC_API_KEY to the hosting environment." };
  const brief = String(input.brief ?? "").trim();
  if (brief.length < 8 || brief.length > 2000) return { ok: false, error: "Describe the email in a sentence or two (up to 2000 characters)." };
  const placeholders = (input.placeholders ?? []).filter((p) => /^\{\{[a-zA-Z]+\}\}$/.test(p)).slice(0, 12);
  const current = String(input.current ?? "").slice(0, 20000);

  const client = new Anthropic();
  try {
    const response = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      output_config: { effort: "low" },
      // If the model declines, the API retries the same request on a fallback model.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: [
            `Audience: ${String(input.audience ?? "").slice(0, 120) || "participants"}`,
            `Placeholders available: ${placeholders.length ? placeholders.join(" ") : "none"}`,
            current ? `Current draft to improve (keep its facts):\n${current}` : "",
            `Brief from the organiser:\n${brief}`,
          ]
            .filter(Boolean)
            .join("\n\n"),
        },
      ],
    });
    if (response.stop_reason === "refusal") return { ok: false, error: "The assistant declined that brief. Reword it and try again." };
    const text = response.content
      .map((b) => (b.type === "text" ? b.text : ""))
      .join("")
      .trim();
    const m = text.match(/^SUBJECT:\s*(.+)\n+([\s\S]+)$/);
    if (!m) return { ok: false, error: "The draft came back in an odd shape. Try again." };
    await audit(g.admin, "drafted mail with AI", m[1].trim().slice(0, 150));
    return { ok: true, subject: m[1].trim().slice(0, 150), body: m[2].trim() };
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) return { ok: false, error: "The AI key was rejected. Check ANTHROPIC_API_KEY." };
    if (error instanceof Anthropic.RateLimitError) return { ok: false, error: "The AI service is busy. Try again in a minute." };
    if (error instanceof Anthropic.APIError) return { ok: false, error: `The AI service returned an error (${error.status ?? "network"}). Try again.` };
    throw error;
  }
}
