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
  type Figure,
  type Frame,
} from "./island";
import { ISLANDERS, createWorld, modeWords, poseOf, screenToGround, settled, stepWorld, type Input } from "./critters";

const SPIN_SPEED = 0.22; // radians per second
const DRAG_YAW = 0.009; // radians per CSS pixel
const DRAG_PITCH = 0.005;
const KEY_YAW = Math.PI / 16;
const KEY_PITCH = 0.08;
const WINK_MS = 1400;
const DOUBLE_TAP_MS = 450;
const NUDGE_MS = 280; // a keyboard press on a pad arrow walks this long
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
const FIGURE_TILES = [TILE.figure1, TILE.figure2, TILE.figure3];

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const coarsePointer = () => window.matchMedia("(pointer: coarse)").matches;
/** Whether the element shows keyboard focus (false where :focus-visible is not supported). */
const keyFocused = (el: Element | null) => {
  try {
    return !!el && el === document.activeElement && el.matches(":focus-visible");
  } catch {
    return false;
  }
};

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
  inks[INK.figure] = get("--color-figure-ink");
  const tiles: string[] = new Array(TILE_COUNT).fill("");
  tiles[TILE.sandLit] = get("--color-sand");
  tiles[TILE.sandShade] = get("--color-sand-shade");
  tiles[TILE.grassLit] = get("--color-grass");
  tiles[TILE.grassShade] = get("--color-grass-shade");
  tiles[TILE.rockLit] = get("--color-rock");
  tiles[TILE.rockShade] = get("--color-rock-shade");
  tiles[TILE.lava] = get("--color-lava");
  tiles[TILE.dolphin] = get("--color-dolphin");
  tiles[TILE.tag] = get("--color-tag");
  ISLANDERS.forEach((who, i) => (tiles[FIGURE_TILES[i]] = get(who.tile)));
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
  INK.figure,
];

type Grid = { cols: number; rows: number; cellW: number; cellH: number; font: string; padX: number; padY: number };

export function Scene() {
  const wrap = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [terrainData] = useState(buildTerrain);
  const terrain = useRef(terrainData);
  const [worldData] = useState(() => createWorld(terrainData, START.yaw));
  const world = useRef(worldData);
  // The islander the visitor holds (null: none), the keys held for it, and what the physics reads.
  const [selected, setSelected] = useState<number | null>(null);
  const [everHeld, setEverHeld] = useState(false);
  const [mode, setMode] = useState("");
  // Keyboard focus on the scene with nobody held: the tag over Pip says "Press C to play".
  const [keyFocus, setKeyFocus] = useState(false);
  const [coarse] = useState(coarsePointer);
  const keys = useRef(new Set<string>());
  const input = useRef<Input>({ selected: null, move: [0, 0], jump: false, wander: !reducedMotion() });
  const shownMode = useRef("");
  const tagRef = useRef<{ selected: number | null; hint: string | null }>({ selected: null, hint: null });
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
    const tags = tagRef.current;
    const figures: Figure[] = world.current.critters.map((c, i) => ({
      x: c.x,
      y: c.y,
      z: c.z,
      art: poseOf(c),
      tile: FIGURE_TILES[i],
      swimming: c.mode === "swim",
      splash: c.splash > 0 ? [c.splashX, c.splashZ] : null,
      tag: tags.selected === i ? ISLANDERS[i].name : tags.selected === null && i === 0 ? tags.hint : null,
      point: true,
    }));
    const f = renderFrame(terrain.current, { ...view.current, figures, fit: tags.selected !== null }, g.cols, g.rows, g.cellW, g.cellH);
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
    el.dataset.critters = JSON.stringify(
      world.current.critters.map((c, i) => {
        const b = f.figures.find((d) => d.index === i);
        return {
          i,
          name: ISLANDERS[i].name,
          mode: c.mode,
          wx: +c.x.toFixed(4),
          wy: +c.y.toFixed(4),
          wz: +c.z.toFixed(4),
          vx: +c.vx.toFixed(4),
          vy: +c.vy.toFixed(4),
          vz: +c.vz.toFixed(4),
          box: b ? [b.col * g.cellW + g.padX, b.row * g.cellH + g.padY, b.width * g.cellW, b.height * g.cellH].map(Math.round) : null,
        };
      }),
    );
    el.dataset.selected = tags.selected === null ? "" : String(tags.selected);
  }, []);

  const request = useCallback(() => {
    if (!pending.current) pending.current = requestAnimationFrame(draw);
  }, [draw]);

  // Size the character grid to the stage: larger type on larger screens, whole cells only.
  useEffect(() => {
    const el = canvas.current;
    const box = stage.current;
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
      const inp = input.current;
      const steering = keys.current.size > 0 || inp.jump;
      const busy = steering || !settled(world.current) || (inp.wander && live.current);
      if (!drifting.current && !live.current && !asked && !busy) {
        loop.current = 0;
        return;
      }
      if (drifting.current) v.yaw += dt * SPIN_SPEED;
      if (live.current || asked) v.time += dt;
      // Arrow keys steer relative to the screen: up walks away from you, right walks right.
      let right = 0;
      let forward = 0;
      for (const k of keys.current) {
        const a = ARROWS[k];
        if (a) {
          right += a[0];
          forward += a[1];
        }
      }
      inp.move = screenToGround(v.yaw, right, forward);
      inp.wander = live.current;
      const events = stepWorld(world.current, dt, inp, live.current);
      const sel = inp.selected;
      if (sel !== null) {
        const who = ISLANDERS[sel].name;
        if (events.some((e) => e.critter === sel && e.kind === "lava")) setAnnounce(`Ouch! ${who} bounced off the hot lava.`);
        const c = world.current.critters[sel];
        const now = c.mode === "air" && c.hot === 0 ? shownMode.current : modeWords(c);
        if (now !== shownMode.current) {
          shownMode.current = now;
          setMode(now);
          if (now !== "bouncing off the lava") setAnnounce(`${who} is ${now}.`);
        }
      }
      draw();
      loop.current = requestAnimationFrame(tick);
    };
    loop.current = requestAnimationFrame(tick);
  }, [draw]);

  useEffect(() => () => cancelAnimationFrame(loop.current), []);

  // Selection and the hint over Pip: read by draw(), so keep them in a ref and redraw on change. Keyboard
  // focus names the key that picks an islander; a pointer gets "click me" or "tap me" until the first hold.
  useEffect(() => {
    tagRef.current = { selected, hint: keyFocus ? "Press C to play" : everHeld ? null : coarse ? "tap me" : "click me" };
    input.current.selected = selected;
    if (selected === null) keys.current.clear();
    request();
  }, [selected, everHeld, keyFocus, coarse, request]);

  /** Re-reads whether the scene shows keyboard focus (after a key, a click or a focus change). */
  const syncFocus = () => setKeyFocus(keyFocused(canvas.current));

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

  /** What sits under a pointer: an islander, a dolphin (nearest first, with slack for small fingers), the sun, or nothing. */
  const hitAt = (clientX: number, clientY: number): { figure: number } | { dolphin: number } | "sun" | null => {
    const el = canvas.current;
    const f = frame.current;
    const g = grid.current;
    if (!el || !f || !g) return null;
    const rect = el.getBoundingClientRect();
    const col = (clientX - rect.left - g.padX) / g.cellW;
    const row = (clientY - rect.top - g.padY) / g.cellH;
    // A tag (the name or the "tap me" invitation) and its pointer pick the islander they label, first.
    for (const t of [...f.tags].reverse()) {
      if (col >= t.col && col < t.col + t.width && row >= t.row && row < t.row + t.height) return { figure: t.index };
      const p = t.point;
      if (p && col >= p.col && col < p.col + 1 && row >= p.row && row < p.row + 1) return { figure: t.index };
    }
    // Islanders are small, so they get a generous target: 44px across at the smallest type.
    const slackX = Math.max(1, (44 / g.cellW - 3) / 2);
    const slackY = Math.max(1, (44 / g.cellH - 3) / 2);
    for (const d of [...f.figures].reverse()) {
      if (col >= d.col - slackX && col < d.col + d.width + slackX && row >= d.row - slackY - 1 && row < d.row + d.height + slackY)
        return { figure: d.index };
    }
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

  /** Takes hold of islander i (or lets go with null). Holding one stops the drift, so "up" stays put. */
  const select = (i: number | null) => {
    keys.current.clear();
    input.current.jump = false;
    setSelected(i);
    // The pad is about to go: if focus was on one of its buttons, hand it back to the scene so the
    // keyboard keeps working (otherwise it would fall to the page body).
    if (i === null && wrap.current?.contains(document.activeElement) && document.activeElement !== canvas.current)
      canvas.current?.focus({ preventScroll: true });
    if (i === null) {
      setAnnounce("You let go. Arrow keys turn the island again.");
      return;
    }
    hold();
    setEverHeld(true);
    const c = world.current.critters[i];
    shownMode.current = modeWords(c);
    setMode(shownMode.current);
    setAnnounce(`You have ${ISLANDERS[i].name}, ${shownMode.current}. Arrow keys move, Space jumps, Escape lets go.`);
    canvas.current?.focus({ preventScroll: true });
    animate();
  };

  const jump = () => {
    if (input.current.selected === null) return;
    input.current.jump = true;
    animate();
  };

  /** A pad arrow held down (pointer) or pressed once (keyboard: a short nudge). */
  const press = (key: string) => {
    keys.current.add(key);
    animate();
  };
  const release = (key: string) => keys.current.delete(key);
  const nudge = (key: string) => {
    press(key);
    window.setTimeout(() => release(key), NUDGE_MS);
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

  const label = `A colourful island drawn in ASCII characters, with a smoking volcano, green hills and a sandy beach, three little islanders called ${ISLANDERS.map((w) => w.name).join(", ")} who walk and swim, and a pod of ${DOLPHINS.length} dolphins swimming round it and leaping out of the water. Seen facing ${place.facing}; ${place.sun}${wink ? " and winking" : ""}.`;

  return (
    <div
      ref={wrap}
      className="scene"
      onKeyDown={(e) => {
        const onButton = e.target instanceof HTMLButtonElement;
        const held = selected;
        if (held !== null && ARROWS[e.key]) {
          e.preventDefault();
          press(e.key);
        } else if (held !== null && e.key === " " && !onButton) {
          e.preventDefault();
          jump();
        } else if (held !== null && (e.key === "Escape" || e.key === "Home")) {
          e.preventDefault();
          select(null);
        } else if (e.key === "c" || e.key === "C") {
          e.preventDefault();
          select(held === null ? 0 : held + 1 < ISLANDERS.length ? held + 1 : null);
        } else if (onButton) {
          return;
        } else if (ARROWS[e.key]) {
          e.preventDefault();
          const [r, f] = ARROWS[e.key];
          turn(-r * KEY_YAW, f * KEY_PITCH);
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
        syncFocus();
      }}
      onKeyUp={(e) => release(e.key)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) keys.current.clear();
      }}
    >
      <div ref={stage} className="stage">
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
            syncFocus();
            const hit = hitAt(e.clientX, e.clientY);
            if (hit && typeof hit === "object" && "figure" in hit) {
              lastTap.current = 0;
              select(hit.figure === selected ? null : hit.figure);
              return;
            }
            if (hit === "sun") {
              lastTap.current = 0;
              winkOnce();
              return;
            }
            if (hit && "dolphin" in hit) {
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
          onFocus={syncFocus}
          onBlur={() => setKeyFocus(false)}
        />
      </div>
      {selected !== null && (
        <div className="pad" role="group" aria-label={`Move ${ISLANDERS[selected].name}`}>
          <p className="pad-note">
            <strong>{ISLANDERS[selected].name}</strong>{" "}
            {!coarse
              ? `is ${mode}. Arrow keys move, Space jumps.`
              : mode === "walking"
                ? "is on land. Hold an arrow to move."
                : mode === "swimming"
                  ? "is in the water."
                  : `is ${mode}.`}
          </p>
          <div className="pad-keys">
            {(
              [
                ["Jump", "jump", "Jump"],
                ["ArrowUp", "up", "\u2191"],
                ["Let go", "go", "Let go"],
                ["ArrowLeft", "left", "\u2190"],
                ["ArrowDown", "down", "\u2193"],
                ["ArrowRight", "right", "\u2192"],
              ] as const
            ).map(([key, area, text]) => {
              const arrow = key.startsWith("Arrow");
              const names: Record<string, string> = { up: "Move away", down: "Move closer", left: "Move left", right: "Move right" };
              return (
                <button
                  key={key}
                  type="button"
                  className={`pad-key pad-${area}`}
                  aria-label={arrow ? names[area] : undefined}
                  onPointerDown={(e) => {
                    e.preventDefault(); // keep focus on the scene so the arrow keys still work
                    if (!arrow) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    press(key);
                  }}
                  onPointerUp={() => arrow && release(key)}
                  onPointerCancel={() => arrow && release(key)}
                  onLostPointerCapture={() => arrow && release(key)}
                  onClick={(e) => {
                    if (key === "Jump") jump();
                    else if (key === "Let go") select(null);
                    else if (e.detail === 0) nudge(key);
                  }}
                >
                  {text}
                </button>
              );
            })}
          </div>
        </div>
      )}
      {/* The wish removed the visible hint; its words stay here for screen readers and keyboard users. */}
      <p id={hintId} className="sr-only">
        Click or tap one of the three islanders, or press C, to take hold of it: then the arrow keys walk it round the
        island and swim it through the sea, Space jumps, and Escape lets go. Drag or use the arrow keys to turn the
        island; that also stops it drifting. Tap a dolphin, or press D, to make
        it leap. Tap the sun, or press Enter, to make it wink. Press P to pause or restart all the motion. Double-tap, or
        press Escape, to return to the opening view.
      </p>
      <p className="sr-only" role="status" aria-live="polite">
        {announce}
      </p>
    </div>
  );
}
