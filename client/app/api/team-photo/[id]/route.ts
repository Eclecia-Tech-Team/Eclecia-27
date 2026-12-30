import connect from "@/lib/mongoose";
import CrewPhoto from "@/lib/models/CrewPhoto";

/** An uploaded /team photo. `?size=small` for the windows. Photos never change, so caches may keep them. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f\d]{24}$/i.test(id)) return new Response(null, { status: 404 });
  const size = new URL(request.url).searchParams.get("size") === "small" ? "small" : "full";
  await connect();
  const photo = await CrewPhoto.findById(id).select(`mime ${size}`);
  if (!photo) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(photo[size]), {
    headers: {
      "Content-Type": photo.mime,
      "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
