import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  DOLPHINS,
  INK,
  INK_COUNT,
  LEAP_SECONDS,
  START,
  TILE,
  TILE_COUNT,
  buildTerrain,
  clampPitch,
  facing,
  leapPhase,
  renderFrame,
  sunPlace,
  type Frame,
} from "./island";

const SPIN_SPEED = 0.22; // radians per second
const DRAG_YAW = 0.009; // radians per CSS pixel
const DRAG_PITCH = 0.005;
const KEY_YAW = Math.PI / 16;
const KEY_PITCH = 0.08;
const WINK_MS = 1400;
const DOUBLE_TAP_MS = 450;

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

type Palette = { inks: string[]; tiles: string[] };

/** Canvas colours are read from the CSS tokens, so the canvas and the page share one palette. */
function readPalette(el: Element): Palette {
  const css = getComputedStyle(el);
  const get = (name: string) => css.getPropertyValue(name).trim();
  const inks: string[] = new Array(INK_COUNT).fill("");
  inks[INK.water] = get("--color-sea");
  inks[INK.shallow] = get("--color-lagoon");
  inks[INK.cloud] = get("--color-cloud");
  inks[INK.smoke] = get("--color-smoke");
  inks[INK.sun] = get("--color-ink");
  inks[INK.sand] = get("--color-sand-ink");
  inks[INK.grass] = get("--color-grass-ink");
  inks[INK.rock] = get("--color-rock-ink");
  inks[INK.lava] = get("--color-lava-ink");
  inks[INK.frond] = get("--color-frond");
  inks[INK.trunk] = get("--color-trunk");
  inks[INK.dolphin] = get("--color-dolphin-ink");
  inks[INK.splash] = get("--color-splash");
  const tiles: string[] = new Array(TILE_COUNT).fill("");
  tiles[TILE.sandLit] = get("--color-sand");
  tiles[TILE.sandShade] = get("--color-sand-shade");
  tiles[TILE.grassLit] = get("--color-grass");
  tiles[TILE.grassShade] = get("--color-grass-shade");
  tiles[TILE.rockLit] = get("--color-rock");
  tiles[TILE.rockShade] = get("--color-rock-shade");
  tiles[TILE.lava] = get("--color-lava");
  tiles[TILE.dolphin] = get("--color-dolphin");
  return { inks, tiles };
}

// Draw order: tiles first, then characters back to front.
const INK_ORDER = [
  INK.water,
  INK.shallow,
  INK.splash,
  INK.cloud,
  INK.smoke,
  INK.sand,
  INK.grass,
  INK.rock,
  INK.lava,
  INK.trunk,
  INK.frond,
  INK.dolphin,
  INK.sun,
];

type Grid = { cols: number; rows: number; cellW: number; cellH: number; font: string; padX: number; padY: number };

export function Scene() {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const terrain = useRef(buildTerrain());
  const view = useRef({ yaw: START.yaw, pitch: START.pitch, time: 0, wink: false, leaps: DOLPHINS.map(() => -Infinity) });
  const grid = useRef<Grid | null>(null);
  const palette = useRef<Palette | null>(null);
  const frame = useRef<Frame | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; yaw: number; pitch: number; moved: boolean } | null>(null);
  const lastTap = useRef(0);
  const pending = useRef(0);
  const winkTimer = useRef(0);
  // The animation loop runs while the island drifts, while the sea is alive, or while an asked-for leap
  // is in the air (so a tap still makes a dolphin leap with reduced motion or with the sea paused).
  const drifting = useRef(!reducedMotion());
  const live = useRef(!reducedMotion());
  const loop = useRef(0);

  const [spinning, setSpinning] = useState(() => !reducedMotion());
  const [wink, setWink] = useState(false);
  const [place, setPlace] = useState(() => ({ facing: facing(START.yaw), sun: sunPlace(START.yaw) }));
  const [paused, setPaused] = useState(false);
  const [overTarget, setOverTarget] = useState(false);
  const [announce, setAnnounce] = useState("");
  const hintId = useId();

  const draw = useCallback(() => {
    pending.current = 0;
    const el = canvas.current;
    const g = grid.current;
    if (!el || !g) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const f = renderFrame(terrain.current, view.current, g.cols, g.rows, g.cellW, g.cellH);
    frame.current = f;
    const dpr = el.width / el.clientWidth || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, el.clientWidth, el.clientHeight);
    const pal = (palette.current ??= readPalette(el));

    // Tiles: one rectangle per run of equal tiles in a row, snapped to whole pixels so no seams show.
    const x = (c: number) => Math.round(g.padX + c * g.cellW);
    for (let r = 0; r < f.rows; r++) {
      const y = Math.round(g.padY + r * g.cellH);
      let c = 0;
      while (c < f.cols) {
        const t = f.tile[r * f.cols + c];
        let end = c + 1;
        while (end < f.cols && f.tile[r * f.cols + end] === t) end++;
        if (t) {
          ctx.fillStyle = pal.tiles[t];
          ctx.fillRect(x(c), y, x(end) - x(c), g.cellH);
        }
        c = end;
      }
    }

    // Characters: one fillText per row and ink; the monospace advance keeps every character in its column.
    ctx.font = g.font;
    ctx.textBaseline = "top";
    for (const color of INK_ORDER) {
      ctx.fillStyle = pal.inks[color];
      for (let r = 0; r < f.rows; r++) {
        let line = "";
        let any = false;
        for (let c = 0; c < f.cols; c++) {
          const i = r * f.cols + c;
          if (f.ink[i] === color) {
            line += f.chars[i];
            any = true;
          } else line += " ";
        }
        if (any) ctx.fillText(line, g.padX, g.padY + r * g.cellH + g.cellH * 0.08);
      }
    }
    const next = { facing: facing(view.current.yaw), sun: sunPlace(view.current.yaw) };
    setPlace((p) => (p.facing === next.facing && p.sun === next.sun ? p : next));
    el.dataset.yaw = view.current.yaw.toFixed(3);
    el.dataset.pitch = view.current.pitch.toFixed(3);
    el.dataset.sun = f.sun
      ? [f.sun.col * g.cellW + g.padX, f.sun.row * g.cellH + g.padY, f.sun.width * g.cellW, f.sun.height * g.cellH]
          .map((n) => Math.round(n))
          .join(",")
      : "";
    el.dataset.time = view.current.time.toFixed(3);
    el.dataset.dolphins = JSON.stringify(
      f.dolphins.map((d) => ({
        i: d.index,
        x: Math.round(d.col * g.cellW + g.padX),
        y: Math.round(d.row * g.cellH + g.padY),
        w: Math.round(d.width * g.cellW),
        h: Math.round(d.height * g.cellH),
        leaping: d.leaping,
      })),
    );
  }, []);

  const request = useCallback(() => {
    if (!pending.current) pending.current = requestAnimationFrame(draw);
  }, [draw]);

  // Size the character grid to the stage: larger type on larger screens, whole cells only.
  useEffect(() => {
    const el = canvas.current;
    const box = wrap.current;
    if (!el || !box) return;
    const measure = () => {
      const w = box.clientWidth;
      const h = box.clientHeight;
      if (!w || !h) return;
      const size = Math.round(Math.min(17, Math.max(10, Math.min(w / 36, h / 30))));
      const family = getComputedStyle(el).fontFamily;
      const font = `700 ${size}px ${family}`;
      const ctx = el.getContext("2d");
      if (!ctx) return;
      ctx.font = font;
      const cellW = ctx.measureText("M").width || size * 0.6;
      const cellH = Math.round(size * 1.18);
      const cols = Math.floor(w / cellW);
      const rows = Math.floor(h / cellH);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      grid.current = { cols, rows, cellW, cellH, font, padX: (w - cols * cellW) / 2, padY: (h - rows * cellH) / 2 };
      palette.current = readPalette(el);
      draw();
    };
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    measure();
    return () => ro.disconnect();
  }, [draw]);

  /** Starts the animation loop if it is not running; it stops itself when nothing is moving. */
  const animate = useCallback(() => {
    if (loop.current) return;
    let last = performance.now();
    const tick = (now: number) => {
      // rAF stamps the frame start, which can be a little before the performance.now() above: never step back.
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
      last = Math.max(last, now);
      const v = view.current;
      const asked = v.leaps.some((at) => v.time - at >= 0 && v.time - at < LEAP_SECONDS);
      if (!drifting.current && !live.current && !asked) {
        loop.current = 0;
        return;
      }
      if (drifting.current) v.yaw += dt * SPIN_SPEED;
      v.time += dt;
      draw();
      loop.current = requestAnimationFrame(tick);
    };
    loop.current = requestAnimationFrame(tick);
  }, [draw]);

  useEffect(() => () => cancelAnimationFrame(loop.current), []);

  // Drift: turns the island. Sea life: rolls the waves, bubbles the lava, lifts the smoke, swims the dolphins.
  useEffect(() => {
    drifting.current = spinning;
    live.current = !paused && !reducedMotion();
    animate();
  }, [spinning, paused, animate]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => {
      if (!mq.matches) return;
      live.current = false;
      setSpinning(false);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    view.current.wink = wink;
    request();
  }, [wink, request]);

  useEffect(() => () => window.clearTimeout(winkTimer.current), []);

  // The wish removed the Spin button, so taking hold of the island is the pause: a drag or a key turn
  // stops the drift for the rest of the visit. Only a deliberate reset starts it again.
  const hold = () => setSpinning(false);

  const winkOnce = () => {
    setWink(true);
    window.clearTimeout(winkTimer.current);
    winkTimer.current = window.setTimeout(() => setWink(false), WINK_MS);
  };

  /** What sits under a pointer: a dolphin (nearest first, one cell of slack for small fingers), the sun, or nothing. */
  const hitAt = (clientX: number, clientY: number): { dolphin: number } | "sun" | null => {
    const el = canvas.current;
    const f = frame.current;
    const g = grid.current;
    if (!el || !f || !g) return null;
    const rect = el.getBoundingClientRect();
    const col = (clientX - rect.left - g.padX) / g.cellW;
    const row = (clientY - rect.top - g.padY) / g.cellH;
    for (const d of [...f.dolphins].reverse()) {
      if (col >= d.col - 1 && col < d.col + d.width + 1 && row >= d.row - 1 && row < d.row + d.height + 1) return { dolphin: d.index };
    }
    const s = f.sun;
    if (s && col >= s.col && col < s.col + s.width && row >= s.row && row < s.row + s.height) return "sun";
    return null;
  };

  /** Sends dolphin i up out of the water, unless it is already in the air. */
  const leap = (i: number) => {
    const v = view.current;
    if (leapPhase(i, v.time, v.leaps[i]) >= 0) return false;
    v.leaps[i] = v.time;
    animate();
    request();
    return true;
  };

  /** The D key: the nearest dolphin in view that is swimming leaps; if none is in view, any swimming one. */
  const leapAny = () => {
    const v = view.current;
    const seen = (frame.current?.dolphins ?? []).map((d) => d.index).reverse();
    const pick = [...seen, ...DOLPHINS.map((_, i) => i)].find((i) => leapPhase(i, v.time, v.leaps[i]) < 0);
    if (pick === undefined) return;
    leap(pick);
    setAnnounce("A dolphin leaps out of the water.");
  };

  const togglePause = () => {
    const next = !paused;
    setPaused(next);
    if (next) setSpinning(false);
    setAnnounce(next ? "Paused: the island, sea and dolphins hold still." : "The sea and dolphins move again.");
  };

  const turn = (dYaw: number, dPitch: number) => {
    hold();
    view.current.yaw += dYaw;
    view.current.pitch = clampPitch(view.current.pitch + dPitch);
    setAnnounce(`Facing ${facing(view.current.yaw)}, ${sunPlace(view.current.yaw)}.`);
    request();
  };

  /** Back to the opening view, drifting again as on arrival (still, with reduced motion). */
  const reset = () => {
    view.current.yaw = START.yaw;
    view.current.pitch = START.pitch;
    setSpinning(!reducedMotion() && !paused);
    setAnnounce("Back to the opening view.");
    request();
  };

  const label = `A colourful island drawn in ASCII characters, with a smoking volcano, green hills and a sandy beach, and a pod of ${DOLPHINS.length} dolphins swimming round it and leaping out of the water. Seen facing ${place.facing}; ${place.sun}${wink ? " and winking" : ""}.`;

  return (
    <div ref={wrap} className="scene">
      <canvas
        ref={canvas}
        className="scene-canvas"
        role="img"
        tabIndex={0}
        aria-label={label}
        aria-describedby={hintId}
        data-winking={wink}
        data-spinning={spinning}
        data-paused={paused}
        style={{ cursor: overTarget ? "pointer" : undefined }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: view.current.yaw, pitch: view.current.pitch, moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) {
            if (e.pointerType === "mouse") setOverTarget(hitAt(e.clientX, e.clientY) !== null);
            return;
          }
          const dx = e.clientX - d.x;
          const dy = e.clientY - d.y;
          if (!d.moved && Math.hypot(dx, dy) < 5) return;
          if (!d.moved) {
            d.moved = true;
            hold();
            e.currentTarget.dataset.grabbing = "true";
          }
          // Grab the island: dragging right turns it to the right; dragging down tips it toward you.
          view.current.yaw = d.yaw - dx * DRAG_YAW;
          view.current.pitch = clampPitch(d.pitch + dy * DRAG_PITCH);
          request();
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          delete e.currentTarget.dataset.grabbing;
          if (!d) return;
          if (d.moved) {
            lastTap.current = 0;
            return;
          }
          const hit = hitAt(e.clientX, e.clientY);
          if (hit === "sun") {
            lastTap.current = 0;
            winkOnce();
            return;
          }
          if (hit) {
            lastTap.current = 0;
            leap(hit.dolphin);
            return;
          }
          // Two quick taps on the sea or island bring back the opening view.
          const now = e.timeStamp;
          if (now - lastTap.current < DOUBLE_TAP_MS) {
            lastTap.current = 0;
            reset();
          } else lastTap.current = now;
        }}
        onPointerCancel={(e) => {
          drag.current = null;
          delete e.currentTarget.dataset.grabbing;
        }}
        onPointerLeave={() => setOverTarget(false)}
        onKeyDown={(e) => {
          const moves: Record<string, [number, number]> = {
            ArrowLeft: [KEY_YAW, 0],
            ArrowRight: [-KEY_YAW, 0],
            ArrowUp: [0, KEY_PITCH],
            ArrowDown: [0, -KEY_PITCH],
          };
          const m = moves[e.key];
          if (m) {
            e.preventDefault();
            turn(m[0], m[1]);
          } else if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            winkOnce();
          } else if (e.key === "d" || e.key === "D") {
            e.preventDefault();
            leapAny();
          } else if (e.key === "p" || e.key === "P") {
            e.preventDefault();
            togglePause();
          } else if (e.key === "Escape" || e.key === "Home") {
            e.preventDefault();
            reset();
          }
        }}
      />
      {/* The wish removed the visible hint; its words stay here for screen readers and keyboard users. */}
      <p id={hintId} className="sr-only">
        Drag or use the arrow keys to turn the island; that also stops it drifting. Tap a dolphin, or press D, to make
        it leap. Tap the sun, or press Enter, to make it wink. Press P to pause or restart all the motion. Double-tap, or
        press Escape, to return to the opening view.
      </p>
      <p className="sr-only" role="status" aria-live="polite">
        {announce}
      </p>
    </div>
  );
}
