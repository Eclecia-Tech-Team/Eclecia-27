import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/common/Header";
import { SiteFooter } from "@/components/common/Footer";
import { TransitionLink } from "@/components/common/TransitionLink";
import { getPublicResults } from "@/lib/results";
import { getSettings } from "@/lib/settings";
import "@/styles/event-page.css";

export const dynamic = "force-dynamic";

/**
 * Temporarily off: /results answers with the site's 404 whatever the control room's switch says,
 * and asks search engines not to index it. Flip to true to bring the page back.
 */
const RESULTS_LAUNCHED = false;

export const metadata: Metadata = {
  title: "Results: Eclecia'27 | Heritage Institute of Technology, Kolkata",
  description: "Winners of every event at Eclecia'27, the annual cultural fest of Heritage Institute of Technology, Kolkata.",
  alternates: { canonical: "/results" },
  robots: { index: false, follow: false },
};

export default async function ResultsPage() {
  // Organisers can hide this page from the control room until they are ready.
  if (!RESULTS_LAUNCHED || !(await getSettings()).resultsPublic) notFound();
  const worlds = await getPublicResults();
  const count = worlds.reduce((n, w) => n + w.events.length, 0);

  return (
    <div className="relative flex min-h-screen flex-col bg-[#04070a] text-parchment">
      <div aria-hidden className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_50%_-10%,rgba(217,164,65,0.13),transparent_55%)]" />
      <SiteHeader />
      <main className="relative z-10 mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-28 md:px-8 md:pt-40">
        <header className="text-center">
          <p className="font-taiganja text-[11px] uppercase tracking-[0.3em] text-gold md:text-[12px]">
            Eclecia<span className="font-display tracking-normal">’</span>27 · The honours
          </p>
          <h1 className="mt-4 font-display text-[52px] font-semibold leading-[0.95] tracking-[-0.02em] md:text-[92px]">Results</h1>
          <p className="mx-auto mt-5 max-w-[48ch] text-[15px] leading-relaxed text-parchment/70 md:text-[17px]">
            {count ? `Winners of ${count} event${count === 1 ? "" : "s"} so far. More appear here as each one is announced.` : "Nothing has been announced yet. Winners appear here as each event wraps up."}
          </p>
        </header>

        {worlds.map((w) => (
          <section key={w.world} className="mt-16 md:mt-24" aria-label={w.world}>
            <div className="flex items-baseline gap-4">
              <h2 className="font-nasyhama text-[28px] leading-none text-gold md:text-[38px]">{w.world}</h2>
              <span aria-hidden className="h-px flex-1 bg-gradient-to-r from-gold/45 to-transparent" />
              <span className="ev-label">
                {w.events.length} event{w.events.length === 1 ? "" : "s"}
              </span>
            </div>
            <div className="mt-8 grid gap-x-10 gap-y-12 md:grid-cols-2">
              {w.events.map((e) => (
                <article key={e.slug} className="min-w-0">
                  <TransitionLink href={`/events/${e.slug}#results`} className="group inline-flex items-baseline gap-2">
                    <h3 className="font-display text-[27px] font-semibold leading-tight text-parchment transition-colors group-hover:text-gold md:text-[31px]">{e.name}</h3>
                    <span aria-hidden className="text-gold/70 transition-transform group-hover:translate-x-0.5">
                      →
                    </span>
                  </TransitionLink>
                  <ol role="list" className="mt-4 border-t border-gold/20">
                    {e.entries.map((r, i) => (
                      <li key={i} className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)] gap-4 border-b border-gold/12 py-3.5">
                        <span className={`ev-label pt-1 ${i === 0 ? "!text-gold" : ""}`}>{r.place}</span>
                        <div className="min-w-0">
                          <p className={`font-display font-semibold leading-tight ${i === 0 ? "text-[23px] text-parchment" : "text-[19px] text-parchment/85"}`}>{r.headline}</p>
                          {r.names.length > 0 && <p className="mt-1 text-[13.5px] leading-snug text-parchment/60">{r.names.join(", ")}</p>}
                          {r.note && <p className="mt-1 text-[13px] italic text-parchment/50">{r.note}</p>}
                        </div>
                      </li>
                    ))}
                  </ol>
                </article>
              ))}
            </div>
          </section>
        ))}
      </main>
      <SiteFooter />
    </div>
  );
}
