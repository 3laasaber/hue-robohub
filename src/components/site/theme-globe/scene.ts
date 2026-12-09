/**
 * The miniature world inside the theme switch: a BuildX robotics lab at the edge of a field below
 * soft hills, drawn as pixel art on tiny canvases (one per depth layer, so each slides by a fraction
 * of a pixel for parallax) and lit for any moment between sunrise (n = 0) and night (n = 1).
 *
 * Nothing here touches the DOM: `renderLayers` paints the low-resolution layers for a time and a night
 * amount; `compose` puts them on the visible canvas with the soft lights (sun and moon glow, lit
 * windows, LEDs, the robot's eyes) drawn smoothly on top of the crisp pixels.
 */

export const W = 60;
export const H = 26;
/** Extra columns each layer has on both sides, so sliding it never shows an edge. */
export const PAD = 5;
const LW = W + PAD * 2;
export const GROUND_Y = 20;

type RGB = readonly [number, number, number];

const cache = new Map<string, RGB>();
function hex(h: string): RGB {
  let c = cache.get(h);
  if (!c) {
    c = [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    cache.set(h, c);
  }
  return c;
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mix = (a: RGB, b: RGB, t: number): RGB => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];
const css = (c: RGB, a = 1) =>
  a >= 1
    ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`
    : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`;
export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Colours are worked out once per lighting step (the night amount in 1/128ths) and reused. */
const memo = new Map<string, string>();
const Q = 128;
/** A thing lit by the sky: by night it loses most of its colour and light and takes a violet cast. */
function lit(day: string, n: number): string {
  const q = Math.round(n * Q);
  const key = day + q;
  const hit = memo.get(key);
  if (hit) return hit;
  const c = hex(day);
  const g = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  const night: RGB = [
    (g + (c[0] - g) * 0.4) * 0.3 + 16,
    (g + (c[1] - g) * 0.4) * 0.3 + 14,
    (g + (c[2] - g) * 0.4) * 0.3 + 32,
  ];
  const out = css(mix(c, night, q / Q));
  memo.set(key, out);
  return out;
}
/** A colour that has its own day and night values (sky, hills, ground). */
function dn(day: string, night: string, n: number, a = 1): string {
  const q = Math.round(n * Q),
    qa = Math.round(a * 64);
  const key = day + night + q + "/" + qa;
  const hit = memo.get(key);
  if (hit) return hit;
  const out = css(mix(hex(day), hex(night), q / Q), qa / 64);
  memo.set(key, out);
  return out;
}

/** A small repeatable random, so the stars and the ground are the same on every visit. */
function rand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const STARS = (() => {
  const r = rand(7);
  return Array.from({ length: 30 }, () => ({
    x: r() * LW,
    y: r() * 13,
    p: r() * Math.PI * 2,
    s: 0.6 + r() * 1.8,
    big: r() > 0.88,
    hue: r(),
  }));
})();

const starColors = new Map<string, string>();
/** A star's colour at a brightness (16 steps, built once). */
function starColor(col: number[], a: number): string {
  const k = col.join() + Math.round(a * 16);
  let v = starColors.get(k);
  if (!v) {
    v = `rgba(${col[0]},${col[1]},${col[2]},${(Math.round(a * 16) / 16).toFixed(3)})`;
    starColors.set(k, v);
  }
  return v;
}

/* ─── Sprites: one character per pixel, mapped through a palette ───────────────────────────── */

type Pal = Record<string, string>;
function sprite(
  ctx: CanvasRenderingContext2D,
  rows: readonly string[],
  x: number,
  y: number,
  pal: Pal,
  flip = false,
) {
  const w = rows[0].length;
  for (let j = 0; j < rows.length; j++) {
    const row = rows[j];
    for (let i = 0; i < w; i++) {
      const k = row[flip ? w - 1 - i : i];
      if (k === "." || !pal[k]) continue;
      ctx.fillStyle = pal[k];
      ctx.fillRect(x + i, y + j, 1, 1);
    }
  }
}

const CLOUD_A = [
  "...wwww.....", //
  ".wwwwwwwww..",
  "hhwwwwwwwwwh",
  "..hhhhhhhh..",
];
const CLOUD_B = [
  "..www..", //
  "wwwwwwh",
  ".hhhhh.",
];
const BIRD = [
  ["x.x", ".x."],
  [".x.", "x.x"],
];
/** BuildX bot, facing right; frames differ in the legs and arms. */
const BOT = {
  head: [
    "...L.", //
    ".HHHH",
    ".HEHE",
  ],
  walkA: [
    "aBBB.", //
    ".BCBa",
    ".BBB.",
    ".f.f.",
  ],
  walkB: [
    ".BBBa", //
    "aBCB.",
    ".BBB.",
    "f...f",
  ],
  wave: [
    "aBBB.", //
    ".BCB.",
    ".BBB.",
    ".f.f.",
  ],
};

/* ─── The world ─────────────────────────────────────────────────────────────────────────────── */

export type Layers = {
  sky: HTMLCanvasElement;
  far: HTMLCanvasElement;
  mid: HTMLCanvasElement;
  near: HTMLCanvasElement;
  /** Parts that only change with the light, redrawn when it does. */
  skyBase: HTMLCanvasElement;
  hills: HTMLCanvasElement;
  nearBase: HTMLCanvasElement;
  q: number;
};
type LayerName = "sky" | "far" | "mid" | "near";
/** Where the glows go this frame (in scene pixels, before the camera). */
export type Lights = {
  sun: [number, number];
  moon: [number, number];
  spots: { x: number; y: number; r: number; c: string; a: number; layer: LayerName }[];
};

export function makeLayers(): Layers {
  const mk = () => {
    const c = document.createElement("canvas");
    c.width = LW;
    c.height = H;
    return c;
  };
  return {
    sky: mk(),
    far: mk(),
    mid: mk(),
    near: mk(),
    skyBase: mk(),
    hills: mk(),
    nearBase: mk(),
    q: -1,
  };
}

/** The sun and moon, by the night amount: the sun sinks behind the hills as the moon rises over the lab. */
export function bodies(n: number): Pick<Lights, "sun" | "moon"> {
  const s = smooth(clamp01(n));
  return {
    sun: [PAD + lerp(41, 37, s), lerp(6.5, 24, s)],
    moon: [PAD + lerp(30, 26, s), lerp(25, 3.6, s)],
  };
}

/* The lab: an 18-pixel house with a pitched roof, centred on column 13. */
const LAB_C = PAD + 13;
const ROOF_TOP = 5;
const EAVE_Y = 12;
const roofHalf = (y: number) => (y === EAVE_Y ? 10 : 2 + (y - ROOF_TOP) * 1.15);
const WIN_X = [PAD + 6, PAD + 17];
const MAST_X = PAD + 18;
const PRINTER_X = PAD + 36;
const TREE_X = PAD + 50;

/** The robot's walk: from the lab door to the printer, a look at the print, back, a wave, again. */
function botAt(t: number): { x: number; dir: 1 | -1; pose: "walk" | "wave" | "work"; step: number } {
  const from = 12,
    to = 29,
    speed = 3;
  const walk = (to - from) / speed;
  const cycle = walk * 2 + 3 + 2.4;
  const u = t % cycle;
  if (u < walk) return { x: from + u * speed, dir: 1, pose: "walk", step: Math.floor(u * 5) };
  if (u < walk + 3) return { x: to, dir: 1, pose: "work", step: Math.floor(u * 3) };
  if (u < walk * 2 + 3)
    return { x: to - (u - walk - 3) * speed, dir: -1, pose: "walk", step: Math.floor(u * 5) };
  return { x: from, dir: -1, pose: "wave", step: Math.floor(u * 4) };
}

/** The sky's colour bands, top to bottom (two rows each), by day and by night. */
const DAY_SKY = [
  "#3b3462",
  "#584a7d",
  "#7a5f95",
  "#9b76aa",
  "#bb8cba",
  "#d4a1c5",
  "#e5b3cc",
  "#f1c3cf",
  "#f8cfca",
  "#fbdbc2",
];
const NIGHT_SKY = [
  "#07081a",
  "#0c0b21",
  "#131128",
  "#1b152f",
  "#231a35",
  "#2b203a",
  "#33263f",
  "#3b2d44",
  "#443448",
  "#4d3b4c",
];

function paintSky(b: CanvasRenderingContext2D, n: number) {
  for (let y = 0; y < H; y++) {
    const k = Math.min(DAY_SKY.length - 1, y >> 1);
    b.fillStyle = dn(DAY_SKY[k], NIGHT_SKY[k], n);
    b.fillRect(0, y, LW, 1);
    // Where two bands meet, they interlock a pixel at a time.
    if (y > 0 && y % 2 === 0 && k > 0 && y >> 1 === k) {
      b.fillStyle = dn(DAY_SKY[k - 1], NIGHT_SKY[k - 1], n);
      for (let x = (y >> 1) % 2; x < LW; x += 2) b.fillRect(x, y, 1, 1);
    }
  }
}

function paintHills(m: CanvasRenderingContext2D, n: number) {
  m.clearRect(0, 0, LW, H);
  for (let x = 0; x < LW; x++) {
    const top = Math.round(11 + 2.2 * Math.sin(x * 0.12 + 0.4) + 0.9 * Math.sin(x * 0.29 + 1.3));
    for (let y = top; y < GROUND_Y; y++) {
      m.fillStyle = y === top ? dn("#c99abb", "#43375a", n) : dn("#b688ad", "#372d4b", n);
      m.fillRect(x, y, 1, 1);
    }
  }
}

function paintMid(c: CanvasRenderingContext2D, n: number) {
  c.clearRect(0, 0, LW, H);
  const field = [
    ["#e2bf93", "#2c2835"],
    ["#d6b085", "#292431"],
    ["#cba57a", "#25212c"],
  ];
  for (let x = 0; x < LW; x++) {
    const top = Math.round(14.3 + 1.3 * Math.sin(x * 0.18 + 2.1) + 0.8 * Math.sin(x * 0.41 + 0.7));
    for (let y = top; y < GROUND_Y; y++) {
      if (y >= 17) {
        const [d, nn] = field[y - 17];
        c.fillStyle = dn(d, nn, n);
      } else c.fillStyle = y === top ? dn("#a8789f", "#3a304d", n) : dn("#976890", "#2f2840", n);
      c.fillRect(x, y, 1, 1);
    }
  }
  // Furrows in the field.
  c.fillStyle = dn("#c39a6c", "#221e29", n);
  for (let x = 2; x < LW; x += 5) c.fillRect(x + ((x * 3) % 2), 18, 2, 1);
}

/** Everything near that stays put: the ground, the fence, the tree and the lab's walls and roof. */
function paintNearBase(c: CanvasRenderingContext2D, n: number) {
  c.clearRect(0, 0, LW, H);
  const rows = [
    ["#c9a173", "#2a2731"],
    ["#b98f63", "#25222c"],
    ["#aa8357", "#211f28"],
    ["#9c784e", "#1d1b24"],
    ["#8f6e47", "#1a1820"],
    ["#836540", "#17161d"],
  ];
  for (let y = GROUND_Y; y < H; y++) {
    const [d, nn] = rows[y - GROUND_Y];
    c.fillStyle = dn(d, nn, n);
    c.fillRect(0, y, LW, 1);
  }
  // The trodden path from the lab door to the printer.
  c.fillStyle = dn("#dcbb8e", "#312d3a", n);
  c.fillRect(PAD + 11, GROUND_Y, 26, 1);
  c.fillStyle = dn("#cfaa7c", "#2b2833", n);
  for (let x = PAD + 12; x < PAD + 36; x += 2) c.fillRect(x, GROUND_Y + 1, 1, 1);
  // Pebbles and soil.
  const r = rand(11);
  for (let i = 0; i < 46; i++) {
    const x = Math.floor(r() * LW),
      y = GROUND_Y + 1 + Math.floor(r() * 5);
    c.fillStyle = r() > 0.4 ? dn("#6f5233", "#121118", n) : dn("#d7b689", "#2f2c38", n);
    c.fillRect(x, y, 1, 1);
  }

  // A low wooden fence.
  c.fillStyle = dn("#c49468", "#2f2935", n);
  c.fillRect(PAD + 23, 17, 11, 1);
  c.fillRect(PAD + 23, 19, 11, 1);
  c.fillStyle = dn("#a3714b", "#28222d", n);
  for (let x = PAD + 23; x <= PAD + 33; x += 3) c.fillRect(x, 16, 1, 4);

  // The tree: a round crown, lit from the upper left, with a few leaves out of line.
  {
    const cx = TREE_X;
    const half = [2, 3.5, 4.6, 5.3, 5.8, 6, 6, 5.8, 5.2, 4.2, 2.6];
    const tones = [
      ["#93853a", "#353a4c"],
      ["#74692c", "#2a2f3e"],
      ["#5b5222", "#222633"],
      ["#433c19", "#191c27"],
    ];
    for (let j = 0; j < half.length; j++) {
      const y = 5 + j;
      for (let x = Math.ceil(cx - half[j]); x <= Math.floor(cx + half[j]); x++) {
        const s = (x - cx) / 6 + (j - 4) / 6;
        let k = s < -0.55 ? 0 : s < 0.05 ? 1 : s < 0.55 ? 2 : 3;
        const h = (x * 73 + y * 151) % 7;
        if (h === 0) k = Math.max(0, k - 1);
        else if (h === 1) k = Math.min(3, k + 1);
        c.fillStyle = dn(tones[k][0], tones[k][1], n);
        c.fillRect(x, y, 1, 1);
      }
    }
    c.fillStyle = dn("#6b3a22", "#1b131b", n);
    c.fillRect(cx - 1, 15, 2, 5);
    c.fillRect(cx + 1, 16, 2, 1);
    c.fillStyle = dn("#4d2817", "#140e15", n);
    c.fillRect(cx, 15, 1, 5);
  }

  // The lab: roof rows in BuildX navy, siding walls with the blue trim.
  for (let y = ROOF_TOP; y <= EAVE_Y; y++) {
    const hw = roofHalf(y);
    for (let x = 0; x < LW; x++) {
      const d = Math.abs(x + 0.5 - LAB_C);
      if (d > hw) continue;
      const edge = d > hw - 1;
      c.fillStyle =
        y === EAVE_Y
          ? dn("#1f285e", "#221f36", n)
          : edge
            ? dn("#24306f", "#2c2944", n)
            : y % 2
              ? dn("#33449a", "#433e5f", n)
              : dn("#2b3a86", "#3a3654", n);
      c.fillRect(x, y, 1, 1);
    }
  }
  for (let y = EAVE_Y + 1; y < GROUND_Y; y++) {
    c.fillStyle = y === EAVE_Y + 1 ? lit("#3d6fe0", n) : y % 2 ? lit("#f6dcc1", n) : lit("#ecccad", n);
    c.fillRect(LAB_C - 9, y, 18, 1);
  }
  // Shade on the far wall and along the foot.
  c.fillStyle = lit("#dcb795", n);
  c.fillRect(LAB_C + 7, EAVE_Y + 2, 2, GROUND_Y - EAVE_Y - 2);
  // Window frames.
  for (const wx of WIN_X) {
    c.fillStyle = lit("#2a3170", n);
    c.fillRect(wx - 1, 14, 5, 4);
  }
  // Door with its knob.
  c.fillStyle = lit("#2a3170", n);
  c.fillRect(LAB_C - 2, 14, 4, 6);
  c.fillStyle = lit("#1d2152", n);
  c.fillRect(LAB_C - 1, 15, 2, 5);
  c.fillStyle = lit("#f4c55c", n);
  c.fillRect(LAB_C, 17, 1, 1);
  // The antenna mast and its dish.
  c.fillStyle = lit("#8b93ad", n);
  c.fillRect(MAST_X, 4, 1, 5);
  c.fillStyle = lit("#dfe3ee", n);
  c.fillRect(MAST_X + 1, 6, 2, 1);
  c.fillRect(MAST_X + 2, 5, 1, 1);
}

/** Paint every layer for this moment. `t` in seconds, `n` 0 day … 1 night. */
export function renderLayers(L: Layers, t: number, n: number): Lights {
  const spots: Lights["spots"] = [];
  const { sun, moon } = bodies(n);
  const q = Math.round(n * Q);
  const fresh = q !== L.q; // the light changed: redraw the still parts
  L.q = q;
  if (fresh) {
    paintSky(L.skyBase.getContext("2d")!, n);
    paintHills(L.hills.getContext("2d")!, n);
    paintMid(L.mid.getContext("2d")!, n);
    paintNearBase(L.nearBase.getContext("2d")!, n);
  }

  /* Sky: the bands, the stars, the sun and moon, and birds by day. */
  {
    const c = L.sky.getContext("2d")!;
    c.drawImage(L.skyBase, 0, 0);
    const sa = clamp01((n - 0.3) / 0.55);
    if (sa > 0) {
      for (const s of STARS) {
        if (Math.abs(s.x - moon[0]) < 5 && Math.abs(s.y - moon[1]) < 5) continue; // none across the moon
        const tw = 0.55 + 0.45 * Math.sin(t * s.s + s.p);
        const a = sa * tw * 0.9;
        if (a < 0.08) continue;
        const col = s.hue > 0.7 ? [236, 196, 236] : s.hue > 0.45 ? [196, 186, 240] : [255, 246, 236];
        c.fillStyle = starColor(col, a);
        const x = Math.round(s.x),
          y = Math.round(s.y);
        c.fillRect(x, y, 1, 1);
        if (s.big && tw > 0.85) {
          c.fillStyle = starColor(col, a * 0.4);
          c.fillRect(x - 1, y, 1, 1);
          c.fillRect(x + 1, y, 1, 1);
          c.fillRect(x, y - 1, 1, 1);
          c.fillRect(x, y + 1, 1, 1);
        }
      }
      // Now and then, a shooting star.
      const sc = 11,
        u = (t % sc) / 0.8;
      if (u < 1 && sa > 0.6) {
        const seed = Math.floor(t / sc);
        const sx = 22 + ((seed * 23) % 26),
          sy = 1 + ((seed * 7) % 4);
        for (let i = 0; i < 5; i++) {
          const k = u * 9 - i;
          if (k < 0) continue;
          c.fillStyle = `rgba(255,246,236,${((1 - i / 5) * (1 - u) * sa).toFixed(3)})`;
          c.fillRect(Math.round(sx + k), Math.round(sy + k * 0.45), 1, 1);
        }
      }
    }
    // (The sun is drawn in compose, over its own halo.)
    // Moon: cream, a little shaded on one side, with two craters.
    if (moon[1] < GROUND_Y + 4) {
      for (let y = -3; y <= 3; y++)
        for (let x = -3; x <= 3; x++) {
          const d = x * x + y * y;
          if (d > 7) continue;
          const crater = (x === -1 && y === 0) || (x === 1 && y === -1);
          c.fillStyle = crater ? "#cfc6b6" : x + y >= 2 ? "#ddd5c7" : "#f1ebdf";
          c.fillRect(Math.round(moon[0]) + x, Math.round(moon[1]) + y, 1, 1);
        }
    }
    // A few birds crossing the morning sky.
    const ba = clamp01(1 - n * 1.8);
    if (ba > 0) {
      const col = dn("#45355e", "#45355e", 0, ba);
      for (let i = 0; i < 3; i++) {
        const span = LW + 12;
        const x = ((((PAD + 2 + i * 5 + t * (0.9 + i * 0.15)) % span) + span) % span) - 6;
        const y = 2.5 + i * 1.3 + Math.sin(t * 0.9 + i * 2) * 0.6;
        const flap = Math.floor(t * 4 + i * 1.7) % 2;
        sprite(c, BIRD[flap], Math.round(x), Math.round(y), { x: col });
      }
    }
  }

  /* Far: thin clouds drifting over the far hills. */
  {
    const c = L.far.getContext("2d")!;
    c.clearRect(0, 0, LW, H);
    const ca = lerp(0.85, 0.25, n);
    const cpal: Pal = { w: dn("#fbe4ec", "#3c3049", n, ca), h: dn("#f0c8d9", "#31283f", n, ca) };
    const drift = (o: number, sp: number) => ((((o + t * sp) % (LW + 16)) + LW + 16) % (LW + 16)) - 14;
    sprite(c, CLOUD_A, Math.round(drift(8, 0.35)), 3, cpal);
    sprite(c, CLOUD_B, Math.round(drift(44, 0.5)), 6, cpal);
    c.drawImage(L.hills, 0, 0);
  }

  /* Near: the still parts, then what moves and what shines. */
  {
    const c = L.near.getContext("2d")!;
    c.clearRect(0, 0, LW, H);
    c.drawImage(L.nearBase, 0, 0);
    const lamp = clamp01((n - 0.3) / 0.5); // lights come on at dusk

    // Windows: sky reflections by day, warm light at night, a robot arm at work inside.
    for (const wx of WIN_X) {
      c.fillStyle = dn("#bcd7f0", "#ffcf6e", n);
      c.fillRect(wx, 15, 3, 2);
      c.fillStyle = dn("#f2f8ff", "#ffe7a8", n);
      c.fillRect(wx, 15, 1, 1);
      const arm = Math.sin(t * 2 + wx) > 0;
      c.fillStyle = dn("#5d6f96", "#8a5a20", n);
      c.fillRect(wx + 1, 16, 1, 1);
      c.fillRect(wx + (arm ? 2 : 0), 15, 1, 1);
      if (lamp > 0) {
        spots.push({ x: wx + 1.5, y: 16, r: 5, c: "#ffc46a", a: 0.6 * lamp, layer: "near" });
        c.fillStyle = `rgba(255,200,110,${(0.3 * lamp).toFixed(3)})`;
        c.fillRect(wx - 1, GROUND_Y, 5, 1);
        c.fillRect(wx, GROUND_Y + 1, 3, 1);
      }
    }
    // The light over the door, and the X on the gable.
    c.fillStyle = dn("#8fdcff", "#62f0ff", n);
    c.fillRect(LAB_C - 1, 14, 2, 1);
    const xs = [
      [LAB_C - 2, 8],
      [LAB_C, 8],
      [LAB_C - 1, 9],
      [LAB_C - 2, 10],
      [LAB_C, 10],
    ];
    c.fillStyle = dn("#7fd0ff", "#6ee6ff", n);
    for (const [x, y] of xs) c.fillRect(x, y, 1, 1);
    if (lamp > 0) {
      spots.push({ x: LAB_C, y: 14.5, r: 3.5, c: "#62f0ff", a: 0.55 * lamp, layer: "near" });
      spots.push({ x: LAB_C - 0.5, y: 9.5, r: 3.4, c: "#62e0ff", a: 0.5 * lamp, layer: "near" });
    }
    // RGB light along the eaves at night.
    if (lamp > 0) {
      for (let i = 0; i < 20; i++) {
        const h = (i * 18 + t * 90) % 360;
        c.fillStyle = `hsla(${h.toFixed(0)},95%,64%,${lamp.toFixed(3)})`;
        c.fillRect(LAB_C - 10 + i, EAVE_Y, 1, 1);
      }
      spots.push({
        x: LAB_C,
        y: EAVE_Y + 0.5,
        r: 10,
        c: `hsl(${Math.round(((t * 90) % 360) / 15) * 15},95%,65%)`, // in steps, so its glow sprite is reused
        a: 0.2 * lamp,
        layer: "near",
      });
    }
    // The beacon on the mast.
    const blink = Math.sin(t * 3.2) > 0.2;
    c.fillStyle = blink ? "#ff4d6a" : lit("#8a2c3c", n);
    c.fillRect(MAST_X, 3, 1, 1);
    if (blink) spots.push({ x: MAST_X + 0.5, y: 3.5, r: 3.2, c: "#ff4d6a", a: 0.2 + 0.5 * n, layer: "near" });

    // The 3D printer by the path, printing a small tower layer by layer, its spool feeding it.
    {
      const px = PRINTER_X,
        py = GROUND_Y - 7;
      c.fillStyle = lit("#ff8a3d", n);
      c.fillRect(px - 2, py + 1, 1, 3);
      c.fillRect(px - 1, py + 1, 1, 1);
      c.fillRect(px - 1, py + 3, 1, 1);
      c.fillStyle = lit("#3a4260", n);
      c.fillRect(px - 1, py + 2, 1, 1);
      c.fillRect(px, py, 7, 1);
      c.fillRect(px, py, 1, 7);
      c.fillRect(px + 6, py, 1, 7);
      c.fillRect(px, py + 6, 7, 1);
      c.fillStyle = lit("#9aa3bf", n);
      c.fillRect(px + 1, py + 5, 5, 1);
      const job = 12,
        u = t % job;
      const layers = [4, 3, 3, 2];
      const done = Math.min(layers.length, Math.floor(u / 2.4));
      for (let i = 0; i < done; i++) {
        c.fillStyle = i % 2 ? lit("#ff7a1a", n) : lit("#ff9a4d", n);
        const w = layers[i];
        c.fillRect(px + 1 + Math.floor((5 - w) / 2), py + 4 - i, w, 1);
      }
      const printing = done < layers.length;
      const lw = layers[Math.min(done, layers.length - 1)];
      const left = px + 1 + Math.floor((5 - lw) / 2);
      const hx = printing ? left + Math.round(((Math.sin(t * 5.5) + 1) / 2) * (lw - 1)) : px + 4;
      const hy = Math.max(py + 1, printing ? py + 3 - done : py + 1);
      c.fillStyle = lit("#c7cde0", n);
      c.fillRect(px + 1, hy, 5, 1); // gantry
      c.fillStyle = lit("#eef1f9", n);
      c.fillRect(hx, hy, 1, 1);
      if (printing && hy + 1 < py + 5) {
        c.fillStyle = "#ffdf7a";
        c.fillRect(hx, hy + 1, 1, 1);
        spots.push({ x: hx + 0.5, y: hy + 1.5, r: 2.4, c: "#ffb347", a: 0.3 + 0.4 * n, layer: "near" });
      }
      const on = printing || Math.sin(t * 6) > 0;
      const led = printing ? "#3dff8f" : "#57d3ff";
      c.fillStyle = on ? led : lit("#1d2340", n);
      c.fillRect(px + 5, py + 6, 1, 1);
      if (on && lamp > 0)
        spots.push({ x: px + 5.5, y: py + 6.5, r: 2.4, c: led, a: 0.5 * lamp, layer: "near" });
    }

    // The robot.
    const b = botAt(t);
    const bxp = PAD + Math.round(b.x);
    const bob = b.pose === "walk" && b.step % 2 ? 1 : 0;
    const pal: Pal = {
      L: Math.sin(t * 4) > 0 ? "#ff5d7a" : "#ffd25e",
      k: lit("#6b7392", n),
      H: lit("#f4f6fc", n),
      h: lit("#c9d1e8", n),
      E: n > 0.3 ? "#7ff6ff" : "#1b2c55",
      B: lit("#2f7bff", n),
      C: Math.sin(t * 2.5) > 0 ? "#57d3ff" : "#9ff0ff",
      a: lit("#9aa3c0", n),
      f: lit("#2a3150", n),
    };
    const by2 = GROUND_Y - 7 + bob;
    const flip = b.dir < 0;
    // Its shadow first.
    c.fillStyle = dn("#9c7650", "#141219", n, 0.7);
    c.fillRect(bxp, GROUND_Y, 5, 1);
    sprite(c, BOT.head, bxp, by2, pal, flip);
    const legs = b.pose === "walk" ? (b.step % 2 ? BOT.walkA : BOT.walkB) : BOT.wave;
    sprite(c, legs, bxp, by2 + 3, pal, flip);
    if (b.pose === "wave" || b.pose === "work") {
      // One arm up: waving at home, pointing at the print.
      c.fillStyle = pal.a;
      const ax = flip ? bxp + 4 : bxp,
        up = b.step % 2;
      c.fillRect(ax, by2 + 2 - up, 1, 1);
      c.fillRect(ax, by2 + 1 - up, 1, 1);
    }
    if (n > 0.3) {
      const ex = flip ? bxp + 1.5 : bxp + 3.5;
      spots.push({ x: ex, y: by2 + 2.5, r: 2.2, c: "#7ff6ff", a: 0.55 * n, layer: "near" });
      spots.push({ x: bxp + 2.5, y: by2 + 4.5, r: 1.8, c: "#57d3ff", a: 0.3 * n, layer: "near" });
    }
  }

  return { sun, moon, spots };
}

let disc: HTMLCanvasElement | null = null;
/** The sun's 7×7 pixel disc (drawn as one image, so it scales without seams). */
function sunDisc(): HTMLCanvasElement {
  if (disc) return disc;
  disc = document.createElement("canvas");
  disc.width = disc.height = 7;
  const g = disc.getContext("2d")!;
  for (let y = -3; y <= 3; y++)
    for (let x = -3; x <= 3; x++) {
      const d = x * x + y * y;
      if (d > 7) continue;
      g.fillStyle = d <= 2 ? "#ffffff" : d <= 4 ? "#fff8ec" : "#ffe9c9";
      g.fillRect(x + 3, y + 3, 1, 1);
    }
  return disc;
}

/** A soft round light of one colour, drawn once and then stamped (much cheaper than a gradient per frame). */
const sprites = new Map<string, HTMLCanvasElement>();
export function glowSprite(col: string): HTMLCanvasElement {
  let c = sprites.get(col);
  if (!c) {
    c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.45, "rgba(255,255,255,0.42)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    // Tint it, keeping the fall-off (so it can be painted over as well as added).
    g.globalCompositeOperation = "source-in";
    g.fillStyle = col;
    g.fillRect(0, 0, 64, 64);
    sprites.set(col, c);
  }
  return c;
}

/** Parallax strength of each layer, in scene pixels for a full slide of the switch. */
export const DEPTH: Record<LayerName, number> = { sky: 0.8, far: 1.8, mid: 3, near: 4.6 };

/**
 * Put the layers on the visible canvas (crisp, scaled up) and add the soft light on top.
 * `cam` is −0.5 … 0.5 (where the glass ball is, plus a little tilt from the pointer).
 * `mirror` flips the world for right-to-left pages so the sun is always on the light side.
 */
export function compose(
  out: CanvasRenderingContext2D,
  L: Layers,
  lights: Lights,
  n: number,
  cam: number,
  mirror: boolean,
) {
  const cw = out.canvas.width,
    ch = out.canvas.height;
  const s = ch / H; // device pixels per scene pixel
  const ox = (cw - W * s) / 2; // centre the scene horizontally
  out.setTransform(1, 0, 0, 1, 0, 0);
  out.imageSmoothingEnabled = false;
  out.clearRect(0, 0, cw, ch);
  if (mirror) out.setTransform(-1, 0, 0, 1, cw, 0);
  const shift = (k: LayerName) => -cam * DEPTH[k];
  const draw = (k: LayerName) => out.drawImage(L[k], ox + (shift(k) - PAD) * s, 0, LW * s, H * s);

  draw("sky");
  const glow = (x: number, y: number, r: number, col: string, a: number, k: LayerName) => {
    if (a <= 0.01) return;
    const gx = ox + (x - PAD + shift(k)) * s,
      gy = y * s;
    out.globalAlpha = a;
    out.drawImage(glowSprite(col), gx - r * s, gy - r * s, r * 2 * s, r * 2 * s);
    out.globalAlpha = 1;
  };
  // The sun's wide peach halo, and the moon's pale one, behind the hills.
  const day = 1 - smooth(clamp01(n));
  glow(lights.sun[0], lights.sun[1], 17, "rgb(255,176,112)", 0.55 * day, "sky");
  glow(lights.sun[0], lights.sun[1], 6.5, "rgb(255,236,206)", 0.7 * day, "sky");
  // The sun itself: a white-hot pixel disc.
  if (lights.sun[1] < GROUND_Y + 4) {
    const x0 = ox + (shift("sky") - PAD + Math.round(lights.sun[0]) - 3) * s;
    out.drawImage(sunDisc(), x0, (Math.round(lights.sun[1]) - 3) * s, 7 * s, 7 * s);
  }
  out.globalCompositeOperation = "lighter";
  glow(lights.moon[0], lights.moon[1], 9, "rgba(236,222,200,0.9)", 0.3 * (1 - day), "sky");
  glow(lights.moon[0], lights.moon[1], 4.2, "rgba(255,248,232,1)", 0.28 * (1 - day), "sky");
  out.globalCompositeOperation = "source-over";

  draw("far");
  draw("mid");
  draw("near");

  // Lamps, LEDs and eyes: smooth light over the pixels.
  out.globalCompositeOperation = "lighter";
  for (const p of lights.spots) glow(p.x, p.y, p.r, p.c, p.a, p.layer);
  out.globalCompositeOperation = "source-over";

  // Morning haze low over the field; a violet veil at night.
  const haze = out.createLinearGradient(0, ch * 0.4, 0, ch);
  haze.addColorStop(0, "rgba(0,0,0,0)");
  haze.addColorStop(
    1,
    n < 0.5
      ? `rgba(255,214,180,${(0.12 * day).toFixed(3)})`
      : `rgba(60,40,110,${(0.18 * (1 - day)).toFixed(3)})`,
  );
  out.setTransform(1, 0, 0, 1, 0, 0);
  out.fillStyle = haze;
  out.fillRect(0, 0, cw, ch);
}

/** Where a scene point lands on the visible canvas (device pixels), for aiming highlights at the light. */
export function toCanvas(
  x: number,
  y: number,
  cw: number,
  ch: number,
  cam: number,
  k: LayerName,
  mirror: boolean,
): [number, number] {
  const s = ch / H,
    ox = (cw - W * s) / 2;
  const px = ox + (x - PAD - cam * DEPTH[k]) * s;
  return [mirror ? cw - px : px, y * s];
}
