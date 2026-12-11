import { ap } from "@/lib/admin/path";
/** Install manifest for the control room: opens straight on /admin, full screen, on a phone's home screen. */
export function GET() {
  return Response.json(
    {
      id: ap("/admin"),
      name: "Eclecia'27 Control Room",
      short_name: "Control Room",
      description: "Run Eclecia'27: check-in, registrations, payments, events.",
      start_url: ap("/admin"),
      scope: ap("/admin/"),
      display: "standalone",
      orientation: "portrait",
      background_color: "#07080a",
      theme_color: "#07080a",
      icons: [
        { src: "/icons/android-chrome-192x192.png", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/icons/android-chrome-512x512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      ],
      shortcuts: [
        { name: "Check-in", url: ap("/admin/checkin") },
        { name: "Payments", url: ap("/admin/payments") },
      ],
    },
    { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" } },
  );
}
