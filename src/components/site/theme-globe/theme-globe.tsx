"use client";
/**
 * The day / night switch: a glass capsule holding a tiny BuildX lab in the snow, and a glass ball
 * that rolls across it. The ball is a lens (it magnifies the world under it) and a snow globe (flakes
 * inside swirl when it moves and settle when it rests). Dragging the ball scrubs sunrise into night.
 *
 * It flips the site between its light and dark themes through the same appearance settings as the
 * picker (remembering which light and which dark theme the visitor last used), and follows any
 * change made elsewhere. Before the script runs, CSS already puts the ball on the right side
 * (from the data-tone the boot script set), so nothing jumps on load.
 */
import { useEffect, useRef, useState } from "react";
import {
  APPEARANCE_KEY,
  LIGHT_THEMES,
  applyAppearance,
  parseAppearance,
  saveAppearance,
  type Theme,
} from "@/lib/appearance";
import { cn } from "@/lib/cn";
import { bodies, clamp01, compose, glowSprite, makeLayers, renderLayers, toCanvas } from "./scene";

const PAIR_KEY = "bx-theme-pair";
const isDarkNow = () => document.documentElement.getAttribute("data-tone") !== "light";

type Pair = { dark?: Theme; light?: Theme };
function readPair(): Pair {
  try {
    return JSON.parse(localStorage.getItem(PAIR_KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
}
/** Remember the theme on the page now as the visitor's light or dark one (whoever set it). */
function rememberTheme() {
  const root = document.documentElement;
  const theme = (root.getAttribute("data-theme") ?? "navy") as Theme;
  const pair = readPair();
  const key = root.getAttribute("data-tone") === "light" ? "light" : "dark";
  if (pair[key] === theme) return;
  pair[key] = theme;
  try {
    localStorage.setItem(PAIR_KEY, JSON.stringify(pair));
  } catch {
    /* private mode */
  }
}

/** Switch the site to its dark or light look, bringing back the visitor's own pick of each. */
function setSiteTone(dark: boolean) {
  if (dark === isDarkNow()) return;
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(APPEARANCE_KEY);
  } catch {
    /* private mode */
  }
  const a = parseAppearance(stored);
  const pair = readPair();
  const valid = (t: Theme | undefined, light: boolean) =>
    !!t && t !== "auto" && (LIGHT_THEMES as readonly string[]).includes(t) === light;
  const theme: Theme = dark
    ? valid(pair.dark, false)
      ? pair.dark!
      : "navy"
    : valid(pair.light, true)
      ? pair.light!
      : "light";
  const next = { ...a, theme };
  const root = document.documentElement;
  // A short cross-fade of the page colours (not when the visitor asked for less motion).
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    root.classList.add("globe-fading");
    window.setTimeout(() => root.classList.remove("globe-fading"), 650);
  }
  applyAppearance(next);
  saveAppearance(next);
}

type Flake = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  tw: number;
  hue: number;
  sink: number;
};

export function ThemeGlobe({ label, className }: { label: string; className?: string }) {
  const btn = useRef<HTMLButtonElement>(null);
  const well = useRef<HTMLSpanElement>(null);
  const sceneCv = useRef<HTMLCanvasElement>(null);
  const knob = useRef<HTMLSpanElement>(null);
  const lensCv = useRef<HTMLCanvasElement>(null);
  const [dark, setDark] = useState(true);

  useEffect(() => {
    const b = btn.current!,
      wl = well.current!,
      sc = sceneCv.current!,
      kn = knob.current!,
      lc = lensCv.current!;
    const sctx = sc.getContext("2d")!;
    const lctx = lc.getContext("2d")!;
    const layers = makeLayers();
    const rtl = () => getComputedStyle(b).direction === "rtl";
    const reduceMq = matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = reduceMq.matches;

    // Spring state: p is how far toward night (0 day … 1 night).
    let target = isDarkNow() ? 1 : 0;
    let p = target,
      v = 0,
      prevV = 0;
    let press = 0,
      pressTarget = 0;
    let tilt = 0,
      tiltTarget = 0;
    let world = 3.2; // seconds of scene time
    let pending: boolean | null = null; // a tone to apply once the ball is halfway
    let dragging = false;
    let touched = performance.now(); // last time the visitor did anything with the switch
    let pendingAt = 0;
    setDark(target === 1);

    // Sizes (CSS px) and canvas resolution.
    let dpr = 1,
      ww = 0,
      wh = 0,
      D = 0,
      inset = 0,
      travel = 0;
    const measure = () => {
      dpr = Math.min(3, window.devicePixelRatio || 1);
      ww = wl.clientWidth;
      wh = wl.clientHeight;
      D = kn.offsetWidth;
      inset = (wh - D) / 2;
      travel = ww - D - inset * 2;
      sc.width = Math.round(ww * dpr);
      sc.height = Math.round(wh * dpr);
      lc.width = lc.height = Math.round(D * dpr);
    };
    measure();

    // Snow inside the ball (unit circle), resting at the bottom to begin with.
    const PILE = 0.6; // top of the snow resting in the ball (unit radius)
    const flakes: Flake[] = Array.from({ length: 34 }, (_, i) => {
      const x = (((i * 0.618) % 1) - 0.5) * 1.3;
      // Each flake comes to rest a little way into the pile, so the pile glitters instead of a bead line.
      const sink = ((i * 0.53) % 1) * 0.3;
      return {
        x,
        y: PILE + sink,
        vx: 0,
        vy: 0,
        r: 0.35 + ((i * 0.71) % 1) * 0.55,
        tw: (i * 1.7) % 6.28,
        hue: (i * 0.43) % 1,
        sink,
      };
    });
    const stir = (k: number) => {
      for (const f of flakes) {
        f.vy -= (0.5 + Math.random() * 0.9) * k;
        f.vx += (Math.random() - 0.5) * 1.1 * k;
      }
    };

    const stepFlakes = (dt: number, accel: number) => {
      // The ball's acceleration pushes the water (and the snow) the other way.
      const push = (-accel / Math.max(1, D)) * 0.018;
      for (const f of flakes) {
        const curl = Math.sin(world * 0.7 + f.tw) * 0.05;
        f.vx += (push + curl - f.y * 0.04) * dt * 6;
        f.vy += (0.32 + f.x * 0.03) * dt; // slow sink
        const drag = Math.exp(-1.9 * dt);
        f.vx *= drag;
        f.vy *= drag;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        // Settled snow is a floor.
        if (f.y > PILE + f.sink) {
          f.y = PILE + f.sink;
          if (f.vy > 0) f.vy *= -0.15;
          f.vx *= 0.7;
        }
        const r = Math.hypot(f.x, f.y),
          lim = 0.84;
        if (r > lim) {
          const nx = f.x / r,
            ny = f.y / r;
          f.x = nx * lim;
          f.y = ny * lim;
          const vn = f.vx * nx + f.vy * ny;
          if (vn > 0) {
            f.vx -= vn * nx * 1.2;
            f.vy -= vn * ny * 1.2;
          }
          f.vx *= 0.82;
          f.vy *= 0.82;
        }
      }
    };

    // CSS variables are written only when they change (each write makes the browser restyle).
    const vars = new Map<string, string>();
    const setVar = (k: string, v: string) => {
      if (vars.get(k) === v) return;
      vars.set(k, v);
      b.style.setProperty(k, v);
    };
    const draw = (dt: number) => {
      const n = clamp01(p);
      const isRtl = rtl();
      const vis = isRtl ? 1 - p : p;
      setVar("--globe-p", p.toFixed(4));
      setVar("--globe-n", n.toFixed(3));
      // Squash and stretch with speed, and a little squeeze when pressed.
      // (Not while a finger holds it: then it just follows.)
      const sp = reduced || dragging ? 0 : Math.min(0.07, Math.abs(v) * 0.03);
      setVar("--globe-sx", ((1 + sp) * (1 + 0.035 * press)).toFixed(4));
      setVar("--globe-sy", ((1 - sp * 0.6) * (1 - 0.05 * press)).toFixed(4));

      const lights = renderLayers(layers, world, n);
      const cam = p - 0.5 + (isRtl ? -tilt : tilt);
      compose(sctx, layers, lights, n, cam, isRtl);

      // The lens: what's under the ball, magnified more at the centre than at the rim.
      const cw = sc.width,
        ch = sc.height;
      const kx = (inset + vis * travel + D / 2) * dpr,
        ky = (wh / 2) * dpr;
      const R = (D / 2) * dpr;
      lctx.setTransform(1, 0, 0, 1, 0, 0);
      lctx.clearRect(0, 0, lc.width, lc.height);
      lctx.imageSmoothingEnabled = false;
      const rings: [number, number][] = [
        [1, 1.06],
        [0.9, 1.18],
        [0.76, 1.32],
        [0.58, 1.44],
      ];
      for (const [f, m] of rings) {
        lctx.save();
        lctx.beginPath();
        lctx.arc(R, R, R * f, 0, Math.PI * 2);
        lctx.clip();
        const sw = (R * 2) / m;
        lctx.drawImage(sc, kx - sw / 2, ky - sw / 2, sw, sw, 0, 0, R * 2, R * 2);
        lctx.restore();
      }
      // The snow resting in the bottom of the ball.
      {
        const top = R + PILE * R;
        const g = lctx.createLinearGradient(0, top - R * 0.06, 0, R * 2);
        g.addColorStop(0, n < 0.5 ? "rgba(255,255,255,0.95)" : "rgba(214,220,255,0.92)");
        g.addColorStop(0.35, n < 0.5 ? "rgba(236,242,255,0.9)" : "rgba(150,156,230,0.9)");
        g.addColorStop(1, n < 0.5 ? "rgba(196,210,240,0.9)" : "rgba(80,80,160,0.9)");
        lctx.save();
        lctx.beginPath();
        lctx.arc(R, R, R * 0.99, 0, Math.PI * 2);
        lctx.clip();
        lctx.beginPath();
        // A gentle drift, higher on one side, rippling slowly.
        lctx.moveTo(0, top + R * 0.05);
        for (let i = 0; i <= 12; i++) {
          const x = (i / 12) * R * 2;
          lctx.lineTo(x, top + Math.sin(i * 0.9 + 0.6) * R * 0.025 + (i / 12 - 0.5) * R * 0.05);
        }
        lctx.lineTo(R * 2, R * 2);
        lctx.lineTo(0, R * 2);
        lctx.closePath();
        lctx.fillStyle = g;
        lctx.fill();
        lctx.restore();
      }
      // Snow (with a little glitter by day, glowing flakes at night).
      const accel = reduced || dt <= 0 ? 0 : ((v - prevV) / dt) * travel * (isRtl ? -1 : 1);
      if (!reduced && dt > 0) stepFlakes(dt, accel);
      for (const f of flakes) {
        const tw = 0.6 + 0.4 * Math.sin(world * 3 + f.tw * 3);
        const x = R + f.x * R,
          y = R + f.y * R,
          rr = f.r * dpr * (D / 40);
        const day = 1 - n;
        const col =
          day > 0.5
            ? f.hue > 0.86
              ? "255,214,140"
              : f.hue > 0.74
                ? "255,200,228"
                : "255,255,255"
            : f.hue > 0.6
              ? "196,226,255"
              : "255,255,255";
        const resting = f.y >= PILE + f.sink - 0.01 && Math.abs(f.vy) < 0.05;
        if (resting && tw < 0.9 && n < 0.5) continue; // buried in the white pile by day; a few glint
        lctx.fillStyle = `rgba(${col},${(0.7 + 0.3 * tw).toFixed(3)})`;
        lctx.beginPath();
        lctx.arc(x, y, rr, 0, Math.PI * 2);
        lctx.fill();
        if (n > 0.4 || (tw > 0.97 && f.hue > 0.74)) {
          lctx.globalAlpha = 0.35 * Math.max(n, tw > 0.97 ? 0.8 : 0);
          lctx.drawImage(glowSprite(`rgb(${col})`), x - rr * 3.2, y - rr * 3.2, rr * 6.4, rr * 6.4);
          lctx.globalAlpha = 1;
        }
      }

      // Aim the highlights at the light: the sun by day, the moon by night.
      const bd = bodies(n);
      const src = n < 0.5 ? bd.sun : bd.moon;
      const [lx, ly] = toCanvas(src[0], src[1], cw, ch, cam, "sky", isRtl);
      let dx = lx - kx,
        dy = ly - ky - ch * 0.8; // lights are high in the sky
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
      setVar("--globe-hx", (dx * D * 0.12).toFixed(2) + "px");
      setVar("--globe-hy", (Math.min(0, dy) * D * 0.05).toFixed(2) + "px");
      setVar("--globe-ha", (Math.atan2(dy, dx) * (180 / Math.PI) + 90).toFixed(1) + "deg");
      prevV = v;
    };

    // The loop runs only while the switch is on screen and the page is visible.
    let raf = 0,
      last = 0,
      onScreen = true;
    const settled = () =>
      Math.abs(target - p) < 0.0005 &&
      Math.abs(v) < 0.0005 &&
      Math.abs(press - pressTarget) < 0.002 &&
      Math.abs(tilt - tiltTarget) < 0.0005;
    const frame = (now: number) => {
      raf = 0;
      // At rest the little world runs at 30 frames a second (pixel art doesn't need more), and at
      // 15 once nobody has touched the switch for a while; the ball always moves at full rate.
      const gap = now - touched > 12000 ? 64 : 30;
      if (last && now - last < gap && settled() && !dragging && pending === null) {
        schedule();
        return;
      }
      const dt = last ? Math.min(0.08, (now - last) / 1000) : 1 / 60;
      last = now;
      if (!dragging) {
        // Two sub-steps keep the stiff spring stable on slow frames.
        for (let i = 0; i < 2; i++) {
          const h = dt / 2;
          const a = 170 * (target - p) - 17.5 * v; // a soft overshoot, settled in about half a second
          v += a * h;
          p += v * h;
        }
      }
      press += (pressTarget - press) * Math.min(1, dt * 18);
      tilt += (tiltTarget - tilt) * Math.min(1, dt * 6);
      if (!reduced) world += dt;
      if (pending !== null && (Math.abs(p - (pending ? 0 : 1)) > 0.5 || now - pendingAt > 380)) {
        const d = pending;
        pending = null;
        setSiteTone(d);
      }
      draw(dt);
      if ((!reduced && onScreen && !document.hidden) || !settled() || pending !== null) schedule();
      else last = 0;
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };

    const set = (d: boolean, fromSite = false) => {
      touched = performance.now();
      const tg = d ? 1 : 0;
      if (tg === target && !fromSite) return;
      target = tg;
      setDark(d);
      if (reduced) {
        p = tg;
        v = 0;
        if (!fromSite) setSiteTone(d);
        draw(0);
        return;
      }
      if (!fromSite) {
        // Shake the snow globe, then change the page as the ball crosses the middle.
        stir(1);
        pending = d;
        pendingAt = performance.now();
      }
      schedule();
    };

    // Dragging the ball scrubs the day; a tap (or Enter / Space) just flips it.
    let startX = 0,
      startP = 0,
      moved = false,
      lastX = 0,
      lastT = 0,
      velX = 0;
    let suppressClick = false;
    const onDown = (e: PointerEvent) => {
      touched = performance.now();
      if (e.button !== 0) return;
      startX = lastX = e.clientX;
      lastT = performance.now();
      startP = p;
      moved = false;
      pressTarget = 1;
      b.setPointerCapture?.(e.pointerId);
      schedule();
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && !b.hasPointerCapture?.(e.pointerId)) {
        // Hover: the world leans a little toward the pointer.
        const r = b.getBoundingClientRect();
        tiltTarget = ((e.clientX - r.left) / r.width - 0.5) * 0.18;
        schedule();
        return;
      }
      if (!b.hasPointerCapture?.(e.pointerId)) return;
      const dx = e.clientX - startX;
      if (!moved && Math.abs(dx) < 4) return;
      moved = true;
      dragging = true;
      const now = performance.now();
      velX = (e.clientX - lastX) / Math.max(1, now - lastT);
      lastX = e.clientX;
      lastT = now;
      const dir = rtl() ? -1 : 1;
      const np = Math.max(-0.08, Math.min(1.08, startP + (dx / Math.max(1, travel)) * dir));
      v = (np - p) * 60;
      p = np;
      schedule();
    };
    const onUp = (e: PointerEvent) => {
      pressTarget = 0;
      if (b.hasPointerCapture?.(e.pointerId)) b.releasePointerCapture(e.pointerId);
      if (dragging) {
        dragging = false;
        suppressClick = true;
        const dir = rtl() ? -1 : 1;
        const fling = velX * dir;
        const d = Math.abs(fling) > 0.35 ? fling > 0 : p > 0.5;
        const tg = d ? 1 : 0;
        if (tg !== target) {
          target = tg;
          setDark(d);
          pending = d;
          pendingAt = performance.now();
        }
      }
      schedule();
    };
    const onLeave = () => {
      tiltTarget = 0;
      pressTarget = 0;
      schedule();
    };
    const onEnter = () => {
      touched = performance.now();
      if (!reduced) stir(0.25);
      schedule();
    };
    const onClick = (e: MouseEvent) => {
      if (suppressClick) {
        suppressClick = false;
        e.preventDefault();
        return;
      }
      set(target !== 1);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      // Arrows move the ball that way on screen.
      const towardEnd = e.key === "ArrowRight" ? !rtl() : rtl();
      set(towardEnd);
    };
    b.addEventListener("pointerdown", onDown);
    b.addEventListener("pointermove", onMove);
    b.addEventListener("pointerup", onUp);
    b.addEventListener("pointercancel", onUp);
    b.addEventListener("pointerleave", onLeave);
    b.addEventListener("pointerenter", onEnter);
    b.addEventListener("click", onClick);
    b.addEventListener("keydown", onKey);

    // Follow the theme when it changes elsewhere (the picker, or "automatic" following the device).
    rememberTheme();
    const mo = new MutationObserver(() => {
      rememberTheme();
      const d = isDarkNow();
      if ((d ? 1 : 0) !== target && pending === null) set(d, true);
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-tone", "data-theme"] });

    const io = new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting;
      if (onScreen) schedule();
    });
    io.observe(b);
    const ro = new ResizeObserver(() => {
      measure();
      draw(0);
    });
    ro.observe(wl);
    const onVis = () => !document.hidden && schedule();
    document.addEventListener("visibilitychange", onVis);
    const onReduce = () => {
      reduced = reduceMq.matches;
      schedule();
    };
    reduceMq.addEventListener?.("change", onReduce);

    b.dataset.ready = "";
    draw(0);
    schedule();
    return () => {
      cancelAnimationFrame(raf);
      mo.disconnect();
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      reduceMq.removeEventListener?.("change", onReduce);
      b.removeEventListener("pointerdown", onDown);
      b.removeEventListener("pointermove", onMove);
      b.removeEventListener("pointerup", onUp);
      b.removeEventListener("pointercancel", onUp);
      b.removeEventListener("pointerleave", onLeave);
      b.removeEventListener("pointerenter", onEnter);
      b.removeEventListener("click", onClick);
      b.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <button
      ref={btn}
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label={label}
      title={label}
      className={cn("globe", className)}
      data-testid="theme-globe"
    >
      <span ref={well} className="globe-well" aria-hidden>
        <canvas ref={sceneCv} className="globe-scene" />
        <span className="globe-floor" />
        <span className="globe-cover" />
      </span>
      <span ref={knob} className="globe-knob" aria-hidden>
        <canvas ref={lensCv} className="globe-lens" />
        <span className="globe-glass" />
        <span className="globe-rim" />
        <span className="globe-spec" />
        <span className="globe-glint" />
      </span>
    </button>
  );
}
