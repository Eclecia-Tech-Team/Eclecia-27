import { adminPath } from "@/lib/admin/path";
/**
 * The smallest service worker that makes the control room installable. It
 * caches nothing on purpose: every screen here must show live data.
 */
export function GET() {
  return new Response(`self.addEventListener("install",()=>self.skipWaiting());self.addEventListener("activate",(e)=>e.waitUntil(self.clients.claim()));self.addEventListener("fetch",()=>{});`, {
    headers: { "Content-Type": "application/javascript", "Cache-Control": "no-cache", "Service-Worker-Allowed": `${adminPath()}/` },
  });
}
