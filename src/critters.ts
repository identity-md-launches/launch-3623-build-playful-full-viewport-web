// The islanders: three little characters who walk on the island and swim in the sea. Pure physics
// with no DOM, so it can be tested on its own: build a world once, then call stepWorld every frame.
//
// Physics, in world units (the sea is 3.4 across) and seconds:
// - gravity pulls everyone down; a jump is an upward kick, and the arc is a real ballistic one;
// - on land, feet follow the ground; slopes pull downhill, so steep hills are slow to climb and a
//   walker standing still on a steep slope slides down to flatter ground; friction brings them to rest;
// - in deep water they float: buoyancy springs them to the surface, the water drags at them, and
//   jumping in from a height makes a splash; swimming into the shallows puts their feet back on land;
// - the crater's lava bounces anyone who touches it high into the air;
// - the rim of the sea is a wall they bounce off, and islanders bump into one another.
import { CRATER, CRATER_RADIUS, LAVA_LINE, SEA_RADIUS, heightAt, type Terrain } from "./island";

export type Mode = "walk" | "air" | "swim";

export type Critter = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  mode: Mode;
  /** Walk cycle: advances with distance walked. */
  stride: number;
  /** Seconds left of the lava hop's "ouch" pose. */
  hot: number;
  /** Seconds left of a splash, and where it is. */
  splash: number;
  splashX: number;
  splashZ: number;
  /** Idle wandering: where it is heading, until when, and its own random stream. */
  goalX: number;
  goalZ: number;
  goalUntil: number;
  seed: number;
};

/** `spare`: time handed to stepWorld that has not yet made a whole fixed step; it carries to the next call. */
export type World = { critters: Critter[]; clock: number; spare: number; terrain: Terrain };

/** Who they are. Names and colours are visible; `angle` and `ground` place them at the start. */
export const ISLANDERS = [
  { name: "Pip", tile: "--color-critter-1", angle: 0.25, ground: "beach" },
  { name: "Bo", tile: "--color-critter-2", angle: -0.3, ground: "sea" },
  { name: "Tiko", tile: "--color-critter-3", angle: 0.75, ground: "hill" },
] as const;

export const G = 3.2; // gravity
const WALK_ACCEL = 1.25;
const WALK_DAMP = 3.4; // with a key held: top speed is WALK_ACCEL / WALK_DAMP, about 0.37 per second
const REST_DAMP = 8; // ground friction with no key held
const SLOPE_PULL = 0.4 * G; // how hard a slope pulls downhill
const STICK_SLOPE = 0.6; // gentler than this, a slow walker with no key held stays put
const AIR_STEER = 0.5;
export const JUMP_SPEED = 1.0; // a jump on flat ground rises JUMP_SPEED² / 2G, about 0.16
const SWIM_JUMP = 0.8;
const SWIM_ACCEL = 0.9;
const WATER_DRAG = 3.2;
const BUOYANCY = 38; // spring towards the surface
const BUOY_DAMP = 7;
export const SURFACE = -0.012; // where a swimmer's head floats
export const WADE = -0.035; // ground above this is shallow enough to stand in
const LAVA_KICK = 1.35;
const RIM = SEA_RADIUS - 0.06;
const BODY = 0.05; // radius of an islander for bumping
const SPLASH_SECONDS = 0.6;
const HOT_SECONDS = 1.2;
const STEP = 1 / 120;

const groundAt = (w: World, x: number, z: number) => heightAt(w.terrain, x, z);
const inLava = (x: number, z: number, h: number) => Math.hypot(x - CRATER[0], z - CRATER[1]) < CRATER_RADIUS && h > LAVA_LINE;

/** Slope of the ground: how much it rises per unit along x and z. */
function slope(w: World, x: number, z: number): [number, number] {
  const e = 0.015;
  return [(groundAt(w, x + e, z) - groundAt(w, x - e, z)) / (2 * e), (groundAt(w, x, z + e) - groundAt(w, x, z - e)) / (2 * e)];
}

/** A small seeded random stream, so every visit starts the same and the tests are repeatable. */
function rand(c: Critter): number {
  c.seed = (c.seed + 0x6d2b79f5) | 0;
  let t = c.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Walks out from the centre along an angle until the ground matches the kind asked for. */
function placeOn(terrain: Terrain, angle: number, ground: string): [number, number] {
  const ok = (h: number) => (ground === "beach" ? h > 0.01 && h < 0.05 : ground === "sea" ? h < -0.12 : h > 0.12 && h < 0.3);
  const dir = ground === "hill" ? -1 : 1; // hills are found walking inwards, the rest outwards
  for (let k = 0; k <= 160; k++) {
    const r = dir > 0 ? 0.3 + k * 0.008 : 1.3 - k * 0.008;
    const x = r * Math.sin(angle);
    const z = r * Math.cos(angle);
    if (ok(heightAt(terrain, x, z))) return [x, z];
  }
  return [0.9 * Math.sin(angle), 0.9 * Math.cos(angle)];
}

/** Everyone at their start, facing the camera's opening view (yaw), at rest. */
export function createWorld(terrain: Terrain, yaw: number): World {
  const w: World = { critters: [], clock: 0, spare: 0, terrain };
  ISLANDERS.forEach((who, i) => {
    const [x, z] = placeOn(terrain, yaw + who.angle, who.ground);
    const h = heightAt(terrain, x, z);
    const swim = h < WADE;
    w.critters.push({
      x,
      y: swim ? SURFACE : h,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      mode: swim ? "swim" : "walk",
      stride: i,
      hot: 0,
      splash: 0,
      splashX: x,
      splashZ: z,
      goalX: x,
      goalZ: z,
      goalUntil: 1.5 + i * 1.3,
      seed: 7919 * (i + 1),
    });
  });
  return w;
}

export type Input = {
  /** Which islander the visitor holds, or null. */
  selected: number | null;
  /** Wanted direction on the ground in world units (length 0 to 1), for the held one. */
  move: [number, number];
  /** A jump asked for since the last step. Cleared by stepWorld once used. */
  jump: boolean;
  /** Whether the others wander on their own (off with reduced motion or pause). */
  wander: boolean;
};

/** Turns arrow keys into a direction on the ground: up is away from the camera, right is screen right. */
export function screenToGround(yaw: number, right: number, forward: number): [number, number] {
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  let x = rx * right + fx * forward;
  let z = rz * right + fz * forward;
  const l = Math.hypot(x, z);
  if (l > 1) {
    x /= l;
    z /= l;
  }
  return [x, z];
}

/** What the wanderers want: a new spot every few seconds, sometimes in the sea, sometimes a hop. */
function wanderInput(w: World, c: Critter): { move: [number, number]; jump: boolean } {
  if (w.clock >= c.goalUntil || Math.hypot(c.goalX - c.x, c.goalZ - c.z) < 0.05) {
    const a = rand(c) * Math.PI * 2;
    const r = 0.35 + rand(c) * 1.1;
    const resting = rand(c) < 0.3;
    c.goalX = resting ? c.x : r * Math.sin(a);
    c.goalZ = resting ? c.z : r * Math.cos(a);
    c.goalUntil = w.clock + 2.5 + rand(c) * 4;
  }
  const dx = c.goalX - c.x;
  const dz = c.goalZ - c.z;
  const d = Math.hypot(dx, dz);
  const pace = 0.55;
  const move: [number, number] = d < 0.05 ? [0, 0] : [(dx / d) * pace, (dz / d) * pace];
  const jump = c.mode !== "air" && rand(c) < 0.0015;
  return { move, jump };
}

export type Event = { critter: number; kind: "lava" | "splash" | "land" | "swim" };

/** One fixed step of physics for everyone. Returns what happened, for announcements. */
function stepOnce(w: World, input: Input, live: boolean, events: Event[]) {
  const dt = STEP;
  w.clock += dt;
  w.critters.forEach((c, i) => {
    const held = input.selected === i;
    let move: [number, number] = [0, 0];
    let jump = false;
    if (held) {
      move = input.move;
      jump = input.jump;
    } else if (input.wander) {
      const want = wanderInput(w, c);
      move = want.move;
      jump = want.jump;
    }
    const pushing = move[0] !== 0 || move[1] !== 0;
    c.hot = Math.max(0, c.hot - dt);
    c.splash = Math.max(0, c.splash - dt);
    const before = c.mode;

    if (c.mode === "walk") {
      const [gx, gz] = slope(w, c.x, c.z);
      const steep = Math.hypot(gx, gz);
      const pull = SLOPE_PULL / Math.sqrt(1 + steep * steep);
      let ax = move[0] * WALK_ACCEL - gx * pull;
      let az = move[1] * WALK_ACCEL - gz * pull;
      if (!pushing && steep < STICK_SLOPE) {
        // Static friction: on gentle ground the slope cannot start a slide.
        ax = 0;
        az = 0;
      }
      c.vx += ax * dt;
      c.vz += az * dt;
      const damp = Math.exp(-(pushing ? WALK_DAMP : REST_DAMP) * dt);
      c.vx *= damp;
      c.vz *= damp;
      if (!pushing && steep < STICK_SLOPE && Math.hypot(c.vx, c.vz) < 0.01) {
        c.vx = 0;
        c.vz = 0;
      }
      c.x += c.vx * dt;
      c.z += c.vz * dt;
      c.stride += Math.hypot(c.vx, c.vz) * dt * 28;
      const h = groundAt(w, c.x, c.z);
      if (h < WADE) {
        c.mode = "swim";
        c.y = Math.min(c.y, SURFACE);
        c.vy = 0;
      } else {
        // Feet follow the ground; walking fast off a crest carries them into the air.
        const drop = c.y - h;
        c.vy = (h - c.y) / dt;
        c.y = h;
        if (drop > 0.02) {
          c.mode = "air";
          c.y = h + drop;
          c.vy = 0;
        }
      }
      if (c.mode === "walk" && inLava(c.x, c.z, c.y)) {
        const away = Math.atan2(c.x - CRATER[0], c.z - CRATER[1]);
        c.mode = "air";
        c.vy = LAVA_KICK;
        c.vx = Math.sin(away) * 0.55;
        c.vz = Math.cos(away) * 0.55;
        c.hot = HOT_SECONDS;
        events.push({ critter: i, kind: "lava" });
      } else if (c.mode === "walk") {
        c.vy = 0;
        if (jump) {
          c.mode = "air";
          c.vy = JUMP_SPEED;
          c.y += 0.002;
        }
      }
    } else if (c.mode === "air") {
      c.vy -= G * dt;
      c.vx += move[0] * AIR_STEER * dt;
      c.vz += move[1] * AIR_STEER * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.z += c.vz * dt;
      const h = groundAt(w, c.x, c.z);
      if (h >= WADE && c.y <= h) {
        c.y = h;
        c.vy = 0;
        c.mode = "walk";
        // Landing soaks up a little of the run.
        c.vx *= 0.6;
        c.vz *= 0.6;
        if (inLava(c.x, c.z, h)) {
          c.mode = "air";
          c.vy = LAVA_KICK;
          c.hot = HOT_SECONDS;
          events.push({ critter: i, kind: "lava" });
        } else events.push({ critter: i, kind: "land" });
      } else if (h < WADE && c.y <= SURFACE) {
        if (c.vy < -0.4) {
          c.splash = SPLASH_SECONDS;
          c.splashX = c.x;
          c.splashZ = c.z;
          events.push({ critter: i, kind: "splash" });
        }
        c.mode = "swim";
        c.vy *= 0.35; // the water takes most of the fall
      }
    } else {
      // Swimming: buoyancy holds the head at the surface, bobbing while the sea is live.
      const bob = live ? 0.006 * Math.sin(w.clock * 4 + i * 2) : 0;
      c.vy += (BUOYANCY * (SURFACE + bob - c.y) - BUOY_DAMP * c.vy) * dt;
      c.vx += move[0] * SWIM_ACCEL * dt;
      c.vz += move[1] * SWIM_ACCEL * dt;
      const drag = Math.exp(-WATER_DRAG * dt);
      c.vx *= drag;
      c.vz *= drag;
      if (Math.hypot(c.vx, c.vz) < 0.004 && !pushing) {
        c.vx = 0;
        c.vz = 0;
      }
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.z += c.vz * dt;
      c.stride += (Math.hypot(c.vx, c.vz) * 18 + (live ? 0.6 : 0)) * dt;
      const h = groundAt(w, c.x, c.z);
      if (h >= WADE) {
        c.mode = "walk"; // the sea floor rose to meet their feet
        c.y = Math.max(h, c.y);
        c.vy = 0;
      } else if (jump && c.y > SURFACE - 0.02) {
        c.mode = "air";
        c.vy = SWIM_JUMP;
        c.splash = SPLASH_SECONDS;
        c.splashX = c.x;
        c.splashZ = c.z;
      }
    }
    if (c.mode === "swim" && before !== "swim" && before !== "air") events.push({ critter: i, kind: "swim" });
    if (held) input.jump = false;

    // The rim of the sea: a wall that bounces them back with half their speed.
    const r = Math.hypot(c.x, c.z);
    if (r > RIM) {
      const nx = c.x / r;
      const nz = c.z / r;
      c.x = nx * RIM;
      c.z = nz * RIM;
      const out = c.vx * nx + c.vz * nz;
      if (out > 0) {
        c.vx -= 1.5 * out * nx;
        c.vz -= 1.5 * out * nz;
      }
    }
  });

  // Bumping: equal masses, a slightly bouncy push along the line between them.
  const cs = w.critters;
  for (let a = 0; a < cs.length; a++)
    for (let b = a + 1; b < cs.length; b++) {
      const p = cs[a];
      const q = cs[b];
      if (Math.abs(p.y - q.y) > 0.09) continue;
      const dx = q.x - p.x;
      const dz = q.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d >= 2 * BODY || d === 0) continue;
      const nx = dx / d;
      const nz = dz / d;
      const push = (2 * BODY - d) / 2;
      p.x -= nx * push;
      p.z -= nz * push;
      q.x += nx * push;
      q.z += nz * push;
      const closing = (p.vx - q.vx) * nx + (p.vz - q.vz) * nz;
      if (closing > 0) {
        const j = (closing * (1 + 0.6)) / 2;
        p.vx -= j * nx;
        p.vz -= j * nz;
        q.vx += j * nx;
        q.vz += j * nz;
      }
    }
}

const MAX_STEPS = 24; // catch-up cap: after a long stall, run at most this many steps (0.2s) and drop the rest

/** Advances the world by dt seconds in whole fixed steps. Whatever is left over (less than one step) is kept
 *  in the world and added to the next call, so the same elapsed time makes the same number of steps at any
 *  frame rate. `live` lets swimmers bob. */
export function stepWorld(w: World, dt: number, input: Input, live: boolean): Event[] {
  const events: Event[] = [];
  w.spare += Math.max(0, dt);
  // The small epsilon keeps 1/60 + 1/60 from landing a hair under two steps in floating point.
  let n = Math.floor(w.spare / STEP + 1e-6);
  if (n > MAX_STEPS) {
    n = MAX_STEPS;
    w.spare = 0;
  } else w.spare = Math.max(0, w.spare - n * STEP);
  for (let k = 0; k < n; k++) stepOnce(w, input, live, events);
  return events;
}

/** Whether anything is still moving, so the animation loop knows when it may stop. */
export function settled(w: World): boolean {
  return w.critters.every(
    (c) =>
      c.mode !== "air" &&
      c.hot === 0 &&
      c.splash === 0 &&
      Math.hypot(c.vx, c.vz) < 0.004 &&
      (c.mode !== "swim" || (Math.abs(c.vy) < 0.003 && Math.abs(c.y - SURFACE) < 0.002)),
  );
}

// Poses, three characters wide. Every pose faces the viewer, so no mirroring is needed.
const POSE = {
  stand: [" o ", "/|\\", "/ \\"],
  walkA: [" o ", "/|\\", "/ |"],
  walkB: [" o ", "/|\\", "| \\"],
  jump: ["\\o/", " | ", "/ \\"],
  ouch: ["\\o/", " ! ", "/ \\"],
  swimA: ["\\o_"],
  swimB: ["_o/"],
};

/** The pose an islander is drawn in right now. */
export function poseOf(c: Critter): string[] {
  if (c.hot > 0) return POSE.ouch;
  if (c.mode === "air") return POSE.jump;
  if (c.mode === "swim") return Math.floor(c.stride) % 2 ? POSE.swimA : POSE.swimB;
  if (Math.hypot(c.vx, c.vz) < 0.03) return POSE.stand;
  return Math.floor(c.stride) % 2 ? POSE.walkA : POSE.walkB;
}

/** Plain words for the mode, for the status line and the screen-reader text. */
export const modeWords = (c: Critter) => (c.hot > 0 ? "bouncing off the lava" : c.mode === "air" ? "in the air" : c.mode === "swim" ? "swimming" : "walking");
