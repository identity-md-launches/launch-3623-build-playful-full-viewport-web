// Physics checks for the islanders (src/critters.ts), run headless in Node with no browser.
// Bundles the TypeScript with esbuild (installed with Vite) into a temporary file, then runs it.
//   node tests/physics.mjs
import { build } from "esbuild";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const dir = await mkdtemp(join(tmpdir(), "islanders-"));
const out = join(dir, "physics.mjs");
await build({
  stdin: { contents: 'export * from "./src/critters"; export { buildTerrain, heightAt, START, CRATER } from "./src/island";', resolveDir: process.cwd(), loader: "ts" },
  bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "error",
});
const P = await import(pathToFileURL(out).href);
await rm(dir, { recursive: true, force: true });

const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? `: ${detail}` : ""}`); };
const t = P.buildTerrain();
const fresh = () => P.createWorld(t, P.START.yaw);
const still = (sel = null) => ({ selected: sel, move: [0, 0], jump: false, wander: false });
const run = (w, inp, s, live = true) => { const ev = []; for (let k = 0; k < Math.round(s * 60); k++) ev.push(...P.stepWorld(w, 1 / 60, inp, live)); return ev; };

let w = fresh();
check("start: a walker on land, a swimmer at the surface, all at rest", w.critters.some((c) => c.mode === "walk") && w.critters.some((c) => c.mode === "swim" && c.y === P.SURFACE) && P.settled(w));
const where = () => JSON.stringify(w.critters.map((c) => [c.x, c.y, c.z]));
const before = where();
run(w, still(), 3, false);
check("left alone with no wandering, nobody moves", P.settled(w) && where() === before);

w = fresh();
const y0 = w.critters[0].y;
let top = y0;
for (let k = 0; k < 120; k++) { P.stepWorld(w, 1 / 60, k === 0 ? { ...still(0), jump: true } : still(0), true); top = Math.max(top, w.critters[0].y); }
const expect = P.JUMP_SPEED ** 2 / (2 * P.G);
check("a jump follows a ballistic arc: rise is v^2 / 2g", Math.abs(top - y0 - expect) < 0.01, `${(top - y0).toFixed(3)} vs ${expect.toFixed(3)}`);
check("and lands back on the ground", w.critters[0].mode === "walk" && Math.abs(w.critters[0].y - P.heightAt(t, w.critters[0].x, w.critters[0].z)) < 1e-6);

w = fresh();
const out1 = { ...still(0), move: P.screenToGround(P.START.yaw, 0, -1) };
let swam = false;
for (let k = 0; k < 600 && !swam; k++) { P.stepWorld(w, 1 / 60, out1, true); swam = w.critters[0].mode === "swim"; }
check("walking out to sea turns into swimming", swam);
run(w, still(0), 2);
check("buoyancy floats a swimmer at the surface", Math.abs(w.critters[0].y - P.SURFACE) < 0.01, String(w.critters[0].y));
const p = w.critters[0];
let landed = false;
for (let k = 0; k < 900 && !landed; k++) { const l = Math.hypot(p.x, p.z); P.stepWorld(w, 1 / 60, { ...still(0), move: [-p.x / l, -p.z / l] }, true); landed = p.mode === "walk" && p.y > 0.03; }
check("swimming back to shore climbs out onto land", landed);

w = fresh();
const c2 = w.critters[2];
c2.x = P.CRATER[0]; c2.z = P.CRATER[1] + 0.05; c2.y = P.heightAt(t, c2.x, c2.z);
const lava = P.stepWorld(w, 1 / 60, still(), true);
check("touching the lava kicks the walker into the air", lava.some((e) => e.kind === "lava") && c2.mode === "air" && c2.vy > 1);
run(w, still(), 4);
check("and it comes down outside the crater", c2.mode === "walk" && Math.hypot(c2.x - P.CRATER[0], c2.z - P.CRATER[1]) > 0.2);

w = fresh();
const d = w.critters[1]; d.mode = "air"; d.y = 0.4; d.vy = 0;
check("a fall into deep water makes a splash", run(w, still(), 2).some((e) => e.kind === "splash") && d.mode === "swim");

w = fresh();
const r = w.critters[1]; r.mode = "swim"; r.x = 0; r.z = 1.6; r.vx = 0; r.vz = 1.5;
run(w, still(), 1);
check("the rim of the sea bounces a swimmer back", Math.hypot(r.x, r.z) <= 1.7 - 0.06 + 1e-9 && r.vz <= 0, JSON.stringify({ z: r.z, vz: r.vz }));

w = fresh();
const [a, b] = w.critters;
a.mode = b.mode = "walk"; a.x = 0.6; a.z = 0; b.x = 0.75; b.z = 0;
a.y = P.heightAt(t, a.x, a.z); b.y = P.heightAt(t, b.x, b.z); w.critters[2].x = -0.6; w.critters[2].z = 0;
a.vx = 0.4; b.vx = 0;
let minGap = 1;
for (let k = 0; k < 60; k++) { P.stepWorld(w, 1 / 60, still(), true); minGap = Math.min(minGap, Math.hypot(b.x - a.x, b.z - a.z)); }
check("islanders bump: they never overlap and the hit one is pushed", minGap > 0.09 && b.x > 0.76, JSON.stringify({ minGap, bx: b.x }));

w = fresh();
const climber = w.critters[2];
let maxH = 0;
for (let k = 0; k < 1500; k++) { const dx = P.CRATER[0] - climber.x, dz = P.CRATER[1] - climber.z, l = Math.hypot(dx, dz) || 1; P.stepWorld(w, 1 / 60, { ...still(2), move: [dx / l, dz / l] }, true); if (climber.mode === "walk") maxH = Math.max(maxH, climber.y); }
check("slopes slow a climber but the volcano can be walked up", maxH > 0.55, maxH.toFixed(3));

w = fresh();
const modes = new Set();
for (let k = 0; k < 3600; k++) { P.stepWorld(w, 1 / 60, { ...still(), wander: true }, true); w.critters.forEach((c) => modes.add(c.mode)); }
check("wandering on their own, they walk, jump and swim", modes.has("walk") && modes.has("swim") && modes.has("air"), [...modes].join(","));

const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
