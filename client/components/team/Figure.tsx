/* eslint-disable @next/next/no-img-element */
"use client";

import { useState } from "react";
import type { TeamPerson } from "@/constants/team";

/** Uploads come in two sizes; Cloudinary originals can be any size, so ask for a face-centred crop of the arch. */
function sized(src: string, width: number) {
  if (src.startsWith("/api/team-photo/")) return width > 420 ? src : `${src}?size=small`;
  if (!src.includes("res.cloudinary.com") || !src.includes("/image/upload/")) return src;
  return src.replace("/image/upload/", `/image/upload/f_auto,q_auto,c_fill,g_face,w_${width},h_${Math.round(width * 1.36)}/`);
}

const initials = (name: string) => {
  const parts = name.trim().split(/\s+/);
  return `${parts[0]?.[0] ?? ""}${parts.length > 1 ? parts[parts.length - 1][0] : ""}`.toUpperCase();
};

/** Whoever stands in the window: their photo, or a drawn curtain with initials when there is none. */
export function Figure({ person, large = false }: { person: TeamPerson; large?: boolean }) {
  const [broken, setBroken] = useState<string | null>(null);

  if (!person.photo || broken === person.photo) {
    return (
      <span className="tm-curtain" aria-hidden>
        <span>{initials(person.name)}</span>
      </span>
    );
  }
  return (
    <img
      src={sized(person.photo, large ? 880 : 420)}
      alt=""
      loading={large ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
      onError={() => setBroken(person.photo!)}
      // A photo that failed before hydration never fires onError here.
      ref={(img) => {
        if (img?.complete && !img.naturalWidth) setBroken(person.photo!);
      }}
      className="tm-photo"
    />
  );
}
