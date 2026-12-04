// Interaction checks for the built export in dist/. Serves dist/ from a local in-process server,
// drives it with Playwright (Chromium), and prints one line per check. Exit code 1 on any failure.
//   node tests/interactions.mjs [--shots dir]
// Playwright is not a project dependency: point IMD_PLAYWRIGHT at its index.mjs, or have it importable.
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
const shots = args.includes("--shots") ? args[args.indexOf("--shots") + 1] : null;
const { chromium } = process.env.IMD_PLAYWRIGHT
  ? await import(pathToFileURL(process.env.IMD_PLAYWRIGHT).href)
  : await import("playwright");

const root = resolve("dist");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" };
// Served under a subpath, like an IPFS gateway, so absolute asset URLs would fail.
const server = createServer(async (req, res) => {
  const u = new URL(req.url, "http://x");
  const path = decodeURIComponent(u.pathname);
  // A parent page that embeds the export in a sandboxed iframe, as the changeme host does.
  if (path === "/frame") {
    const sandbox = (u.searchParams.get("sandbox") ?? "allow-scripts").replace(/[^a-z -]/g, "");
    res.writeHead(200, { "content-type": "text/html" }).end(`<!doctype html><body style="margin:0"><iframe sandbox="${sandbox}" src="/ipfs/site/index.html" style="width:390px;height:700px;border:0"></iframe>`);
    return;
  }
  if (!path.startsWith("/ipfs/site/")) { res.writeHead(404).end(); return; }
  let file = join(root, path.slice("/ipfs/site/".length) || "index.html");
  if (file.endsWith("/")) file = join(file, "index.html");
  try { res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream", "access-control-allow-origin": "*" }).end(await readFile(file)); }
  catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${server.address().port}/ipfs/site/`;

const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? `: ${detail}` : ""}`); };
if (shots) await mkdir(shots, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const yaw = (c) => c.evaluate((el) => Number(el.dataset.yaw));
const pitch = (c) => c.evaluate((el) => Number(el.dataset.pitch));
const spinning = (c) => c.evaluate((el) => el.dataset.spinning === "true");
// Counts painted pixels on the canvas, so a blank scene fails, and sorts them into the island's colours.
const inks = (c) => c.evaluate((el) => {
  const d = el.getContext("2d").getImageData(0, 0, el.width, el.height).data;
  const n = { painted: 0, green: 0, sand: 0, rock: 0, lava: 0 };
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 250) { if (d[i + 3] > 0) n.painted++; continue; }
    n.painted++;
    const [r, g, b] = [d[i], d[i + 1], d[i + 2]];
    if (g > r + 40 && g > b + 40) n.green++;
    else if (r > 230 && g > 180 && b < 190 && b > 80) n.sand++;
    else if (r > 200 && g > 140 && g < 180 && b > 100 && b < 140) n.rock++;
    else if (r > 230 && g < 110 && b < 80) n.lava++;
  }
  return n;
});
const sunCentre = async (c) => { const box = await c.boundingBox(); const s = (await c.getAttribute("data-sun")) || ""; if (!s) return null; const [x, y, w, h] = s.split(",").map(Number); return { x: box.x + x + w / 2, y: box.y + y + h / 2 }; };
// Text a sighted visitor can see: any text node with a box wider than the 1px screen-reader clip.
const visibleText = (page) => page.evaluate(() => {
  const out = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode;
    if (!n.textContent.trim() || n.parentElement.closest("noscript")) continue;
    // The text's own box can spill past a 1px clip, so measure the element that clips it.
    const r = n.parentElement.getBoundingClientRect();
    if (r.width > 1 && r.height > 1) out.push(n.textContent.trim());
  }
  return out;
});
const watch = (page, problems) => {
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("requestfailed", (r) => problems.push(`failed ${r.url()}`));
  page.on("response", (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
};

const browser = await chromium.launch();
try {
  // Reduced motion: the opening view holds still, and stays still after a drag.
  const still = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const sp = await still.newPage();
  await sp.goto(url);
  const sc = sp.locator("canvas");
  await sc.waitFor();
  await sp.waitForFunction(() => document.querySelector("canvas")?.dataset.yaw);
  const startYaw = await yaw(sc);
  const startPitch = await pitch(sc);
  check("reduced motion: spin starts off", !(await spinning(sc)));
  await wait(500);
  check("reduced motion: the island holds still", (await yaw(sc)) === startYaw);
  const sb = await sc.boundingBox();
  await sp.mouse.move(sb.x + 700, sb.y + 700);
  await sp.mouse.down();
  await sp.mouse.move(sb.x + 600, sb.y + 700, { steps: 4 });
  await sp.mouse.up();
  const draggedStill = await yaw(sc);
  await wait(300);
  check("reduced motion: no spin after a drag", draggedStill !== startYaw && !(await spinning(sc)) && (await yaw(sc)) === draggedStill);
  await sp.mouse.dblclick(sb.x + 20, sb.y + sb.height - 20);
  await wait(300);
  check("reduced motion: a reset returns the view but does not start the spin", (await yaw(sc)) === startYaw && !(await spinning(sc)));
  await still.close();

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const problems = [];
  watch(page, problems);
  await page.goto(url);
  const canvas = page.locator("canvas");
  await canvas.waitFor();
  await page.waitForFunction(() => document.querySelector("canvas")?.dataset.yaw);

  const head = await page.evaluate(() => ({
    title: document.title,
    description: document.querySelector('meta[name="description"]')?.content,
    ogTitle: document.querySelector('meta[property="og:title"]')?.content,
    ogImage: document.querySelector('meta[property="og:image"]')?.content,
    icon: document.querySelector('link[rel="icon"]')?.getAttribute("href"),
  }));
  check("head has title, description, og:title, og:image, favicon", Object.values(head).every(Boolean), JSON.stringify(head));
  const og = await page.request.get(new URL(head.ogImage, url).href);
  check("og:image and favicon resolve under a subpath", og.ok() && (await page.request.get(new URL(head.icon, url).href)).ok());
  // The wishes: no visible title, no hint line, no buttons.
  const seen = await visibleText(page);
  check("no visible title or hint: the page shows no text outside the canvas", seen.length === 0, JSON.stringify(seen));
  check("no buttons", (await page.locator("button, [role=button]").count()) === 0);
  check("the name stays as a screen-reader heading", (await page.locator("h1").allTextContents()).join("|") === "changeme");
  check("no form, password or key fields", (await page.locator("form, input, textarea, select").count()) === 0);

  const ink = await inks(canvas);
  check("the scene is drawn (canvas has ink)", ink.painted > 20000, `${ink.painted} painted pixels`);
  check("the island is coloured: grass, sand, rock and lava all show", ink.green > 5000 && ink.sand > 1000 && ink.rock > 1000 && ink.lava > 50, JSON.stringify(ink));
  check("the sun is in the opening view", !!(await sunCentre(canvas)), await canvas.getAttribute("data-sun"));
  check("spin starts on", await spinning(canvas));
  const y0 = await yaw(canvas);
  await wait(600);
  const y1 = await yaw(canvas);
  check("spinning turns the island", y1 - y0 > 0.05, `${y0} -> ${y1}`);
  if (shots) await page.screenshot({ path: join(shots, "desktop-1440.png") });

  // Drag to orbit
  const box = await canvas.boundingBox();
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height * 0.7;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  const before = await yaw(canvas);
  await page.mouse.move(cx + 60, cy, { steps: 4 });
  await page.mouse.move(cx + 160, cy + 60, { steps: 6 });
  await page.waitForTimeout(80);
  const grabbing = await canvas.getAttribute("data-grabbing");
  await page.mouse.up();
  const after = await yaw(canvas);
  check("dragging right turns the island", Math.abs(after - (before - 160 * 0.009)) < 0.12, `${before.toFixed(3)} -> ${after.toFixed(3)}`);
  check("dragging down tips the view", (await pitch(canvas)) > startPitch + 0.2, String(await pitch(canvas)));
  check("grab cursor state while dragging, cleared after", grabbing === "true" && (await canvas.getAttribute("data-grabbing")) === null);
  check("dragging stops the spin", !(await spinning(canvas)));
  const held = await yaw(canvas);
  await wait(300);
  check("right after a drag the view holds still", (await yaw(canvas)) === held);
  check("a drag does not make the sun wink", (await canvas.getAttribute("data-winking")) === "false");
  await wait(1500);
  check("the drift stays stopped after a drag (no autoplay restart)", !(await spinning(canvas)) && (await yaw(canvas)) === held);
  // Pitch is clamped so the camera never flips under the sea.
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx, cy - 800, { steps: 8 });
  await page.mouse.up();
  check("pitch stops at its lower limit", Math.abs((await pitch(canvas)) - 0.14) < 0.001, String(await pitch(canvas)));

  // Double-click off the sun brings back the opening view.
  await page.mouse.dblclick(box.x + 20, box.y + box.height - 20);
  await page.waitForTimeout(80);
  // The reset restarts the drift, so the yaw may already have moved on a frame or two.
  check("double-click returns to the opening view and restarts the drift", Math.abs((await yaw(canvas)) - startYaw) < 0.1 && (await pitch(canvas)) === startPitch && (await spinning(canvas)), `${await yaw(canvas)} ${await pitch(canvas)}`);
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 3, cy);
  await page.mouse.move(cx + 8, cy, { steps: 2 });
  await page.mouse.move(cx, cy, { steps: 2 });
  await page.mouse.up();
  const resetYaw = await yaw(canvas);
  check("a tiny drag back to the start stops the drift again", !(await spinning(canvas)));
  const label0 = await canvas.getAttribute("aria-label");
  check("scene label names the colours, direction and sun", /colourful island/.test(label0) && /facing (north|south|east|west)/.test(label0) && /sun is/.test(label0), label0);

  // Tap the sun
  const sun = await sunCentre(canvas);
  await page.mouse.click(sun.x, sun.y);
  await page.waitForTimeout(60);
  check("clicking the sun makes it wink", (await canvas.getAttribute("data-winking")) === "true" && (await canvas.getAttribute("aria-label")).includes("winking"));
  if (shots) await page.screenshot({ path: join(shots, "desktop-wink.png") });
  await page.waitForFunction(() => document.querySelector("canvas")?.dataset.winking === "false", null, { timeout: 3000 }).catch(() => {});
  check("the wink ends by itself", (await canvas.getAttribute("data-winking")) === "false");
  await page.mouse.click(box.x + 20, box.y + box.height - 20);
  check("one click on the sea neither winks nor resets", (await canvas.getAttribute("data-winking")) === "false" && (await yaw(canvas)) === resetYaw);

  // Keyboard path
  await page.reload();
  await canvas.waitFor();
  await page.keyboard.press("Tab");
  const focused = await page.evaluate(() => ({ tag: document.activeElement?.tagName, outline: getComputedStyle(document.activeElement).outlineStyle }));
  check("Tab reaches the scene, with a visible outline", focused.tag === "CANVAS" && focused.outline === "solid", JSON.stringify(focused));
  const hint = await page.evaluate(() => { const c = document.querySelector("canvas"); return document.getElementById(c.getAttribute("aria-describedby"))?.textContent ?? ""; });
  check("the scene's description names drag, arrow keys, Enter and Escape", /arrow keys/.test(hint) && /Enter/.test(hint) && /Escape/.test(hint), hint);
  const k0 = await yaw(canvas);
  await page.keyboard.press("ArrowLeft");
  await page.waitForTimeout(50);
  check("ArrowLeft turns the island and stops the spin", Math.abs((await yaw(canvas)) - k0 - Math.PI / 16) < 0.05 && !(await spinning(canvas)));
  check("a key turn is announced", /^Facing \S+, the smiley sun/.test((await page.locator('[role="status"]').textContent()) ?? ""));
  const p0 = await pitch(canvas);
  await page.keyboard.press("ArrowUp");
  await page.waitForTimeout(50);
  check("ArrowUp tips the view", Math.abs((await pitch(canvas)) - p0 - 0.08) < 0.001);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(50);
  check("Enter makes the sun wink", (await canvas.getAttribute("data-winking")) === "true");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(50);
  check("Escape returns to the opening view", Math.abs((await yaw(canvas)) - startYaw) < 0.1 && (await pitch(canvas)) === startPitch);

  // Resize redraws the grid to the new box.
  await page.setViewportSize({ width: 900, height: 700 });
  await page.waitForTimeout(150);
  const fit = await canvas.evaluate((el) => ({ w: el.width, cw: el.clientWidth }));
  check("resizing refits the canvas", fit.cw === 900 && fit.w >= 900, JSON.stringify(fit));
  check("no console errors or failed requests", problems.length === 0, problems.join(" | "));
  await ctx.close();

  // Phones: first screen, overflow, touch drag, tap and double-tap.
  for (const width of [320, 390]) {
    const phone = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: "reduce" });
    const p = await phone.newPage();
    const errs = [];
    watch(p, errs);
    await p.goto(url);
    const c = p.locator("canvas");
    await c.waitFor();
    await p.waitForFunction(() => document.querySelector("canvas")?.dataset.yaw);
    const m = await p.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight, canvas: document.querySelector("canvas").getBoundingClientRect().height }));
    check(`${width}: no horizontal or vertical scroll`, m.scrollW <= width && m.scrollH <= 844, JSON.stringify(m));
    check(`${width}: the island fills the first screen`, m.canvas >= 840, JSON.stringify(m));
    const pi = await inks(c);
    check(`${width}: the coloured island is on the first screen`, pi.green > 3000 && pi.sand > 300 && pi.rock > 300, JSON.stringify(pi));
    check(`${width}: the sun is in the opening view`, !!(await sunCentre(c)));
    if (shots) await p.screenshot({ path: join(shots, `phone-${width}.png`) });
    const s = await sunCentre(c);
    await p.touchscreen.tap(s.x, s.y);
    await p.waitForTimeout(60);
    check(`${width}: tapping the sun makes it wink`, (await c.getAttribute("data-winking")) === "true", JSON.stringify(s));
    const cb = await c.boundingBox();
    const cdp = await phone.newCDPSession(p);
    const t = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    const ty0 = await yaw(c);
    const tx = cb.x + cb.width / 2;
    const tyy = cb.y + cb.height * 0.75;
    await t("touchStart", tx, tyy);
    for (let i = 1; i <= 8; i++) await t("touchMove", tx - i * 15, tyy);
    await t("touchEnd");
    await p.waitForTimeout(80);
    check(`${width}: a touch drag turns the island`, Math.abs((await yaw(c)) - (ty0 + 120 * 0.009)) < 0.12, `${ty0} -> ${await yaw(c)}`);
    await t("touchStart", tx, cb.y + cb.height - 30);
    await t("touchEnd");
    await p.waitForTimeout(90);
    await t("touchStart", tx, cb.y + cb.height - 30);
    await t("touchEnd");
    await p.waitForTimeout(80);
    check(`${width}: a double-tap returns to the opening view`, (await yaw(c)) === ty0, JSON.stringify({ yaw: await yaw(c), ty0 }));
    check(`${width}: no console errors`, errs.length === 0, errs.join(" | "));
    await phone.close();
  }

  // Sandboxed iframe: drag and wink must work with scripts only (no same-origin, no forms).
  for (const sandbox of ["allow-scripts", "allow-scripts allow-same-origin"]) {
    const fctx = await browser.newContext({ viewport: { width: 390, height: 700 }, reducedMotion: "reduce" });
    const fp = await fctx.newPage();
    const errs = [];
    watch(fp, errs);
    await fp.goto(`${url.replace("/ipfs/site/", "/frame")}?sandbox=${encodeURIComponent(sandbox)}`);
    const f = fp.frameLocator("iframe");
    const fc = f.locator("canvas");
    await fc.waitFor();
    await fp.waitForTimeout(150);
    const fy = await yaw(fc);
    const fb = await fc.boundingBox();
    await fp.mouse.move(fb.x + 200, fb.y + fb.height * 0.75);
    await fp.mouse.down();
    await fp.mouse.move(fb.x + 100, fb.y + fb.height * 0.75, { steps: 5 });
    await fp.mouse.up();
    const dragged = await yaw(fc);
    await fp.mouse.dblclick(fb.x + 20, fb.y + fb.height - 20);
    const back = await yaw(fc);
    const fs = await sunCentre(fc);
    if (fs) await fp.mouse.click(fs.x, fs.y);
    check(`sandbox="${sandbox}": drag turns, double-click resets, the sun winks`, dragged !== fy && back === fy && (await fc.getAttribute("data-winking")) === "true" && errs.length === 0, JSON.stringify({ fy, dragged, back, w: await fc.getAttribute("data-winking"), errs }));
    await fctx.close();
  }
} finally {
  await browser.close();
  server.close();
}
const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
