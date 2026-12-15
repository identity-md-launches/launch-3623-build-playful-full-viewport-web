// The island scene, rendered into a grid of characters. Pure functions with no DOM access, so the
// renderer can be tested and reused: build the terrain once, then call renderFrame for each view.
import { FACE_OPEN, FACE_WINK } from "./face";

export type View = {
  yaw: number;
  pitch: number;
  time: number;
  wink: boolean;
  /** Scene time at which each dolphin was last asked to leap (a tap or the D key); -Infinity if never. */
  leaps: number[];
  /** Little characters to stand in the scene this frame (see critters.ts), far or near in any order. */
  figures?: Figure[];
  /** While an islander is held: zoom out, if needed, until the whole sea and a sprite's margin round it is in
   *  view, so a swimmer can never leave the screen. Off for the opening composition. */
  fit?: boolean;
};

/** A character billboard: its feet at a world point, its art, its body tile, and an optional label above it. */
export type Figure = {
  x: number;
  y: number;
  z: number;
  art: string[];
  tile: number;
  /** Swimmers sit in the water: their row is the surface and a white wake trails either side. */
  swimming: boolean;
  /** A splash on the surface at this point, if any. */
  splash: [number, number] | null;
  /** A word on a white tag over the head ("Pip", "click me"), with a pointer under it when `point`. */
  tag: string | null;
  point: boolean;
};

/** Ink of a cell: what colour its character is drawn in. */
export const INK = {
  none: 0,
  water: 1,
  shallow: 2,
  cloud: 3,
  sun: 4,
  sand: 5,
  grass: 6,
  rock: 7,
  lava: 8,
  frond: 9,
  trunk: 10,
  smoke: 11,
  dolphin: 12,
  splash: 13,
  figure: 14,
} as const;
export const INK_COUNT = 15;

/** Tile of a cell: the solid colour block painted behind its character, so the island reads as a coloured shape. */
export const TILE = {
  none: 0,
  sandLit: 1,
  sandShade: 2,
  grassLit: 3,
  grassShade: 4,
  rockLit: 5,
  rockShade: 6,
  lava: 7,
  dolphin: 8,
  tag: 9,
  figure1: 10,
  figure2: 11,
  figure3: 12,
} as const;
export const TILE_COUNT = 13;

export type Frame = {
  cols: number;
  rows: number;
  chars: string[];
  ink: Uint8Array;
  tile: Uint8Array;
  /** The face of the sun in cell units, or null while it is out of view. */
  sun: { col: number; row: number; width: number; height: number } | null;
  /** Each dolphin drawn this frame, in cell units, with whether it is in the air. */
  dolphins: { index: number; col: number; row: number; width: number; height: number; leaping: boolean }[];
  /** Each figure drawn this frame, by its index in View.figures, in cell units (body only, not the tag). */
  figures: { index: number; col: number; row: number; width: number; height: number }[];
  /** Each tag drawn this frame, in cell units, for the figure it labels: its painted box and its pointer cell. */
  tags: { index: number; col: number; row: number; width: number; height: number; point: { col: number; row: number } | null }[];
};

// World: y is up, the island sits on a round slab of sea centred on the origin.
const N = 192; // heightmap samples per side
const EXTENT = 1.45; // heightmap covers [-EXTENT, EXTENT] on x and z
const HMAX = 0.95; // nothing on the island is taller
export const SEA_RADIUS = 1.7;
const SEA_DEPTH = 0.16;
const TARGET = [0, 0.1, 0] as const;
const DISTANCE = 4.6;

export const PITCH_MIN = 0.14;
export const PITCH_MAX = 1.0;
const SUN_AZIMUTH = 2.3;
// Light falls from high and to one side of the sun, so the opening view is side-lit and every slope reads.
const LIGHT_AZIMUTH = SUN_AZIMUTH - 0.9;
const LIGHT_ELEVATION = 0.7;
const SUN_DIR = [
  Math.cos(LIGHT_ELEVATION) * Math.sin(LIGHT_AZIMUTH),
  Math.sin(LIGHT_ELEVATION),
  Math.cos(LIGHT_ELEVATION) * Math.cos(LIGHT_AZIMUTH),
] as const;

/** The opening view: the sun a little right of centre, the island lit from behind and to the right. */
export const START = { yaw: SUN_AZIMUTH + Math.PI + 0.55, pitch: 0.42 };

const LAND_RAMP = ":;=+*#%@"; // light to dark; never blank, so even the sunniest slope keeps some ink

export type Terrain = { height: Float32Array; light: Float32Array; palms: [number, number, number][] };

const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};
const gauss = (x: number, z: number, cx: number, cz: number, w: number) =>
  Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / w);

const ISLAND_SCALE = 1.3; // the shapes below are drawn for a unit island, then scaled up
// The volcano's crater, in world units: lava fills it, smoke rises from it.
export const CRATER = [0.16 * ISLAND_SCALE, -0.12 * ISLAND_SCALE] as const;
export const CRATER_RADIUS = 0.2;
export const LAVA_LINE = 0.6; // the crater only fills with lava above this height
// Height bands for the island's colours.
const BEACH_TOP = 0.05;
const ROCK_LINE = 0.5;
const SHADE_BELOW = 0.38; // sunlight under this paints the darker tile of a band

function rawHeight(wx: number, wz: number): number {
  const x = wx / ISLAND_SCALE;
  const z = wz / ISLAND_SCALE;
  const r = Math.hypot(x, z * 1.18);
  const volcano = 0.82 * gauss(x, z, 0.16, -0.12, 0.085) - 0.13 * gauss(x, z, 0.16, -0.12, 0.007);
  const hill = 0.34 * gauss(x, z, -0.47, 0.3, 0.055);
  const dome = 0.24 * (1 - r);
  const bumps = 0.035 * Math.sin(x * 11 + z * 3) * Math.cos(z * 9 - x * 4) + 0.018 * Math.sin(x * 23 - z * 17);
  const cove = -0.3 * gauss(x, z, 0.6, 0.52, 0.035);
  const edge = smooth((1 - r) / 0.4);
  return (volcano + hill + dome + bumps + cove) * edge - 0.05 - (1 - edge) * 0.2;
}

const STEP = (2 * EXTENT) / (N - 1);

function sample(grid: Float32Array, x: number, z: number, outside: number): number {
  const gx = (x + EXTENT) / STEP;
  const gz = (z + EXTENT) / STEP;
  if (gx < 0 || gz < 0 || gx >= N - 1 || gz >= N - 1) return outside;
  const ix = gx | 0;
  const iz = gz | 0;
  const fx = gx - ix;
  const fz = gz - iz;
  const i = iz * N + ix;
  const a = grid[i] + (grid[i + 1] - grid[i]) * fx;
  const b = grid[i + N] + (grid[i + N + 1] - grid[i + N]) * fx;
  return a + (b - a) * fz;
}

export const heightAt = (t: Terrain, x: number, z: number) => sample(t.height, x, z, -0.3);

/** Heights, sunlight with cast shadows, and palm positions. The sun never moves, so this runs once. */
export function buildTerrain(): Terrain {
  const height = new Float32Array(N * N);
  for (let iz = 0; iz < N; iz++)
    for (let ix = 0; ix < N; ix++) height[iz * N + ix] = rawHeight(-EXTENT + ix * STEP, -EXTENT + iz * STEP);
  const terrain: Terrain = { height, light: new Float32Array(N * N), palms: [] };

  for (let iz = 1; iz < N - 1; iz++) {
    for (let ix = 1; ix < N - 1; ix++) {
      const i = iz * N + ix;
      const nx = -(height[i + 1] - height[i - 1]) / (2 * STEP);
      const nz = -(height[i + N] - height[i - N]) / (2 * STEP);
      const len = Math.hypot(nx, 1, nz);
      let lit = Math.max(0, (nx * SUN_DIR[0] + SUN_DIR[1] + nz * SUN_DIR[2]) / len);
      // Shadow: walk toward the sun and see whether the ground rises above the path.
      let px = -EXTENT + ix * STEP;
      let py = height[i] + 0.004;
      let pz = -EXTENT + iz * STEP;
      for (let s = 0; s < 80 && py < HMAX; s++) {
        px += SUN_DIR[0] * STEP;
        py += SUN_DIR[1] * STEP;
        pz += SUN_DIR[2] * STEP;
        if (sample(height, px, pz, -1) > py) {
          lit *= 0.15;
          break;
        }
      }
      terrain.light[i] = lit;
    }
  }

  // Palms along the shore, picked on a fixed spiral so every visitor sees the same island.
  for (let k = 0; k < 400 && terrain.palms.length < 9; k++) {
    const a = k * 2.399963;
    const r = 0.4 + (k % 37) / 40;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const h = heightAt(terrain, x, z);
    if (h > 0.02 && h < 0.12 && terrain.palms.every(([px, , pz]) => Math.hypot(px - x, pz - z) > 0.28))
      terrain.palms.push([x, h, z]);
  }
  return terrain;
}

const PALM = ["\\|/", " | "];
const PALM_INK = [INK.frond, INK.trunk];
const SMOKE = ["o", "O", "()", "( )"];
const CLOUD = ["  .--.   ", ".(    ).", "(___.__)"];
const CLOUDS = [
  { azimuth: SUN_AZIMUTH + 1.25, top: 0.1 },
  { azimuth: SUN_AZIMUTH - 1.9, top: 0.2 },
  { azimuth: SUN_AZIMUTH + 3.4, top: 0.06 },
];

/** The smiley with rays. No box: only the face's own outline and the rays are drawn. */
export function sunArt(wink: boolean, longRays: boolean): string[] {
  const face = wink ? FACE_WINK : FACE_OPEN;
  const width = face[0].length + 12;
  const mid = 6 + (face[0].length >> 1);
  const grid = Array.from({ length: face.length + 4 }, () => Array<string>(width).fill(" "));
  face.forEach((row, k) => [...row].forEach((ch, m) => (grid[k + 2][m + 6] = ch)));
  const put = (row: number, col: number, ch: string) => (grid[row][col] = ch);
  const last = grid.length - 1;
  put(1, mid - 7, "\\");
  put(1, mid, "|");
  put(1, mid + 7, "/");
  put(last - 1, mid - 7, "/");
  put(last - 1, mid, "|");
  put(last - 1, mid + 7, "\\");
  for (const row of [6, 7]) {
    for (let c = longRays ? 1 : 2; c <= 3; c++) put(row, c, "-");
    for (let c = width - 4; c <= (longRays ? width - 2 : width - 3); c++) put(row, c, "-");
  }
  if (longRays) {
    put(0, mid, "|");
    put(last, mid, "|");
  }
  return grid.map((r) => r.join(""));
}
export const SUN_FACE_OFFSET = { col: 6, row: 2 }; // where the face starts inside sunArt
export const SUN_FACE_SIZE = { width: FACE_OPEN[0].length, height: FACE_OPEN.length };

// Dolphins: a pod swimming laps of the sea between the shore and the rim. Each one leaps on its own
// rhythm (every `every` seconds, `offset` into its cycle at time 0) and whenever it is asked to.
// Angles use the camera's convention: x = r·sin(a), z = r·cos(a).
export const DOLPHINS = [
  { radius: 1.47, start: START.yaw - 0.22, speed: 0.17, every: 8.5, offset: 0.85 }, // mid-leap at time 0
  { radius: 1.58, start: START.yaw + 0.02, speed: 0.17, every: 10.5, offset: 5.4 }, // follows the first
  { radius: 1.5, start: START.yaw - 1.3, speed: -0.14, every: 7.5, offset: 3.1 }, // laps the other way
];
export const LEAP_SECONDS = 1.7;
const LEAP_HEIGHT = 0.5;
const SPLASH_PART = 0.2; // the first and last fifth of a leap throw up a splash

/** How far through a leap dolphin i is at time t (0 to 1), or -1 while it swims. */
export function leapPhase(i: number, time: number, leapAt: number): number {
  const d = DOLPHINS[i];
  const asked = time - leapAt;
  if (asked >= 0 && asked < LEAP_SECONDS) return asked / LEAP_SECONDS;
  const own = (((time + d.offset) % d.every) + d.every) % d.every;
  return own < LEAP_SECONDS ? own / LEAP_SECONDS : -1;
}

// Art faces right; mirror() turns it round. Every character but the wake's "~" sits on the body tile,
// so each pose reads as a filled silhouette: tail flukes, a swept-back dorsal fin, an eye and a beak.
const lines = (text: string) => text.split("\n").slice(1, -1);
const DOLPHIN_SWIM = lines(String.raw`
     |\
~~.-'::'-.
`);
const DOLPHIN_RISE = lines(String.raw`
              _.o=
         |\_.'::::)
     _.-'::::.-'
 \_.-::::.-''
 />-''
`);
const DOLPHIN_TOP = lines(String.raw`
          |\
\     .-'':''''-._
 >===:::::::::::o::=-
/      '-.:::::.-'
`);
const DOLPHIN_DIVE = lines(String.raw`
 \>-..
 /  '-::::-.._|\
       '-.:::::::.
           '-.::::)
              ''o=
`);
const SPLASH = [" . ' . ", "' \\|/ '"];
const MIRROR: Record<string, string> = { "/": "\\", "\\": "/", "(": ")", ")": "(", "<": ">", ">": "<", "`": "'", "'": "`" };
const mirror = (art: string[]) => {
  const w = Math.max(...art.map((r) => r.length));
  return art.map((r) => [...r.padEnd(w)].reverse().map((c) => MIRROR[c] ?? c).join(""));
};
const DOLPHIN_ART = {
  right: { swim: DOLPHIN_SWIM, rise: DOLPHIN_RISE, top: DOLPHIN_TOP, dive: DOLPHIN_DIVE },
  left: { swim: mirror(DOLPHIN_SWIM), rise: mirror(DOLPHIN_RISE), top: mirror(DOLPHIN_TOP), dive: mirror(DOLPHIN_DIVE) },
};

/** A dolphin's place in the world at time t, and its phase through a leap (-1 while it swims). */
export function dolphinAt(i: number, time: number, leapAt: number) {
  const d = DOLPHINS[i];
  const a = d.start + d.speed * time;
  const u = leapPhase(i, time, leapAt);
  const y = u < 0 ? 0 : 4 * LEAP_HEIGHT * u * (1 - u);
  return { x: d.radius * Math.sin(a), y, z: d.radius * Math.cos(a), angle: a, u };
}

/** Where something on the horizon at this azimuth sits across the screen, relative to its centre. */
const skyX = (azimuth: number, yaw: number) => {
  const delta = Math.atan2(Math.sin(azimuth - yaw), -Math.cos(azimuth - yaw));
  return delta / (Math.PI / 2);
};

export function renderFrame(t: Terrain, v: View, cols: number, rows: number, cellW: number, cellH: number): Frame {
  const W = cols * cellW;
  const H = rows * cellH;
  const n = cols * rows;
  const chars: string[] = new Array(n).fill(" ");
  const ink = new Uint8Array(n);
  const tile = new Uint8Array(n);
  const depth = new Float32Array(n).fill(Infinity);
  // Distance to the island alone (not the sea): only land can stand in front of an islander, who always
  // floats in or stands on top of the sea, never behind its surface or the edge of its slab.
  const land = new Float32Array(n).fill(Infinity);

  const cp = Math.cos(v.pitch);
  const C = [
    TARGET[0] + DISTANCE * cp * Math.sin(v.yaw),
    TARGET[1] + DISTANCE * Math.sin(v.pitch),
    TARGET[2] + DISTANCE * cp * Math.cos(v.yaw),
  ];
  let fx = TARGET[0] - C[0];
  let fy = TARGET[1] - C[1];
  let fz = TARGET[2] - C[2];
  const fl = Math.hypot(fx, fy, fz);
  fx /= fl;
  fy /= fl;
  fz /= fl;
  const rl = Math.hypot(fz, fx);
  const rx = -fz / rl;
  const rz = fx / rl;
  // up = right x forward
  const ux = -rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy;

  // Wide screens fit the whole sea; tall ones zoom in until the island spans the width.
  let focal = W > H ? Math.min(W * 1.2, H * 1.45) : Math.min(W * 2.3, H * 1.05);
  // Lens shift: on wide screens the island sits low and the sky gets the top; on tall ones the sun
  // fills the top third, so the island sits a little below the middle.
  let shift = H * (W > H ? 0.12 : 0.1);
  if (v.fit) {
    // Fit the sea: the rim at the surface, the foot of the slab, and the volcano top, each with room for a
    // sprite (three cells wide, three rows tall plus a two-row tag above) inside the edges of the screen.
    let side = 0;
    let top = -Infinity;
    let bottom = Infinity;
    const at = (x: number, y: number, z: number) => {
      const qx = x - C[0];
      const qy = y - C[1];
      const qz = z - C[2];
      const zc = qx * fx + qy * fy + qz * fz;
      if (zc <= 0.1) return;
      const a = (qx * rx + qz * rz) / zc;
      const b = (qx * ux + qy * uy + qz * uz) / zc;
      side = Math.max(side, Math.abs(a));
      top = Math.max(top, b);
      bottom = Math.min(bottom, b);
    };
    for (let k = 0; k < 96; k++) {
      const a = (k / 96) * Math.PI * 2;
      at(SEA_RADIUS * Math.sin(a), 0, SEA_RADIUS * Math.cos(a));
      at(SEA_RADIUS * Math.sin(a), -SEA_DEPTH, SEA_RADIUS * Math.cos(a));
    }
    at(CRATER[0], heightAt(t, CRATER[0], CRATER[1]), CRATER[1]);
    const padX = 3 * cellW;
    const padTop = 5 * cellH;
    const padBottom = cellH;
    if (side > 0 && top > bottom) {
      focal = Math.max(1, Math.min(focal, (W / 2 - padX) / side, (H - padTop - padBottom) / (top - bottom)));
      // Keep the opening shift where it already fits; otherwise move the picture just enough.
      const lo = padTop + top * focal - H / 2;
      const hi = H / 2 - padBottom + bottom * focal;
      shift = lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, shift));
    }
  }

  for (let j = 0; j < rows; j++) {
    const py = H / 2 - (j + 0.5) * cellH + shift;
    for (let i = 0; i < cols; i++) {
      const px = (i + 0.5) * cellW - W / 2;
      let dx = fx * focal + rx * px + ux * py;
      let dy = fy * focal + uy * py;
      let dz = fz * focal + rz * px + uz * py;
      const dl = Math.hypot(dx, dy, dz);
      dx /= dl;
      dy /= dl;
      dz /= dl;

      let best = Infinity;
      let kind = 0; // 1 land, 2 sea, 3 sea wall
      let hx = 0;
      let hy = 0;
      let hz = 0;

      if (dy < 0) {
        const tw = -C[1] / dy;
        const wx = C[0] + dx * tw;
        const wz = C[2] + dz * tw;
        if (wx * wx + wz * wz <= SEA_RADIUS * SEA_RADIUS) {
          best = tw;
          kind = 2;
          hx = wx;
          hz = wz;
        }
      }
      const a = dx * dx + dz * dz;
      const b = 2 * (C[0] * dx + C[2] * dz);
      const c = C[0] * C[0] + C[2] * C[2] - SEA_RADIUS * SEA_RADIUS;
      const disc = b * b - 4 * a * c;
      if (disc > 0) {
        const t1 = (-b - Math.sqrt(disc)) / (2 * a);
        const y = C[1] + dy * t1;
        if (t1 > 0 && t1 < best && y <= 0 && y >= -SEA_DEPTH) {
          best = t1;
          kind = 3;
          hy = y;
        }
      }

      // Terrain: march through the heightmap's box, no further than the sea.
      let t0 = 0;
      let t1 = best === Infinity ? DISTANCE * 3 : best;
      for (const [o, d, lo, hi] of [
        [C[0], dx, -EXTENT, EXTENT],
        [C[1], dy, -0.06, HMAX],
        [C[2], dz, -EXTENT, EXTENT],
      ]) {
        if (Math.abs(d) < 1e-9) {
          if (o < lo || o > hi) t0 = Infinity;
          continue;
        }
        let ta = (lo - o) / d;
        let tb = (hi - o) / d;
        if (ta > tb) [ta, tb] = [tb, ta];
        t0 = Math.max(t0, ta);
        t1 = Math.min(t1, tb);
      }
      if (t0 < t1) {
        let prev = t0;
        let tt = t0;
        while (tt < t1) {
          const x = C[0] + dx * tt;
          const y = C[1] + dy * tt;
          const z = C[2] + dz * tt;
          const d = y - heightAt(t, x, z);
          if (d < 0) {
            let lo = prev;
            let hi = tt;
            for (let k = 0; k < 6; k++) {
              const mid = (lo + hi) / 2;
              if (C[1] + dy * mid - heightAt(t, C[0] + dx * mid, C[2] + dz * mid) < 0) hi = mid;
              else lo = mid;
            }
            best = hi;
            kind = 1;
            hx = C[0] + dx * hi;
            hy = C[1] + dy * hi;
            hz = C[2] + dz * hi;
            break;
          }
          prev = tt;
          tt += Math.max(0.005, d * 0.45);
        }
      }

      const cell = j * cols + i;
      if (kind === 0) continue;
      depth[cell] = best;
      if (kind === 1) {
        land[cell] = best;
        const lit = sample(t.light, hx, hz, 0);
        const dark = 1 - lit;
        let ch = LAND_RAMP[Math.min(LAND_RAMP.length - 1, Math.floor(dark * LAND_RAMP.length))];
        if (hy < 0.012) ch = lit > 0.4 ? "." : ","; // wet sand at the waterline
        const shade = lit < SHADE_BELOW;
        const crater = Math.hypot(hx - CRATER[0], hz - CRATER[1]) < CRATER_RADIUS && hy > LAVA_LINE;
        if (crater) {
          // Lava: bubbles flicker while the island spins.
          ch = Math.sin(hx * 70 + hz * 50 + v.time * 6) > 0 ? "^" : "*";
          ink[cell] = INK.lava;
          tile[cell] = TILE.lava;
        } else if (hy < BEACH_TOP) {
          ink[cell] = INK.sand;
          tile[cell] = shade ? TILE.sandShade : TILE.sandLit;
        } else if (hy > ROCK_LINE) {
          ink[cell] = INK.rock;
          tile[cell] = shade ? TILE.rockShade : TILE.rockLit;
        } else {
          ink[cell] = INK.grass;
          tile[cell] = shade ? TILE.grassShade : TILE.grassLit;
        }
        chars[cell] = ch;
      } else if (kind === 2) {
        const shallow = heightAt(t, hx, hz) > -0.07;
        const s = Math.sin(hx * 13 + hz * 4 + v.time * 1.7) + Math.sin(hz * 12 - hx * 6 - v.time * 1.2);
        const rim = hx * hx + hz * hz > (SEA_RADIUS - 0.04) ** 2;
        chars[cell] = rim ? "~" : shallow ? (s > -0.4 ? "~" : " ") : s > 1.15 ? "~" : s > 0.55 ? "-" : " ";
        ink[cell] = shallow && !rim ? INK.shallow : INK.water;
      } else {
        chars[cell] = hy > -0.02 ? "=" : i % 2 ? "|" : " ";
        ink[cell] = INK.water;
      }
    }
  }

  // Palms: billboards planted on the terrain, hidden where a hill stands in front of them.
  for (const [x, y, z] of t.palms) {
    const qx = x - C[0];
    const qy = y - C[1];
    const qz = z - C[2];
    const zc = qx * fx + qy * fy + qz * fz;
    if (zc <= 0.1) continue;
    const sx = ((qx * rx + qz * rz) / zc) * focal + W / 2;
    const sy = H / 2 + shift - ((qx * ux + qy * uy + qz * uz) / zc) * focal;
    const baseCol = Math.floor(sx / cellW);
    const baseRow = Math.floor(sy / cellH);
    const dist = Math.hypot(qx, qy, qz);
    const baseCell = baseRow * cols + baseCol;
    if (baseRow < 0 || baseRow >= rows || baseCol < 0 || baseCol >= cols) continue;
    if (depth[baseCell] < dist - 0.08) continue;
    PALM.forEach((line, k) => {
      const row = baseRow - PALM.length + k;
      [...line].forEach((ch, m) => {
        const col = baseCol - 1 + m;
        if (ch === " " || row < 0 || col < 0 || col >= cols) return;
        const cell = row * cols + col;
        if (depth[cell] < dist - 0.08) return;
        chars[cell] = ch;
        ink[cell] = PALM_INK[k];
      });
    });
  }

  // Dolphins: billboards like the palms, hidden where the island stands in front of them. Bodies get
  // a solid tile so they read as shapes; the wake and splashes are ink only.
  const project = (x: number, y: number, z: number) => {
    const qx = x - C[0];
    const qy = y - C[1];
    const qz = z - C[2];
    const zc = qx * fx + qy * fy + qz * fz;
    if (zc <= 0.1) return null;
    return {
      col: (((qx * rx + qz * rz) / zc) * focal + W / 2) / cellW,
      row: (H / 2 + shift - ((qx * ux + qy * uy + qz * uz) / zc) * focal) / cellH,
      dist: Math.hypot(qx, qy, qz),
    };
  };
  const dolphins: Frame["dolphins"] = [];
  const order = DOLPHINS.map((_, i) => ({ i, p: dolphinAt(i, v.time, v.leaps[i] ?? -Infinity) }))
    .map((o) => ({ ...o, s: project(o.p.x, o.p.y, o.p.z) }))
    .sort((a, b) => (b.s?.dist ?? 0) - (a.s?.dist ?? 0)); // far ones first, so near ones overlap them
  for (const { i, p, s } of order) {
    if (!s) continue;
    const step = 0.04 * Math.sign(DOLPHINS[i].speed);
    const ahead = project(DOLPHINS[i].radius * Math.sin(p.angle + step), p.y, DOLPHINS[i].radius * Math.cos(p.angle + step));
    const set = DOLPHIN_ART[ahead && ahead.col < s.col ? "left" : "right"];
    const art = p.u < 0 ? set.swim : p.u < 0.36 ? set.rise : p.u > 0.64 ? set.dive : set.top;
    const width = Math.max(...art.map((r) => r.length));
    // A swimming fin sits on the surface; a leaping body is centred on its point in the air.
    const col0 = Math.round(s.col - width / 2);
    const row0 = Math.round(p.u < 0 ? s.row - art.length : s.row - art.length / 2);
    let drawn = false;
    art.forEach((line, k) => {
      const row = row0 + k;
      if (row < 0 || row >= rows) return;
      // In the air, the gaps inside each row and one cell either side are cleared to the page colour,
      // so a dolphin crossing the island reads as a cut-out rather than mixing with the land's characters.
      const first = line.search(/\S/) - 1;
      const last = line.trimEnd().length;
      [...line.padEnd(last + 1)].forEach((ch, m) => {
        const col = col0 + m;
        if (col < 0 || col >= cols) return;
        const cell = row * cols + col;
        if (depth[cell] < s.dist - 0.1) return;
        if (ch === " ") {
          if (p.u < 0 || m < first || m > last) return;
          chars[cell] = " ";
          ink[cell] = INK.none;
          tile[cell] = TILE.none;
          depth[cell] = s.dist;
          return;
        }
        const body = ch !== "~";
        chars[cell] = ch;
        ink[cell] = ch === "~" ? INK.splash : INK.dolphin;
        tile[cell] = body ? TILE.dolphin : TILE.none;
        depth[cell] = s.dist;
        drawn = true;
      });
    });
    if (drawn) dolphins.push({ index: i, col: col0, row: row0, width, height: art.length, leaping: p.u >= 0 });
    // Splash where it leaves the water and where it dives back in.
    if (p.u >= 0 && (p.u < SPLASH_PART || p.u > 1 - SPLASH_PART)) {
      const w = project(p.x, 0, p.z);
      if (w) {
        const sc = Math.round(w.col - SPLASH[0].length / 2);
        const sr = Math.round(w.row - SPLASH.length);
        SPLASH.forEach((line, k) =>
          [...line].forEach((ch, m) => {
            const row = sr + k;
            const col = sc + m;
            if (ch === " " || row < 0 || row >= rows || col < 0 || col >= cols) return;
            const cell = row * cols + col;
            if (depth[cell] < w.dist - 0.1 || tile[cell] === TILE.dolphin) return;
            chars[cell] = ch;
            ink[cell] = INK.splash;
            depth[cell] = w.dist;
          }),
        );
      }
    }
  }

  // Figures: the islanders. Each is a solid block of its own colour with black glyphs, like a sticker,
  // so it reads at the smallest type; hidden where the island stands in front of it.
  const figures: Frame["figures"] = [];
  const put = (row: number, col: number, ch: string, inkOf: number, tileOf: number, dist: number) => {
    if (row < 0 || row >= rows || col < 0 || col >= cols) return;
    const cell = row * cols + col;
    if (dist >= 0 && land[cell] < dist - 0.08) return;
    chars[cell] = ch;
    ink[cell] = inkOf;
    tile[cell] = tileOf;
    depth[cell] = dist >= 0 ? Math.min(depth[cell], dist) : 0; // a tag (dist -1) also keeps the sky off it
  };
  const placed = (v.figures ?? [])
    .map((f, index) => ({ f, index, s: project(f.x, f.y, f.z) }))
    .sort((a, b) => (b.s?.dist ?? 0) - (a.s?.dist ?? 0));
  const tags: { index: number; text: string; point: boolean; col: number; row: number }[] = [];
  for (const { f, index, s } of placed) {
    if (f.splash) {
      const w = project(f.splash[0], 0, f.splash[1]);
      if (w) {
        const sc = Math.round(w.col - SPLASH[0].length / 2);
        const sr = Math.round(w.row - SPLASH.length);
        SPLASH.forEach((line, k) => [...line].forEach((ch, m) => ch !== " " && put(sr + k, sc + m, ch, INK.splash, TILE.none, w.dist)));
      }
    }
    if (!s) continue;
    const width = Math.max(...f.art.map((r) => r.length));
    const col0 = Math.round(s.col - width / 2);
    // Feet stand on the row of their point; a swimmer's one row sits on the surface.
    const row0 = Math.floor(s.row) - f.art.length + (f.swimming ? 1 : 0);
    let drawn = false;
    f.art.forEach((line, k) =>
      [...line.padEnd(width)].forEach((ch, m) => {
        const row = row0 + k;
        const col = col0 + m;
        if (row < 0 || row >= rows || col < 0 || col >= cols) return;
        if (land[row * cols + col] < s.dist - 0.08) return;
        put(row, col, ch, INK.figure, f.tile, s.dist);
        drawn = true;
      }),
    );
    if (f.swimming && drawn) {
      put(row0, col0 - 1, "~", INK.splash, TILE.none, s.dist);
      put(row0, col0 + width, "~", INK.splash, TILE.none, s.dist);
    }
    if (drawn) {
      figures.push({ index, col: col0, row: row0, width, height: f.art.length });
      if (f.tag) tags.push({ index, text: f.tag, point: f.point, col: Math.round(s.col), row: row0 });
    }
  }
  // Tags go on top of everything, so a name or a hint is never hidden by the island.
  const tagBoxes: Frame["tags"] = [];
  for (const t of tags) {
    const text = ` ${t.text} `;
    const c0 = Math.max(0, Math.min(cols - text.length, t.col - Math.floor(text.length / 2)));
    const r0 = t.row - (t.point ? 2 : 1);
    [...text].forEach((ch, m) => put(r0, c0 + m, ch, INK.figure, TILE.tag, -1));
    if (t.point) put(r0 + 1, t.col, "v", INK.figure, TILE.none, -1);
    tagBoxes.push({ index: t.index, col: c0, row: r0, width: text.length, height: 1, point: t.point ? { col: t.col, row: r0 + 1 } : null });
  }

  // Sky: drawn only into empty cells, so the island always stands in front of the sun and clouds.
  const stamp = (art: string[], col0: number, row0: number, color: number) => {
    art.forEach((line, k) => {
      const row = row0 + k;
      if (row < 0 || row >= rows) return;
      [...line].forEach((ch, m) => {
        const col = col0 + m;
        if (ch === " " || col < 0 || col >= cols) return;
        const cell = row * cols + col;
        if (depth[cell] !== Infinity || ink[cell] === INK.cloud) return;
        chars[cell] = ch;
        ink[cell] = color;
      });
    });
  };
  // Smoke: puffs rising from the crater into empty sky, drifting as the island spins.
  {
    const peak = heightAt(t, CRATER[0], CRATER[1]) + 0.05;
    const qx = CRATER[0] - C[0];
    const qy = peak - C[1];
    const qz = CRATER[1] - C[2];
    const zc = qx * fx + qy * fy + qz * fz;
    if (zc > 0.1) {
      const sx = ((qx * rx + qz * rz) / zc) * focal + W / 2;
      const sy = H / 2 + shift - ((qx * ux + qy * uy + qz * uz) / zc) * focal;
      const phase = (v.time * 0.8) % 1;
      SMOKE.forEach((puff, k) => {
        const rise = (k + phase) * 1.6;
        const col = Math.round(sx / cellW + Math.sin(v.time * 0.9 + k) * 1.2 + k * 0.6 - puff.length / 2);
        stamp([puff], col, Math.round(sy / cellH - rise), INK.smoke);
      });
    }
  }

  const lift = (v.pitch - START.pitch) * H * 0.6; // looking down pushes the sky up and out of view

  let sun: Frame["sun"] = null;
  const sunX = skyX(SUN_AZIMUTH, v.yaw);
  const art = sunArt(v.wink, Math.floor(v.time * 1.5) % 2 === 0);
  // How far the sky spreads across the screen. On narrow screens it tightens so the whole sun, rays
  // included, fits in the opening view (the sun sits about 0.35 of the way out there).
  const spread = Math.min(W * 0.62, (W / 2 - (art[0].length * cellW) / 2 - cellW) / 0.4);
  const sunCol = Math.round((W / 2 + sunX * spread) / cellW - art[0].length / 2);
  const sunRow = Math.round((H * 0.035 - lift) / cellH);
  if (Math.abs(sunX) < 1.6) {
    stamp(art, sunCol, sunRow, INK.sun);
    const face = { col: sunCol + SUN_FACE_OFFSET.col, row: sunRow + SUN_FACE_OFFSET.row, ...SUN_FACE_SIZE };
    if (face.col + face.width > 0 && face.col < cols && face.row + face.height > 0 && face.row < rows) sun = face;
  }
  for (const cloud of CLOUDS) {
    const x = skyX(cloud.azimuth + v.time * 0.03, v.yaw);
    if (Math.abs(x) > 1.6) continue;
    const col = Math.round((W / 2 + x * spread) / cellW - CLOUD[0].length / 2);
    stamp(CLOUD, col, Math.round((H * cloud.top - lift) / cellH), INK.cloud);
  }

  return { cols, rows, chars, ink, tile, sun, dolphins, figures, tags: tagBoxes };
}

/** Compass words for the way the camera faces; north is -z, east is +x. */
const COMPASS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
export function facing(yaw: number): string {
  const bearing = ((-yaw % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return COMPASS[Math.round(bearing / (Math.PI / 4)) % 8];
}

/** Where the sun is relative to the viewer, for the scene's text alternative. */
export function sunPlace(yaw: number): string {
  const d = Math.atan2(Math.sin(SUN_AZIMUTH - yaw), -Math.cos(SUN_AZIMUTH - yaw));
  const a = Math.abs(d);
  if (a < 0.6) return "the smiley sun is ahead";
  if (a > 2.4) return "the smiley sun is behind you";
  return d > 0 ? "the smiley sun is to your right" : "the smiley sun is to your left";
}

export const clampPitch = (p: number) => Math.min(PITCH_MAX, Math.max(PITCH_MIN, p));
