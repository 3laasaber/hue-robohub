/**
 * The miniature world inside the theme switch: a BuildX robotics lab in the snow at the foot of the
 * mountains, drawn as pixel art on tiny canvases (one per depth layer, so each slides by a fraction
 * of a pixel for parallax) and lit for any moment between sunrise (n = 0) and night (n = 1).
 *
 * Nothing here touches the DOM: `renderLayers` paints the low-resolution layers for a time, a night
 * amount and a camera offset; `compose` puts them on the visible canvas with the soft lights (sun and
 * moon glow, lit windows, LEDs, eyes) drawn smoothly on top of the crisp pixels.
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

/** Moonlight: things lose their warmth and take a violet-blue cast. */
const NIGHT_MUL: RGB = [0.3, 0.3, 0.58];
const NIGHT_ADD: RGB = [14, 10, 34];
/** Colours are worked out once per lighting step (the night amount in 1/128ths) and reused. */
const memo = new Map<string, string>();
const Q = 128;
function lit(day: string, n: number): string {
  const q = Math.round(n * Q);
  const key = day + q;
  const hit = memo.get(key);
  if (hit) return hit;
  n = q / Q;
  const c = hex(day);
  const night: RGB = [
    c[0] * NIGHT_MUL[0] + NIGHT_ADD[0],
    c[1] * NIGHT_MUL[1] + NIGHT_ADD[1],
    c[2] * NIGHT_MUL[2] + NIGHT_ADD[2],
  ];
  const out = css(mix(c, night, n));
  memo.set(key, out);
  return out;
}
/** A colour that has its own day and night values (sky, snow, glass). */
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

/** A small repeatable random, so the stars and flakes are the same on every visit. */
function rand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const STARS = (() => {
  const r = rand(7);
  return Array.from({ length: 46 }, () => ({
    x: r() * LW,
    y: r() * 14,
    p: r() * Math.PI * 2,
    s: 0.6 + r() * 1.8,
    big: r() > 0.86,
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

const PINE = [
  "...s...", //
  "..sgs..",
  "...g...",
  "..ggG..",
  ".sggGg.",
  "...g...",
  "..gggG.",
  ".gggGGg",
  "sggggGG",
  "...t...",
];
const PINE_SMALL = [
  "..s..", //
  ".sgG.",
  "..g..",
  ".ggG.",
  "sggGG",
  "..t..",
];
const CLOUD_A = [
  "....wwww....", //
  "..wwwwwwww..",
  ".wwwwwwwwwwwh",
  "hhwwwwwwwwhhh",
  ".hhhhhhhhhh..",
];
const CLOUD_B = [
  "..www...", //
  ".wwwwww.",
  "wwwwwwwh",
  ".hhhhhh.",
];
/** BuildX bot, facing right; frames differ in the legs and arms. */
const BOT = {
  head: [
    "...L...", //
    "...k...",
    ".HHHHH.",
    ".HHEHE.",
    ".hHHHH.",
  ],
  walkA: [
    "aBBBBB.", //
    ".BCBBBa",
    ".BBBBB.",
    ".f...f.",
  ],
  walkB: [
    ".BBBBBa", //
    "aBCBBB.",
    ".BBBBB.",
    "..f.f..",
  ],
  wave: [
    "aBBBBB.", //
    ".BCBBB.",
    ".BBBBB.",
    ".f...f.",
  ],
};

/* ─── The world ─────────────────────────────────────────────────────────────────────────────── */

export type Layers = {
  sky: HTMLCanvasElement;
  far: HTMLCanvasElement;
  mid: HTMLCanvasElement;
  near: HTMLCanvasElement;
  /** Parts that only change with the light, redrawn when it does: the sky's bands and the mountains. */
  skyBase: HTMLCanvasElement;
  mtn: HTMLCanvasElement;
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
  return { sky: mk(), far: mk(), mid: mk(), near: mk(), skyBase: mk(), mtn: mk(), q: -1 };
}

/** The sun and moon, by the night amount (sun sets behind the left mountains as the moon rises right). */
export function bodies(n: number): Pick<Lights, "sun" | "moon"> {
  const s = smooth(clamp01(n));
  return { sun: [11 + PAD, lerp(7, 24, s)], moon: [51 + PAD, lerp(25, 5.5, s)] };
}

/** The robot's walk: to the printer, a look at the print, back to the lab door, a wave, again. */
function botAt(t: number): { x: number; dir: 1 | -1; pose: "walk" | "wave" | "work"; step: number } {
  const from = 8,
    to = 41,
    speed = 3.2;
  const walk = (to - from) / speed;
  const cycle = walk * 2 + 3 + 2.4;
  const u = t % cycle;
  if (u < walk) return { x: from + u * speed, dir: 1, pose: "walk", step: Math.floor(u * 5) };
  if (u < walk + 3) return { x: to, dir: 1, pose: "work", step: Math.floor(u * 3) };
  if (u < walk * 2 + 3)
    return { x: to - (u - walk - 3) * speed, dir: -1, pose: "walk", step: Math.floor(u * 5) };
  return { x: from, dir: -1, pose: "wave", step: Math.floor(u * 4) };
}

/** Paint every layer for this moment. `t` in seconds, `n` 0 day … 1 night. */
export function renderLayers(L: Layers, t: number, n: number): Lights {
  const spots: Lights["spots"] = [];
  const { sun, moon } = bodies(n);
  const q = Math.round(n * Q);
  const fresh = q !== L.q; // the light changed: redraw the still parts
  L.q = q;

  /* Sky: banded rows, sunrise pastels by day and violet-navy at night. */
  {
    const c = L.sky.getContext("2d")!;
    const day = [
      "#5b97ee",
      "#6aa4f2",
      "#7fb2f4",
      "#9cc2f3",
      "#bccbf0",
      "#dccfe9",
      "#f3cfdc",
      "#ffd6c8",
      "#ffe1bb",
      "#ffecc4",
    ];
    const night = [
      "#070824",
      "#0a0b2e",
      "#100f3a",
      "#161445",
      "#1d1850",
      "#261c5c",
      "#302066",
      "#3b2570",
      "#4a2c7b",
      "#583484",
    ];
    if (fresh) {
      const b = L.skyBase.getContext("2d")!;
      for (let y = 0; y < H; y++) {
        const k = Math.min(day.length - 1, Math.floor((y / (GROUND_Y + 1)) * day.length));
        b.fillStyle = dn(day[k], night[k], n);
        b.fillRect(0, y, LW, 1);
      }
    }
    c.drawImage(L.skyBase, 0, 0);
    // Stars come out as the light goes; a few twinkle as crosses.
    const sa = clamp01((n - 0.25) / 0.6);
    if (sa > 0) {
      for (const s of STARS) {
        const tw = 0.55 + 0.45 * Math.sin(t * s.s + s.p);
        const a = sa * tw;
        if (a < 0.08) continue;
        const col = s.hue > 0.8 ? [255, 190, 235] : s.hue > 0.6 ? [170, 225, 255] : [255, 255, 255];
        c.fillStyle = starColor(col, a);
        const x = Math.round(s.x),
          y = Math.round(s.y);
        c.fillRect(x, y, 1, 1);
        if (s.big && tw > 0.8) {
          c.fillStyle = starColor(col, a * 0.45);
          c.fillRect(x - 1, y, 1, 1);
          c.fillRect(x + 1, y, 1, 1);
          c.fillRect(x, y - 1, 1, 1);
          c.fillRect(x, y + 1, 1, 1);
        }
      }
      // Now and then, a shooting star.
      const sc = 9.5,
        u = (t % sc) / 0.8;
      if (u < 1 && sa > 0.6) {
        const seed = Math.floor(t / sc);
        const sx = 14 + ((seed * 23) % 34),
          sy = 2 + ((seed * 7) % 5);
        for (let i = 0; i < 5; i++) {
          const k = u * 9 - i;
          if (k < 0) continue;
          c.fillStyle = `rgba(255,255,255,${((1 - i / 5) * (1 - u) * sa).toFixed(3)})`;
          c.fillRect(Math.round(sx + k), Math.round(sy + k * 0.45), 1, 1);
        }
      }
    }
    // Sun: a warm disc with a pale core.
    if (sun[1] < GROUND_Y + 4) {
      const [sx, sy] = sun;
      for (let y = -3; y <= 3; y++)
        for (let x = -3; x <= 3; x++) {
          const d = x * x + y * y;
          if (d > 10) continue;
          c.fillStyle = d <= 2 ? "#fff6cf" : d <= 5 ? "#ffd56a" : "#ffad45";
          c.fillRect(Math.round(sx) + x, Math.round(sy) + y, 1, 1);
        }
    }
    // Moon: pale with craters and a dark limb.
    if (moon[1] < GROUND_Y + 4) {
      const [mx, my] = moon;
      for (let y = -3; y <= 3; y++)
        for (let x = -3; x <= 3; x++) {
          const d = x * x + y * y;
          if (d > 10) continue;
          const crater =
            (x === -1 && y === -1) || (x === 1 && y === 1) || (x === 2 && y === -1) || (x === 0 && y === 2);
          c.fillStyle = crater ? "#c9c3ec" : x + y > 2 ? "#ddd8f6" : "#f6f3ff";
          c.fillRect(Math.round(mx) + x, Math.round(my) + y, 1, 1);
        }
    }
  }

  /* Far: clouds drifting over a snowy range. */
  {
    const c = L.far.getContext("2d")!;
    c.clearRect(0, 0, LW, H);
    const ca = lerp(1, 0.3, n); // thin at night, so the moon shines through
    const cpal: Pal = { w: dn("#ffffff", "#5d4f99", n, ca), h: dn("#e3dcf3", "#3f3478", n, ca) };
    const drift = (o: number, sp: number) => ((((o + t * sp) % (LW + 16)) + LW + 16) % (LW + 16)) - 14;
    sprite(c, CLOUD_A, Math.round(drift(30, 0.45)), 1, cpal);
    sprite(c, CLOUD_B, Math.round(drift(60, 0.65)), 4, cpal);
    // Two ranges of classic pixel peaks: sunlit left faces, shaded right faces, ragged snowcaps.
    const m = L.mtn.getContext("2d")!;
    const range = (peaks: [number, number, number][], back: boolean) => {
      for (const [px, py, snowRows] of peaks) {
        for (let y = py; y < GROUND_Y; y++) {
          const half = y - py;
          for (let x = px - half; x <= px + half; x++) {
            if (x < 0 || x >= LW) continue;
            const left = x <= px;
            // The snow line zig-zags a pixel up and down.
            const snow = half < snowRows + ((x * 5 + py) % 3 === 0 ? 1 : 0);
            let col: string;
            // The far range is hazy and pale; the near one a little deeper.
            if (snow)
              col = left
                ? dn(back ? "#f4f7ff" : "#ffffff", back ? "#4b4890" : "#5a57a2", n)
                : dn(back ? "#d9e1f6" : "#d6def5", back ? "#39367a" : "#433f88", n);
            else if (back) col = left ? dn("#b7c3ea", "#2a2763", n) : dn("#a6b4e2", "#221f55", n);
            else col = left ? dn("#93a5d9", "#1f1c4f", n) : dn("#8296cf", "#181543", n);
            m.fillStyle = col;
            m.fillRect(x, y, 1, 1);
          }
        }
      }
    };
    if (fresh) {
      m.clearRect(0, 0, LW, H);
      range(
        [
          [PAD + 4, 10, 2],
          [PAD + 26, 8, 2],
          [PAD + 43, 10, 2],
          [PAD + 64, 11, 2],
        ],
        true,
      );
      range(
        [
          [PAD - 4, 13, 1],
          [PAD + 15, 12, 2],
          [PAD + 36, 12, 2],
          [PAD + 57, 13, 1],
        ],
        false,
      );
    }
    c.drawImage(L.mtn, 0, 0);
  }

  /* Mid: rolling snowy hills and the forest behind the lab (still: drawn only when the light changes). */
  if (fresh) {
    const c = L.mid.getContext("2d")!;
    c.clearRect(0, 0, LW, H);
    for (let x = 0; x < LW; x++) {
      const top = Math.round(16.6 + Math.sin(x * 0.21 + 1.2) * 1.3 + Math.sin(x * 0.08) * 0.9);
      for (let y = top; y < GROUND_Y + 1; y++) {
        c.fillStyle =
          y === top
            ? dn("#ffffff", "#8a8ad0", n)
            : y === top + 1
              ? dn("#e7eefc", "#5b5aa2", n)
              : dn("#d4def4", "#403f86", n);
        c.fillRect(x, y, 1, 1);
      }
    }
    const tp: Pal = {
      g: lit("#3a9a74", n),
      G: lit("#25735a", n),
      s: dn("#f4f8ff", "#9a9ad8", n),
      t: lit("#6b4a3a", n),
    };
    sprite(c, PINE_SMALL, PAD + 17, 12, tp);
    sprite(c, PINE_SMALL, PAD + 39, 12, tp);
    sprite(c, PINE_SMALL, PAD + 45, 13, tp);
    sprite(c, PINE_SMALL, PAD + 10, 13, tp);
  }

  /* Near: the ground, the lab, the printer, the robot, the front pines. */
  {
    const c = L.near.getContext("2d")!;
    c.clearRect(0, 0, LW, H);
    // Soft snow: a bright crust, then deeper blue shade toward the front, with glints and a trodden track.
    const rows = [
      ["#ffffff", "#9799d8"],
      ["#f1f5ff", "#7579bd"],
      ["#e4ebfb", "#5d60a6"],
      ["#d8e1f6", "#4d4f95"],
      ["#ccd7f1", "#414388"],
      ["#c2cdec", "#383a7c"],
    ];
    for (let y = GROUND_Y; y < H; y++) {
      const [d, nn] = rows[Math.min(rows.length - 1, y - GROUND_Y)];
      c.fillStyle = dn(d, nn, n);
      c.fillRect(0, y, LW, 1);
    }
    // The robot's track, with footprints.
    c.fillStyle = dn("#d2dbf2", "#5457a0", n);
    c.fillRect(PAD + 8, GROUND_Y + 1, 42, 1);
    c.fillStyle = dn("#bac6e6", "#46498f", n);
    for (let x = PAD + 9; x < PAD + 50; x += 3) c.fillRect(x, GROUND_Y + 1, 1, 1);
    // Glints in the snow that catch the light.
    for (let i = 0; i < 14; i++) {
      const x = (i * 37 + 11) % LW,
        y = GROUND_Y + 2 + ((i * 7) % 4);
      const tw = Math.sin(t * 1.7 + i * 2.3);
      if (tw < 0.55) continue;
      c.fillStyle = n < 0.5 ? "#ffffff" : "#c9d4ff";
      c.fillRect(x, y, 1, 1);
    }
    // A cable from the control box into the lab.
    c.fillStyle = lit("#39415f", n);
    c.fillRect(PAD + 36, GROUND_Y, 4, 1);

    // The lab: a white block with the BuildX stripe, two windows, a door, a roof dish and an RGB edge.
    const bx = PAD + 21,
      by = GROUND_Y - 10,
      bw = 17;
    const wall = lit("#f2f5fd", n),
      wallSh = lit("#c8d2ec", n),
      roof = lit("#56607f", n),
      stripe = dn("#2f7bff", "#3d5cff", n);
    c.fillStyle = wall;
    c.fillRect(bx, by + 2, bw, 8);
    c.fillStyle = wallSh;
    c.fillRect(bx + bw - 3, by + 2, 3, 8);
    c.fillRect(bx, by + 9, bw, 1);
    c.fillStyle = roof;
    c.fillRect(bx - 1, by + 1, bw + 2, 1);
    c.fillRect(bx, by, bw, 1);
    c.fillStyle = stripe;
    c.fillRect(bx, by + 2, bw, 1);
    // RGB light along the roof at night.
    const rgb = clamp01((n - 0.35) / 0.5);
    if (rgb > 0) {
      for (let i = 0; i < bw + 2; i++) {
        const h = (i * 22 + t * 90) % 360;
        c.fillStyle = `hsla(${h.toFixed(0)},95%,62%,${rgb.toFixed(3)})`;
        c.fillRect(bx - 1 + i, by + 1, 1, 1);
      }
      spots.push({
        x: bx + bw / 2,
        y: by + 1,
        r: 9,
        c: `hsl(${Math.round(((t * 90) % 360) / 15) * 15},95%,65%)`, // in steps, so its glow sprite is reused
        a: 0.22 * rgb,
        layer: "near",
      });
    }
    // Windows: daylight reflections by day, warm light and silhouettes at night.
    const win = (wx: number) => {
      const glass = dn("#9ccaf4", "#ffc86a", n);
      c.fillStyle = lit("#7d89aa", n);
      c.fillRect(wx - 1, by + 3, 6, 5);
      c.fillStyle = glass;
      c.fillRect(wx, by + 4, 4, 3);
      c.fillStyle = dn("#e8f5ff", "#ffe3a3", n);
      c.fillRect(wx, by + 4, 1, 1);
      c.fillRect(wx + 1, by + 4, 1, 1);
      // A robot arm working inside.
      const arm = Math.sin(t * 2 + wx) > 0;
      c.fillStyle = dn("#5a6b92", "#7a4a1a", n);
      c.fillRect(wx + 2, by + 6, 1, 1);
      c.fillRect(wx + (arm ? 3 : 1), by + 5, 1, 1);
      if (n > 0.3) {
        spots.push({ x: wx + 2, y: by + 5.5, r: 6, c: "#ffc46a", a: 0.55 * n, layer: "near" });
        // Light falling on the snow in front.
        c.fillStyle = `rgba(255,200,110,${(0.32 * n).toFixed(3)})`;
        c.fillRect(wx - 1, GROUND_Y, 6, 1);
        c.fillRect(wx, GROUND_Y + 1, 4, 1);
      }
    };
    win(bx + 2);
    win(bx + 11);
    // Door with a light strip.
    c.fillStyle = lit("#39466e", n);
    c.fillRect(bx + 7, by + 5, 3, 5);
    c.fillStyle = dn("#7ec8ff", "#62f0ff", n);
    c.fillRect(bx + 7, by + 4, 3, 1);
    if (n > 0.3) spots.push({ x: bx + 8.5, y: by + 4.5, r: 4, c: "#62f0ff", a: 0.5 * n, layer: "near" });
    // The X sign above the door.
    c.fillStyle = dn("#2f7bff", "#57d3ff", n);
    c.fillRect(bx + 7, by + 3, 1, 1);
    c.fillRect(bx + 9, by + 3, 1, 1);
    c.fillRect(bx + 8, by + 2, 1, 1);
    // Roof: solar panels and a satellite dish that slowly scans.
    c.fillStyle = dn("#2b4ea8", "#1d2a66", n);
    c.fillRect(bx + 1, by - 1, 4, 1);
    c.fillStyle = dn("#bfe2ff", "#3c4f9a", n);
    c.fillRect(bx + 1 + (Math.floor(t * 1.5) % 4), by - 1, 1, 1);
    const dish = Math.sin(t * 0.8) > 0;
    c.fillStyle = lit("#d9dfef", n);
    c.fillRect(bx + 12, by - 1, 1, 1);
    c.fillRect(dish ? bx + 13 : bx + 11, by - 2, 2, 1);
    c.fillRect(dish ? bx + 14 : bx + 10, by - 3, 1, 1);
    // Mast with a blinking beacon.
    c.fillStyle = lit("#8d96b4", n);
    c.fillRect(bx + 15, by - 4, 1, 4);
    const blink = Math.sin(t * 3.2) > 0.2;
    c.fillStyle = blink ? "#ff4d6a" : lit("#8a2c3c", n);
    c.fillRect(bx + 15, by - 5, 1, 1);
    if (blink)
      spots.push({ x: bx + 15.5, y: by - 4.5, r: 3.5, c: "#ff4d6a", a: 0.25 + 0.5 * n, layer: "near" });

    // Control box with indicator LEDs, cabled to the lab.
    const cx = bx + bw + 1;
    c.fillStyle = lit("#3d4766", n);
    c.fillRect(cx, GROUND_Y - 4, 3, 4);
    c.fillStyle = lit("#2a3150", n);
    c.fillRect(cx, GROUND_Y - 1, 3, 1);
    const leds = ["#3dff8f", "#ffcc33", "#4da3ff"];
    leds.forEach((col, i) => {
      const on = Math.sin(t * (2.3 + i * 1.7) + i * 2) > -0.2;
      c.fillStyle = on ? col : lit("#1d2340", n);
      c.fillRect(cx + (i % 2 === 0 ? 0 : 2), GROUND_Y - 3 + (i === 2 ? 1 : 0), 1, 1);
      if (on && n > 0.3)
        spots.push({
          x: cx + (i % 2 === 0 ? 0.5 : 2.5),
          y: GROUND_Y - 2.5 + (i === 2 ? 1 : 0),
          r: 2.6,
          c: col,
          a: 0.6 * n,
          layer: "near",
        });
    });

    // The 3D printer, outside in the snow on its stand, printing a small tower layer by layer.
    const px = PAD + 43,
      py = GROUND_Y - 9;
    const frame = lit("#3a4260", n),
      bed = lit("#9aa3bf", n);
    c.fillStyle = frame;
    c.fillRect(px, py, 9, 1);
    c.fillRect(px, py, 1, 9);
    c.fillRect(px + 8, py, 1, 9);
    c.fillRect(px, py + 8, 9, 1);
    c.fillStyle = bed;
    c.fillRect(px + 1, py + 7, 7, 1);
    c.fillStyle = dn("#3dd6ff", "#3dd6ff", n);
    c.fillRect(px + 1, py + 8, 2, 1);
    // Filament spool on the side, feeding the head.
    c.fillStyle = dn("#ff8a3d", "#ff9f4d", n);
    c.fillRect(px - 2, py + 1, 2, 1);
    c.fillRect(px - 3, py + 2, 1, 2);
    c.fillRect(px - 2, py + 4, 2, 1);
    c.fillStyle = lit("#3a4260", n);
    c.fillRect(px - 2, py + 2, 1, 2);
    const job = 12,
      u = t % job;
    const layers = [5, 4, 3, 3, 2];
    const done = Math.min(layers.length, Math.floor(u / 1.9));
    const fil = dn("#ff8a3d", "#ff9f4d", n);
    for (let i = 0; i < done; i++) {
      c.fillStyle = i % 2 ? dn("#ff7a1a", "#ff8f3a", n) : fil;
      const w = layers[i];
      c.fillRect(px + 1 + Math.floor((7 - w) / 2), py + 6 - i, w, 1);
    }
    const printing = done < layers.length;
    const lw = layers[Math.min(done, layers.length - 1)];
    const left = px + 1 + Math.floor((7 - lw) / 2);
    const hx = printing ? left + Math.round(((Math.sin(t * 5.5) + 1) / 2) * (lw - 1)) : px + 6;
    const hy = printing ? py + 4 - done : py + 1;
    c.fillStyle = lit("#c7cde0", n);
    c.fillRect(px + 1, Math.min(hy - 1, py + 5) < py + 1 ? py + 1 : hy - 1, 7, 1); // gantry
    c.fillStyle = lit("#e9edf8", n);
    c.fillRect(hx - 1, Math.max(py + 1, hy - 1), 2, 1);
    if (printing) {
      c.fillStyle = "#ffdf7a";
      c.fillRect(hx, Math.max(py + 2, hy), 1, 1);
      spots.push({
        x: hx + 0.5,
        y: Math.max(py + 2, hy) + 0.5,
        r: 2.4,
        c: "#ffb347",
        a: 0.35 + 0.4 * n,
        layer: "near",
      });
    }
    const led = printing ? "#3dff8f" : Math.sin(t * 6) > 0 ? "#57d3ff" : "#1d2340";
    c.fillStyle = led;
    c.fillRect(px + 6, py + 8, 1, 1);
    if (n > 0.3) spots.push({ x: px + 6.5, y: py + 8.5, r: 2.4, c: led, a: 0.5 * n, layer: "near" });

    // The robot.
    const b = botAt(t);
    const bxp = PAD + Math.round(b.x);
    const bob = b.pose === "walk" && b.step % 2 ? 1 : 0;
    const eyes = n > 0.3 ? "#7ff6ff" : "#1b2c55";
    const pal: Pal = {
      L: Math.sin(t * 4) > 0 ? "#ff5d7a" : "#ffd25e",
      k: lit("#6b7392", n),
      H: lit("#f4f6fc", n),
      h: lit("#c9d1e8", n),
      E: eyes,
      B: dn("#2f7bff", "#3359e0", n),
      C: Math.sin(t * 2.5) > 0 ? "#57d3ff" : "#9ff0ff",
      a: lit("#9aa3c0", n),
      f: lit("#2a3150", n),
    };
    const by2 = GROUND_Y - 9 + bob;
    const flip = b.dir < 0;
    sprite(c, BOT.head, bxp, by2, pal, flip);
    const legs = b.pose === "walk" ? (b.step % 2 ? BOT.walkA : BOT.walkB) : BOT.wave;
    sprite(c, legs, bxp, by2 + 5, pal, flip);
    if (b.pose === "wave" || b.pose === "work") {
      // One arm up: waving at home, pointing at the print.
      c.fillStyle = pal.a;
      const ax = flip ? bxp + 6 : bxp,
        up = b.step % 2;
      c.fillRect(ax, by2 + 4 - up, 1, 1);
      c.fillRect(ax + (flip ? 0 : 0), by2 + 3 - up, 1, 1);
    }
    // Shadow on the snow.
    c.fillStyle = dn("#c5cfea", "#2f2f6a", n, 0.8);
    c.fillRect(bxp + 1, GROUND_Y, 5, 1);
    if (n > 0.3) {
      const ex = flip ? bxp + 2.5 : bxp + 4.5;
      spots.push({ x: ex, y: by2 + 3.5, r: 2.4, c: "#7ff6ff", a: 0.55 * n, layer: "near" });
      spots.push({
        x: bxp + 2.5 + (flip ? 2 : 0),
        y: by2 + 6.5,
        r: 1.8,
        c: "#57d3ff",
        a: 0.3 * n,
        layer: "near",
      });
    }

    // Front pines framing the scene.
    const tp: Pal = {
      g: lit("#2b8a62", n),
      G: lit("#1b5f47", n),
      s: dn("#ffffff", "#a4a6e0", n),
      t: lit("#5d3f30", n),
    };
    sprite(c, PINE, PAD + 1, GROUND_Y - 9, tp);
    sprite(c, PINE_SMALL, PAD + 6, GROUND_Y - 5, tp);
    sprite(c, PINE, PAD + 53, GROUND_Y - 9, tp);
    sprite(c, PINE_SMALL, PAD + 50, GROUND_Y - 5, tp);
  }

  return { sun, moon, spots };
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
    gr.addColorStop(0, col);
    gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    sprites.set(col, c);
  }
  return c;
}

/** Parallax strength of each layer, in scene pixels for a full slide of the switch. */
export const DEPTH: Record<LayerName, number> = { sky: 0.8, far: 1.8, mid: 3, near: 4.6 };

/**
 * Put the layers on the visible canvas (crisp, scaled up) and add the soft light on top.
 * `cam` is −0.5 … 0.5 (where the glass ball is), `tilt` a small extra from the pointer.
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
  // Sun and moon glow behind the mountains.
  const glow = (x: number, y: number, r: number, col: string, a: number, k: LayerName) => {
    if (a <= 0.01) return;
    const gx = ox + (x - PAD + shift(k)) * s,
      gy = y * s;
    out.globalAlpha = a;
    out.drawImage(glowSprite(col), gx - r * s, gy - r * s, r * 2 * s, r * 2 * s);
    out.globalAlpha = 1;
  };
  out.globalCompositeOperation = "lighter";
  const day = 1 - smooth(clamp01(n));
  glow(lights.sun[0], lights.sun[1], 16, "rgba(255,170,90,0.9)", 0.42 * day, "sky");
  glow(lights.sun[0], lights.sun[1], 6, "rgba(255,226,150,1)", 0.3 * day, "sky");
  glow(lights.moon[0], lights.moon[1], 13, "rgba(140,130,255,0.9)", 0.4 * (1 - day), "sky");
  glow(lights.moon[0], lights.moon[1], 5.5, "rgba(220,215,255,1)", 0.18 * (1 - day), "sky");
  out.globalCompositeOperation = "source-over";

  draw("far");
  draw("mid");
  draw("near");

  // Lamps, LEDs and eyes: smooth light over the pixels.
  out.globalCompositeOperation = "lighter";
  for (const p of lights.spots) glow(p.x, p.y, p.r, p.c, p.a, p.layer);
  out.globalCompositeOperation = "source-over";

  // Sunrise haze low over the snow; a cool moonlit veil at night.
  const haze = out.createLinearGradient(0, ch * 0.45, 0, ch);
  haze.addColorStop(0, "rgba(0,0,0,0)");
  haze.addColorStop(
    1,
    n < 0.5
      ? `rgba(255,214,170,${(0.1 * day).toFixed(3)})`
      : `rgba(80,60,170,${(0.14 * (1 - day)).toFixed(3)})`,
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
