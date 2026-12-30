import type { Metadata } from "next";
import { TeamView } from "@/components/team/TeamView";
import { TEAM_GROUPS } from "@/constants/team";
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

export default function TeamPage() {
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
      <TeamView groups={TEAM_GROUPS} />
    </>
  );
}
