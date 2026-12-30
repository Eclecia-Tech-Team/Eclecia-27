import type { Metadata } from "next";
import { TeamView } from "@/components/team/TeamView";
import { getTeamGroups } from "@/lib/crew";
import { getBreadcrumbJsonLd, ROUTES } from "@/constants/seo";

const route = ROUTES.find((r) => r.path === "/team")!;

export const metadata: Metadata = {
  title: route.title,
  description: route.description,
  alternates: {
    canonical: "/team",
  },
  openGraph: {
    title: route.title,
    description: route.description,
    url: "/team",
    type: "website",
  },
};

/** Edits in the panel redraw the page at once; this only covers changes made some other way. */
export const revalidate = 300;

export default async function TeamPage() {
  const groups = await getTeamGroups();
  const breadcrumbJsonLd = getBreadcrumbJsonLd(
    "/team",
    process.env.NEXT_PUBLIC_SITE_URL,
  );

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <TeamView groups={groups} />
    </>
  );
}
