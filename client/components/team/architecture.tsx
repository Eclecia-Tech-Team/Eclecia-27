/**
 * The drawn theatre of the team page: storeys of curtained boxes under a
 * scalloped pelmet, like the front of an old Calcutta playhouse. Kept free of
 * religious architecture on purpose: no spires, domes, shrine niches or
 * temple carving.
 *
 * Everything is plotted once at module load and shared through <use>, so
 * eighty boxes cost eighty references rather than eighty drawings.
 */

const f = (n: number) => Math.round(n * 100) / 100;

/** The window opening, in its own 100 x 136 box. */
const OPEN = { w: 100, h: 136 };

/** Round-headed opening, like a theatre box. */
function boxArch(grow = 0) {
  const r = 46 + grow;
  const base = OPEN.h + (grow ? 2 : 0);
  return `M${f(50 - r)} ${base}V50A${f(r)} ${f(44 + grow)} 0 0 1 ${f(50 + r)} 50V${base}Z`;
}

const ARCH = boxArch();
const ARCH_OUTER = boxArch(2.8);

/** Stage-light fan in the corner beside the arch, drawn from 0,0 down and right. */
const FAN = [8, 26, 45, 64, 82]
  .map((deg) => {
    const t = (deg * Math.PI) / 180;
    const far = deg === 45 ? 21 : deg === 26 || deg === 64 ? 19 : 22;
    return `M${f(8 * Math.cos(t))} ${f(8 * Math.sin(t))}L${f(far * Math.cos(t))} ${f(far * Math.sin(t))}`;
  })
  .join("");

/** One drawn-back curtain on the left of the box, tied at waist height. */
function Drape() {
  return (
    <g>
      {/* dyed by the storey (currentColor), then shaded into folds */}
      <path d="M4 136V50C4 36 11 22 24 13C25 40 22 66 9 88C13 104 15 120 15 136Z" fill="currentColor" />
      <path d="M4 136V50C4 36 11 22 24 13C25 40 22 66 9 88C13 104 15 120 15 136Z" fill="url(#tm-velvet)" />
      <path className="tm-fold" d="M9 40C9 58 8 74 6 87M15 24C16 48 13 70 7.5 87M20 17C21 44 18 68 9 87M7 92C9 106 10 122 10 136M5.5 93C6 108 6.5 122 6.5 136" />
      <path className="tm-hem" d="M24 13C25 40 22 66 9 88C13 104 15 120 15 136" />
      <path className="tm-tie" d="M4 85C6 88 8 89 11 88.5" />
    </g>
  );
}

/** Shared symbols. Render once per page, before anything that uses them. */
export function StoneDefs() {
  return (
    <svg className="tm-defs" aria-hidden focusable="false">
      <defs>
        {/* Clips the portrait to the arch at any size. */}
        <clipPath id="tm-arch" clipPathUnits="objectBoundingBox">
          <path d={ARCH} transform={`scale(${1 / OPEN.w} ${1 / OPEN.h})`} />
        </clipPath>

        <linearGradient id="tm-velvet" x1="0" x2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.6" />
          <stop offset="0.3" stopColor="#000" stopOpacity="0" />
          <stop offset="0.5" stopColor="#000" stopOpacity="0.36" />
          <stop offset="0.75" stopColor="#fff" stopOpacity="0.1" />
          <stop offset="1" stopColor="#000" stopOpacity="0.34" />
        </linearGradient>
        <linearGradient id="tm-swag" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4a110e" />
          <stop offset="0.65" stopColor="#8d2620" />
          <stop offset="1" stopColor="#a5322a" />
        </linearGradient>

        {/* The box front: 132 x 164, opening at 16,14. */}
        <symbol id="tm-frame" viewBox="0 0 132 164" overflow="visible">
          {/* painted panel round the arch, and the pilasters */}
          <path className="tm-panel" d={`M-6 136V-6H106V136Z${ARCH}`} fillRule="evenodd" transform="translate(16 14)" />
          <path className="tm-pilaster" d="M0 26H9V150H0ZM123 26H132V150H123Z" />
          {/* pilasters, shared with the neighbouring window */}
          <g className="tm-line-soft">
            <path d="M3 26V148M129 26V148M6 26V148M126 26V148" />
            <path d="M0 22H10M0 26H10M122 22H132M122 26H132M0 148H10M122 148H132" />
            <path d="M0 60H9M123 60H132M0 64H9M123 64H132" />
          </g>
          <path className="tm-line" d="M10 150V8H122V150" />
          <path className="tm-line" d={ARCH_OUTER} transform="translate(16 14)" />
          <path className="tm-line-bright" d={ARCH} transform="translate(16 14)" />
          {/* curtains drawn back either side of whoever is in the box */}
          <g transform="translate(16 14)">
            <Drape />
            <g transform="translate(100 0) scale(-1 1)">
              <Drape />
            </g>
          </g>
          <path className="tm-line-bright" d={ARCH} transform="translate(16 14)" />
          {/* corner fans */}
          <g className="tm-line">
            <path d={`M8 0A8 8 0 0 1 0 8${FAN}`} transform="translate(10 8)" />
            <path d={`M8 0A8 8 0 0 1 0 8${FAN}`} transform="translate(122 8) scale(-1 1)" />
          </g>
          {/* sill, running through into the next window */}
          <path className="tm-line" d="M0 152H132M0 160H132" />
          <path className="tm-line-soft" d="M0 156H132" strokeDasharray="1.5 3.5" />
        </symbol>
      </defs>
    </svg>
  );
}

/** The box front on its own; the portrait sits behind it. */
export function WindowFrame() {
  return (
    <svg className="tm-frame" viewBox="0 0 132 164" aria-hidden focusable="false">
      <use href="#tm-frame" />
    </svg>
  );
}

/** The close-up's box: the same front with a beaded border and its own pelmet. */
export function GrandFrame() {
  return (
    <>
      <svg className="tm-frame" viewBox="0 0 132 164" aria-hidden focusable="false">
        <use href="#tm-frame" />
        <path className="tm-dots" d="M13 148V11H119V148" />
      </svg>
      <PelmetDrawing c={PELMET_GRAND} className="tm-grand-eave" />
    </>
  );
}

/** One bowed pelmet, plotted for a given width so its swags never stretch. */
function plotPelmet(W: number, rise: number, swags: number) {
  const depth = 44 * (W < 600 ? 0.62 : 1);
  const H = rise + depth;
  const y = (x: number, off: number) => {
    const u = (x - W / 2) / (W / 2);
    return off + rise * u * u;
  };
  const curve = (off: number) => `M0 ${f(y(0, off))}Q${W / 2} ${f(off * 2 - y(0, off))} ${W} ${f(y(W, off))}`;
  const size = W / swags;
  const row = Array.from({ length: swags }, (_, i) => {
    const x = (i + 0.5) * size;
    const slope = (4 * rise * (x - W / 2)) / (W * W) * 2;
    return { x: f(x), y: f(y(x, depth * 0.24)), a: f((Math.atan(slope) * 180) / Math.PI) };
  });
  const p = size / 2;
  const h = depth * 0.62;
  /** Hanging curve of the cloth; k = 1 is the hem, smaller k the folds above it. */
  const hang = (k: number) =>
    `M${f(-p)} 0C${f(-p * 0.86)} ${f(h * 0.62 * k)} ${f(-p * 0.45)} ${f(h * k)} 0 ${f(h * k)}C${f(p * 0.45)} ${f(h * k)} ${f(p * 0.86)} ${f(h * 0.62 * k)} ${f(p)} 0`;
  return {
    W,
    H,
    fill: `${curve(0)}V${H}H0Z`,
    deep: depth * 0.9,
    shade: [0, 0.02, 0.04].map((k) => curve(depth * (0.98 + k))),
    lines: [curve(0.8), curve(depth * 0.14), curve(depth * 0.24)],
    lower: [curve(depth * 0.9), curve(depth - 0.8)],
    swag: `${hang(1)}Z`,
    hem: hang(1),
    folds: hang(0.72) + hang(0.42),
    tassel: `M${f(-p)} 0V${f(h * 0.62)}`,
    bob: { x: f(-p), y: f(h * 0.74), r: f(h * 0.12) },
    row,
  };
}

const PELMET_WIDE = plotPelmet(1240, 58, 31);
const PELMET_NARROW = plotPelmet(390, 24, 13);
const PELMET_GRAND = plotPelmet(400, 34, 13);

function PelmetDrawing({ c, className }: { c: typeof PELMET_WIDE; className: string }) {
  return (
    <svg className={className} viewBox={`0 0 ${c.W} ${c.H}`} aria-hidden focusable="false">
      <path d={c.fill} className="tm-stone-fill" />
      {/* shade the eave throws on the wall */}
      {c.shade.map((d, i) => (
        <path key={d} d={d} className="tm-eave-shade" strokeWidth={c.deep * (1 - i * 0.28)} />
      ))}
      {c.lines.map((d) => (
        <path key={d} d={d} className="tm-line-bright" />
      ))}
      {c.row.map((r) => (
        <g key={r.x} transform={`translate(${r.x} ${r.y}) rotate(${r.a})`}>
          <path d={c.swag} fill="url(#tm-swag)" />
          <path d={c.folds} className="tm-fold" />
          <path d={c.hem} className="tm-hem" />
          <path d={c.tassel} className="tm-hem" />
          <ellipse cx={c.bob.x} cy={c.bob.y} rx={c.bob.r * 0.7} ry={c.bob.r} className="tm-bob" />
        </g>
      ))}
      {c.lower.map((d) => (
        <path key={d} d={d} className="tm-line" />
      ))}
    </svg>
  );
}

export function Pelmet() {
  return (
    <div className="tm-pelmet">
      <PelmetDrawing c={PELMET_WIDE} className="tm-only-wide" />
      <PelmetDrawing c={PELMET_NARROW} className="tm-only-narrow" />
    </div>
  );
}
