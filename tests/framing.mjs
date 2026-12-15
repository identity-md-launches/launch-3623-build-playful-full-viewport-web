// Framing and hit-test checks for the renderer (src/island.ts), run headless in Node with no browser.
// While an islander is held the camera fits the whole sea, so a steered swimmer (and its name tag) stays
// on the canvas at phone and desktop sizes; a tag and its pointer pick the islander they label.
//   node tests/framing.mjs
import { build } from "esbuild";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const dir = await mkdtemp(join(tmpdir(), "framing-"));
const out = join(dir, "framing.mjs");
await build({ stdin: { contents: 'export * from "./src/critters"; export * from "./src/island";', resolveDir: process.cwd(), loader: "ts" }, bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "error" });
const NEW = await import(pathToFileURL(out).href);
await rm(dir, { recursive: true, force: true });
const results = []; const check = (n, ok, d = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? `: ${d}` : ""}`); };
// The hit test mirrors hitAt in src/Scene.tsx. Grid as Scene.tsx measures it (monospace advance about 0.6 of the size).
const gridFor = (w, h) => { const size = Math.round(Math.min(17, Math.max(10, Math.min(w / 36, h / 30)))); const cellW = size * 0.6, cellH = Math.round(size * 1.18); return { cols: Math.floor(w / cellW), rows: Math.floor(h / cellH), cellW, cellH }; };
const fig = (P, c, i, tag) => ({ x: c.x, y: c.y, z: c.z, art: P.poseOf(c), tile: 10 + i, swimming: c.mode === "swim", splash: null, tag, point: true });

// Steer Pip into the east/south water and see whether it is still drawn.
const steer = (P, right, fwd, secs, fit, w, h) => {
  const t = P.buildTerrain(); const wd = P.createWorld(t, P.START.yaw); const g = gridFor(w, h);
  const inp = { selected: 0, move: P.screenToGround(P.START.yaw, right, fwd), jump: false, wander: false };
  for (let k = 0; k < secs * 60; k++) P.stepWorld(wd, 1 / 60, inp, false);
  const v = { yaw: P.START.yaw, pitch: P.START.pitch, time: 0, wink: false, leaps: P.DOLPHINS.map(() => -Infinity), fit, figures: wd.critters.map((c, i) => fig(P, c, i, i === 0 ? "Pip" : null)) };
  const f = P.renderFrame(t, v, g.cols, g.rows, g.cellW, g.cellH);
  const b = f.figures.find((d) => d.index === 0);
  const c0 = wd.critters[0];
  return { b, g, mode: `${c0.mode} r=${Math.hypot(c0.x, c0.z).toFixed(2)}`, inside: !!b && b.col >= 0 && b.col + b.width <= g.cols && b.row - 2 >= 0 && b.row + b.height <= g.rows };
};
for (const [w, h] of [[390, 844 - 132], [390, 400 - 132], [390, 500 - 132], [320, 568 - 140], [390, 700 - 132], [1440, 900 - 132], [768, 1024 - 132]])
  for (const [r, f, name] of [[1, 0, "right"], [-1, 0, "left"], [0, -1, "down"], [0, 1, "up"]]) {
    const n = steer(NEW, r, f, 12, true, w, h);
    check(`${w}x${h} held, Arrow${name} 12 s: Pip and its tag stay inside`, n.inside, `${n.mode} ${n.b ? `col ${n.b.col}+${n.b.width}/${n.g.cols} row ${n.b.row}+${n.b.height}/${n.g.rows}` : "not drawn"}`);
  }
// Every point of the rim, at every pitch, with a swimmer on it: drawn and inside when held.
{
  const P = NEW; const real = P.buildTerrain(); const t = { ...real, height: new Float32Array(real.height.length).fill(-0.3), palms: [] }; let worst = "";
  let ok = true;
  for (const [w, h] of [[390, 712], [390, 268], [320, 428], [1440, 768]]) {
    const g = gridFor(w, h);
    for (let p = P.PITCH_MIN; p <= P.PITCH_MAX + 1e-9; p += 0.0215) for (let a = 0; a < 64; a++) {
      const ang = (a / 64) * Math.PI * 2, R = P.SEA_RADIUS - 0.06;
      const c = { x: R * Math.sin(ang), y: P.SURFACE, z: R * Math.cos(ang), mode: "swim", stride: 0, hot: 0, vx: 0, vz: 0 };
      const f = P.renderFrame(t, { yaw: ang * 3, pitch: p, time: 0, wink: false, leaps: P.DOLPHINS.map(() => -Infinity), fit: true, figures: [fig(P, c, 0, "Pip")] }, g.cols, g.rows, g.cellW, g.cellH);
      const b = f.figures[0];
      const tag = f.tags[0];
      const inside = b && b.col - 1 >= 0 && b.col + b.width + 1 <= g.cols && b.row + b.height <= g.rows && tag && tag.row >= 0;
      if (!inside) { ok = false; worst = `${w}x${h} pitch ${p.toFixed(2)} angle ${a}: ${JSON.stringify(b)}`; }
    }
  }
  // The summit: a walker on the volcano top keeps its tag on screen.
  for (const [w, h] of [[390, 712], [390, 268], [320, 428], [1440, 768]]) {
    const g = gridFor(w, h);
    for (let p = P.PITCH_MIN; p <= P.PITCH_MAX + 1e-9; p += 0.0215) {
      const x = P.CRATER[0] + 0.21, z = P.CRATER[1];
      const c = { x, y: P.heightAt(real, x, z), z, mode: "walk", stride: 0, hot: 0, vx: 0, vz: 0 };
      const f = P.renderFrame(real, { yaw: 0.3, pitch: p, time: 0, wink: false, leaps: P.DOLPHINS.map(() => -Infinity), fit: true, figures: [fig(P, c, 0, "Pip")] }, g.cols, g.rows, g.cellW, g.cellH);
      if (f.tags[0] && f.tags[0].row < 0) { ok = false; worst = `summit ${w}x${h} pitch ${p}`; }
    }
  }
  check("held: a swimmer anywhere on the rim, at any pitch, is drawn with its wake and tag inside the canvas", ok, worst);
}
// Which islander does each cell of the "tap me" tag pick?
const hitOld = (f, g, col, row) => { const sx = Math.max(1, (44 / g.cellW - 3) / 2), sy = Math.max(1, (44 / g.cellH - 3) / 2); for (const d of [...f.figures].reverse()) if (col >= d.col - sx && col < d.col + d.width + sx && row >= d.row - sy - 1 && row < d.row + d.height + sy) return d.index; return null; };
const hitNew = (f, g, col, row) => { for (const t of [...f.tags].reverse()) { if (col >= t.col && col < t.col + t.width && row >= t.row && row < t.row + t.height) return t.index; const p = t.point; if (p && col >= p.col && col < p.col + 1 && row >= p.row && row < p.row + 1) return t.index; } return hitOld(f, g, col, row); };
for (const [w, h, hint] of [[390, 844, "tap me"], [1440, 900, "click me"], [390, 400, "tap me"], [390, 844, "Press C to play"], [1440, 900, "Press C to play"]]) {
  const t = NEW.buildTerrain(); const wd = NEW.createWorld(t, NEW.START.yaw); const g = gridFor(w, h);
  const v = { yaw: NEW.START.yaw, pitch: NEW.START.pitch, time: 0, wink: false, leaps: NEW.DOLPHINS.map(() => -Infinity), figures: wd.critters.map((c, i) => fig(NEW, c, i, i === 0 ? hint : null)) };
  const f = NEW.renderFrame(t, v, g.cols, g.rows, g.cellW, g.cellH);
  const tg = f.tags[0]; const newPicks = new Set();
  const cells = []; for (let c = tg.col; c < tg.col + tg.width; c++) cells.push([c + 0.5, tg.row + 0.5]); cells.push([tg.point.col + 0.5, tg.point.row + 0.5]);
  for (const [c, r] of cells) { newPicks.add(hitNew(f, g, c, r)); }
  check(`${w}x${h} "${hint}" tag (cols ${tg.col}-${tg.col + tg.width - 1}, row ${tg.row}) and pointer all pick Pip`, newPicks.size === 1 && newPicks.has(0));
}
const failed = results.filter((x) => !x).length; console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
