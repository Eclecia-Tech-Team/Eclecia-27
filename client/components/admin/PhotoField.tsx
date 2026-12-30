/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Button, toast } from "./ui";

/** Sizes the /team page shows photos at; the shape is its arched window. */
const FULL = { w: 880, h: 1197 };
const SMALL = { w: 330, h: 449 };

/** A picked file and how it sits in the window: x and y run 0 to 1 across whatever spills out. */
export interface PickedPhoto {
  image: HTMLImageElement;
  url: string;
  zoom: number;
  x: number;
  y: number;
}

/** Where the photo lands in a box of this size. */
function place({ image, zoom, x, y }: PickedPhoto, box: { w: number; h: number }) {
  const scale = Math.max(box.w / image.naturalWidth, box.h / image.naturalHeight) * zoom;
  const w = image.naturalWidth * scale;
  const h = image.naturalHeight * scale;
  return { w, h, left: (box.w - w) * x, top: (box.h - h) * y };
}

const encode = (canvas: HTMLCanvasElement, type: string, quality: number) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality));

async function render(photo: PickedPhoto, box: { w: number; h: number }, type: string) {
  const canvas = document.createElement("canvas");
  canvas.width = box.w;
  canvas.height = box.h;
  const ctx = canvas.getContext("2d")!;
  // Transparent PNGs become JPEG in some browsers: give them the page's dark, not black holes.
  ctx.fillStyle = "#07171d";
  ctx.fillRect(0, 0, box.w, box.h);
  ctx.imageSmoothingQuality = "high";
  const p = place(photo, box);
  ctx.drawImage(photo.image, p.left, p.top, p.w, p.h);
  return encode(canvas, type, 0.82);
}

/** Crops and shrinks the photo here, so the server only ever stores what the page shows. */
export async function photoUpload(photo: PickedPhoto): Promise<FormData> {
  // Safari can't write WebP and hands back a PNG instead.
  const probe = await render(photo, { w: 8, h: 11 }, "image/webp");
  const type = probe?.type === "image/webp" ? "image/webp" : "image/jpeg";
  const [full, small] = await Promise.all([render(photo, FULL, type), render(photo, SMALL, type)]);
  if (!full || !small) throw new Error("The photo couldn't be prepared");
  const form = new FormData();
  form.set("full", full, "full");
  form.set("small", small, "small");
  return form;
}

const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** Photo picker with the page's own window as the preview: drag to position, slide to zoom. */
export function PhotoField({ src, picked, onPick, onSrc }: { src: string; picked: PickedPhoto | null; onPick: (p: PickedPhoto | null) => void; onSrc: (src: string) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const from = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const [linking, setLinking] = useState(false);
  const url = picked?.url;
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  const pick = (f: File | undefined) => {
    if (!f) return;
    const next = URL.createObjectURL(f);
    const image = new Image();
    image.onload = () => onPick({ image, url: next, zoom: 1, x: 0.5, y: 0.3 });
    image.onerror = () => {
      URL.revokeObjectURL(next);
      toast("This browser can't open that photo. Try a JPG or PNG.", "bad");
    };
    image.src = next;
  };

  const nudge = (dx: number, dy: number, start = picked) => {
    if (!picked || !start || !box.current) return;
    const size = { w: box.current.clientWidth, h: box.current.clientHeight };
    const p = place(picked, size);
    const spillX = p.w - size.w;
    const spillY = p.h - size.h;
    onPick({ ...picked, x: spillX > 0.5 ? clamp(start.x - dx / spillX) : picked.x, y: spillY > 0.5 ? clamp(start.y - dy / spillY) : picked.y });
  };
  const drag = (e: PointerEvent) => {
    if (from.current && picked) nudge(e.clientX - from.current.px, e.clientY - from.current.py, { ...picked, x: from.current.x, y: from.current.y });
  };

  const shown = picked && place(picked, { w: 100, h: (100 * FULL.h) / FULL.w });
  const tall = (100 * FULL.h) / FULL.w;

  return (
    <div className="adm-photo">
      <div
        ref={box}
        className="adm-photo-window"
        data-live={picked ? "" : undefined}
        tabIndex={picked ? 0 : undefined}
        role={picked ? "group" : undefined}
        aria-label={picked ? "Photo position. Drag, or use the arrow keys." : undefined}
        onPointerDown={(e) => {
          if (!picked) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          from.current = { px: e.clientX, py: e.clientY, x: picked.x, y: picked.y };
        }}
        onPointerMove={drag}
        onPointerUp={() => (from.current = null)}
        onPointerCancel={() => (from.current = null)}
        onKeyDown={(e) => {
          const by = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, -6], ArrowDown: [0, 6] }[e.key];
          if (!picked || !by) return;
          e.preventDefault();
          nudge(by[0], by[1]);
        }}
      >
        {picked && shown ? (
          <img src={picked.url} alt="" draggable={false} style={{ width: `${shown.w}%`, height: `${(shown.h / tall) * 100}%`, left: `${shown.left}%`, top: `${(shown.top / tall) * 100}%` }} />
        ) : src ? (
          <img key={src} src={src} alt="" className="inset-0 h-full w-full object-cover" style={{ objectPosition: "50% 30%" }} />
        ) : (
          <span>No photo: the curtain stays down, with their initials</span>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col items-start gap-3">
        <span className="adm-label">Photo</span>
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => file.current?.click()}>{src || picked ? "Change photo" : "Upload photo"}</Button>
          {(src || picked) && (
            <Button
              variant="ghost"
              onClick={() => {
                // Dropping a new pick goes back to the saved photo; a second press removes that too.
                if (picked) onPick(null);
                else onSrc("");
              }}
            >
              {picked && src ? "Undo" : "Remove"}
            </Button>
          )}
        </div>
        {picked ? (
          <label className="flex w-full max-w-[15rem] flex-col gap-1.5 text-[12.5px] text-parchment/60">
            Zoom
            <input type="range" min={1} max={3} step={0.02} value={picked.zoom} className="w-full accent-[#d9a441]" onChange={(e) => onPick({ ...picked, zoom: Number(e.target.value) })} />
            Drag the photo to place their face.
          </label>
        ) : linking || (src && !src.startsWith("/")) ? (
          <input className="adm-input" aria-label="Photo link" placeholder="https://…" value={src.startsWith("/") ? "" : src} onChange={(e) => onSrc(e.target.value)} />
        ) : (
          <button type="button" className="adm-link text-[12.5px]" onClick={() => setLinking(true)}>
            Use a link instead
          </button>
        )}
      </div>
    </div>
  );
}
