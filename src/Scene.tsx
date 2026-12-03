import { useCallback, useEffect, useId, useRef, useState } from "react";
import { INK, START, buildTerrain, clampPitch, facing, renderFrame, sunPlace, type Frame } from "./island";

const SPIN_SPEED = 0.22; // radians per second
const DRAG_YAW = 0.009; // radians per CSS pixel
const DRAG_PITCH = 0.005;
const KEY_YAW = Math.PI / 16;
const KEY_PITCH = 0.08;
const WINK_MS = 1400;

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Ink colours are read from the CSS tokens, so the canvas and the page share one palette. */
function readInks(el: Element): string[] {
  const css = getComputedStyle(el);
  const get = (name: string) => css.getPropertyValue(name).trim();
  const out: string[] = [];
  out[INK.land] = get("--color-ink");
  out[INK.water] = get("--color-sea");
  out[INK.cloud] = get("--color-cloud");
  out[INK.sun] = get("--color-ink");
  return out;
}

type Grid = { cols: number; rows: number; cellW: number; cellH: number; font: string; padX: number; padY: number };

export function Scene() {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const terrain = useRef(buildTerrain());
  const view = useRef({ yaw: START.yaw, pitch: START.pitch, time: 0, wink: false });
  const grid = useRef<Grid | null>(null);
  const frame = useRef<Frame | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; yaw: number; pitch: number; moved: boolean } | null>(null);
  const pending = useRef(0);
  const winkTimer = useRef(0);

  const [spinning, setSpinning] = useState(() => !reducedMotion());
  const [wink, setWink] = useState(false);
  const [place, setPlace] = useState(() => ({ facing: facing(START.yaw), sun: sunPlace(START.yaw) }));
  const [overSun, setOverSun] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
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
    ctx.font = g.font;
    ctx.textBaseline = "top";
    const inks = readInks(el);
    // One fillText per row and ink: the monospace advance keeps every character in its column.
    for (const color of [INK.water, INK.cloud, INK.land, INK.sun]) {
      ctx.fillStyle = inks[color];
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
      draw();
    };
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    measure();
    return () => ro.disconnect();
  }, [draw]);

  // Spin: turns the island and rolls the waves. Off by default when motion is reduced.
  useEffect(() => {
    if (!spinning) return;
    let last = performance.now();
    let id = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      view.current.yaw += dt * SPIN_SPEED;
      view.current.time += dt;
      draw();
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [spinning, draw]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => mq.matches && setSpinning(false);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    view.current.wink = wink;
    request();
  }, [wink, request]);

  useEffect(() => () => window.clearTimeout(winkTimer.current), []);

  const winkOnce = () => {
    setWink(true);
    window.clearTimeout(winkTimer.current);
    winkTimer.current = window.setTimeout(() => setWink(false), WINK_MS);
  };

  const hitsSun = (clientX: number, clientY: number) => {
    const el = canvas.current;
    const f = frame.current;
    const g = grid.current;
    if (!el || !f?.sun || !g) return false;
    const rect = el.getBoundingClientRect();
    const col = (clientX - rect.left - g.padX) / g.cellW;
    const row = (clientY - rect.top - g.padY) / g.cellH;
    return col >= f.sun.col && col < f.sun.col + f.sun.width && row >= f.sun.row && row < f.sun.row + f.sun.height;
  };

  const turn = (dYaw: number, dPitch: number) => {
    setSpinning(false);
    view.current.yaw += dYaw;
    view.current.pitch = clampPitch(view.current.pitch + dPitch);
    setAnnounce(`Facing ${facing(view.current.yaw)}, ${sunPlace(view.current.yaw)}.`);
    request();
  };

  const reset = () => {
    setSpinning(false);
    view.current.yaw = START.yaw;
    view.current.pitch = START.pitch;
    request();
  };

  const label = `An island drawn in ASCII characters, seen facing ${place.facing}; ${place.sun}${wink ? " and winking" : ""}.`;

  return (
    <>
      <div ref={wrap} className="scene">
        <canvas
          ref={canvas}
          className="scene-canvas"
          role="img"
          tabIndex={0}
          aria-label={label}
          aria-describedby={hintId}
          data-winking={wink}
          style={{ cursor: overSun ? "pointer" : undefined }}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: view.current.yaw, pitch: view.current.pitch, moved: false };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d || d.id !== e.pointerId) {
              if (e.pointerType === "mouse") setOverSun(hitsSun(e.clientX, e.clientY));
              return;
            }
            const dx = e.clientX - d.x;
            const dy = e.clientY - d.y;
            if (!d.moved && Math.hypot(dx, dy) < 5) return;
            if (!d.moved) {
              d.moved = true;
              setSpinning(false);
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
            if (d && !d.moved && hitsSun(e.clientX, e.clientY)) winkOnce();
          }}
          onPointerCancel={(e) => {
            drag.current = null;
            delete e.currentTarget.dataset.grabbing;
          }}
          onPointerLeave={() => setOverSun(false)}
          onFocus={(e) => setKeyboard(e.currentTarget.matches(":focus-visible"))}
          onBlur={() => setKeyboard(false)}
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
            }
          }}
        />
      </div>
      <div className="controls">
        <p id={hintId} className="hint">
          {keyboard ? "Arrow keys orbit. Enter makes the sun wink." : "Drag to orbit. Tap the sun."}
        </p>
        <div className="buttons">
          <button type="button" className="btn" aria-pressed={spinning} onClick={() => setSpinning((s) => !s)}>
            Spin
          </button>
          <button type="button" className="btn" onClick={reset}>
            Reset view
          </button>
        </div>
        <p className="sr-only" role="status" aria-live="polite">
          {announce}
        </p>
      </div>
    </>
  );
}
