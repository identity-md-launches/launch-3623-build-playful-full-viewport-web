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
const canvas_winking = (c) => c.getAttribute("data-winking");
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
const pods = async (c) => JSON.parse((await c.getAttribute("data-dolphins")) || "[]");
const clock = async (c) => Number(await c.getAttribute("data-time"));
const folk = async (c) => JSON.parse((await c.getAttribute("data-critters")) || "[]");
const one = async (c, i) => (await folk(c))[i];
const centreOf = async (c, i) => { const b = await c.boundingBox(); const f = await one(c, i); return f.box ? { x: b.x + f.box[0] + f.box[2] / 2, y: b.y + f.box[1] + f.box[3] / 2 } : null; };
const status = (page) => page.locator('[role="status"]').first().textContent();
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
  // Dolphins with reduced motion: drawn and still, but a tap still makes one leap, then all is still again.
  const pod0 = await pods(sc);
  check("reduced motion: the pod is drawn, one dolphin caught mid-leap", pod0.length >= 2 && pod0.some((d) => d.leaping), JSON.stringify(pod0));
  const sea0 = await clock(sc);
  await wait(400);
  check("reduced motion: the sea and dolphins hold still", (await clock(sc)) === sea0);
  const swimmer = (await pods(sc)).find((d) => !d.leaping);
  await sp.mouse.click(sb.x + swimmer.x + swimmer.w / 2, sb.y + swimmer.y + swimmer.h / 2);
  await wait(450);
  const jumped = (await pods(sc)).find((d) => d.i === swimmer.i);
  check("reduced motion: tapping a swimming dolphin makes it leap", jumped?.leaping === true && (await canvas_winking(sc)) === "false", JSON.stringify(jumped));
  await wait(1700);
  const sea1 = await clock(sc);
  await wait(300);
  check("reduced motion: after the leap the scene is still again", (await clock(sc)) === sea1 && !(await spinning(sc)), `${sea1}`);
  await still.close();

  // Dolphins with motion: they swim and leap on their own, keep swimming after a drag, leap on D, pause on P.
  const live = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const lp = await live.newPage();
  const lerrs = [];
  watch(lp, lerrs);
  await lp.goto(url);
  const lc = lp.locator("canvas");
  await lc.waitFor();
  await lp.waitForFunction(() => document.querySelector("canvas")?.dataset.dolphins);
  const lb = await lc.boundingBox();
  const podBefore = await pods(lc);
  const tA = await clock(lc);
  await wait(1500);
  const podAfter = await pods(lc);
  check("the dolphins swim: the sea clock runs and they move", (await clock(lc)) > tA + 1 && JSON.stringify(podBefore) !== JSON.stringify(podAfter), JSON.stringify({ podBefore, podAfter }));
  await lp.mouse.move(lb.x + 720, lb.y + 860);
  await lp.mouse.down();
  await lp.mouse.move(lb.x + 640, lb.y + 860, { steps: 4 });
  await lp.mouse.up();
  const heldYaw = await yaw(lc);
  const tB = await clock(lc);
  await wait(500);
  check("after a drag the island stops drifting but the dolphins keep swimming", !(await spinning(lc)) && (await yaw(lc)) === heldYaw && (await clock(lc)) > tB + 0.3);
  await lc.focus();
  const air = (await pods(lc)).filter((d) => d.leaping).length;
  await lp.keyboard.press("d");
  await wait(120);
  check("the D key sends a dolphin leaping and says so", (await pods(lc)).filter((d) => d.leaping).length > air && /dolphin leaps/.test(await lp.locator("[role=status]").textContent()), JSON.stringify(await pods(lc)));
  await lp.keyboard.press("p");
  await wait(1800); // an asked-for leap finishes its arc first
  const tC = await clock(lc);
  await wait(400);
  check("P pauses all motion", (await lc.getAttribute("data-paused")) === "true" && (await clock(lc)) === tC && !(await spinning(lc)));
  await lp.keyboard.press("p");
  await wait(400);
  check("P again restarts the sea and dolphins", (await lc.getAttribute("data-paused")) === "false" && (await clock(lc)) > tC + 0.2);
  const hint2 = await lp.evaluate(() => document.getElementById(document.querySelector("canvas").getAttribute("aria-describedby")).textContent);
  check("the description names the dolphin tap, D and P", /Tap a dolphin/.test(hint2) && /press D/.test(hint2) && /Press P/.test(hint2), hint2);
  check("the label mentions the dolphins", /dolphins/.test(await lc.getAttribute("aria-label")));
  check("dolphin page: no console errors", lerrs.length === 0, lerrs.join(" | "));
  await live.close();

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
    const pp = await pods(c);
    check(`${width}: dolphins, one mid-leap, are on the first screen`, pp.some((d) => d.leaping && d.x + d.w > 0 && d.x < width && d.y + d.h < 844) && pp.length >= 2, JSON.stringify(pp));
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

  // The islanders: click one to take hold of it, then the arrow keys walk it and swim it, Space jumps.
  {
    const ictx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    const ip = await ictx.newPage();
    const errs = [];
    watch(ip, errs);
    await ip.goto(url);
    const ic = ip.locator("canvas");
    await ic.waitFor();
    await ip.waitForFunction(() => document.querySelector("canvas")?.dataset.critters);
    const all = await folk(ic);
    check("islanders: three of them, all on screen at 1440", all.length === 3 && all.every((f) => f.box), JSON.stringify(all.map((f) => [f.name, f.mode, f.box])));
    check("islanders: one walks on land and one swims at the start", all.some((f) => f.mode === "walk") && all.some((f) => f.mode === "swim"));
    check("islanders: nothing held and no pad at first", (await ic.getAttribute("data-selected")) === "" && (await ip.locator(".pad").count()) === 0);
    const w0 = await folk(ic);
    await wait(500);
    check("reduced motion: the islanders stand still on their own", JSON.stringify(await folk(ic)) === JSON.stringify(w0));
    const pip = await centreOf(ic, 0);
    const yaw0 = await yaw(ic);
    await ip.mouse.click(pip.x, pip.y);
    await wait(100);
    check("clicking Pip takes hold of it: pad shown, scene focused, announced", (await ic.getAttribute("data-selected")) === "0" && (await ip.locator(".pad").isVisible()) && (await ip.evaluate(() => document.activeElement?.tagName)) === "CANVAS" && /You have Pip/.test(await status(ip)), await status(ip));
    const a = await one(ic, 0);
    await ip.keyboard.down("ArrowDown");
    await wait(500);
    await ip.keyboard.up("ArrowDown");
    const b = await one(ic, 0);
    check("ArrowDown walks Pip towards you, and the island does not turn", b.mode === "walk" && Math.hypot(b.wx - a.wx, b.wz - a.wz) > 0.05 && (await yaw(ic)) === yaw0, JSON.stringify({ a, b }));
    const ayaw = Math.atan2(b.wx - a.wx, b.wz - a.wz);
    const camera = Number(await ic.getAttribute("data-yaw"));
    check("down means towards the camera", Math.cos(ayaw - camera) > 0.5, `${ayaw} vs ${camera}`);
    await wait(700);
    const rest = await one(ic, 0);
    await wait(300);
    const rest2 = await one(ic, 0);
    check("friction: Pip comes to rest when the key is let go", rest.wx === rest2.wx && rest.wz === rest2.wz && rest2.vx === 0, JSON.stringify(rest2));
    // Walk on until the sea takes over, then swim back.
    await ip.keyboard.down("ArrowDown");
    await ip.waitForFunction(() => JSON.parse(document.querySelector("canvas").dataset.critters)[0].mode === "swim", null, { timeout: 8000 }).catch(() => {});
    await ip.keyboard.up("ArrowDown");
    const sw = await one(ic, 0);
    check("walking into deep water, Pip swims (floating at the surface)", sw.mode === "swim" && sw.wy < 0.01, JSON.stringify(sw));
    check("the switch to swimming is announced", /Pip is swimming/.test(await status(ip)), await status(ip));
    await wait(1500);
    const fl = await one(ic, 0);
    check("buoyancy holds a swimmer at the surface", fl.mode === "swim" && Math.abs(fl.wy + 0.012) < 0.006, JSON.stringify(fl));
    if (shots) await ip.screenshot({ path: join(shots, "islander-swim-1440.png") });
    await ip.keyboard.down("ArrowUp");
    await ip.waitForFunction(() => { const c = JSON.parse(document.querySelector("canvas").dataset.critters)[0]; return c.mode === "walk" && c.wy > 0; }, null, { timeout: 8000 }).catch(() => {});
    await ip.keyboard.up("ArrowUp");
    check("ArrowUp swims Pip back and it climbs out onto the land", (await one(ic, 0)).mode === "walk", JSON.stringify(await one(ic, 0)));
    await wait(800);
    // Jump: a real arc, up and back down.
    const j0 = await one(ic, 0);
    await ip.keyboard.press(" ");
    let peak = j0.wy;
    let wasAir = false;
    for (let k = 0; k < 20; k++) { await wait(50); const f = await one(ic, 0); peak = Math.max(peak, f.wy); wasAir ||= f.mode === "air"; }
    const j1 = await one(ic, 0);
    check("Space jumps: Pip leaves the ground, rises about 0.15 and lands again", wasAir && peak - j0.wy > 0.1 && peak - j0.wy < 0.2 && j1.mode !== "air", JSON.stringify({ j0, peak, j1 }));
    check("Space does not make the sun wink while holding an islander", (await ic.getAttribute("data-winking")) === "false");
    // The pad: on-screen buttons do the same as the keys.
    const pad = ip.locator(".pad");
    const keysOk = await ip.locator(".pad-key").evaluateAll((els) => els.every((e) => { const r = e.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; }));
    check("pad: six buttons, each at least 44px", (await ip.locator(".pad-key").count()) === 6 && keysOk);
    check("pad: says who is held and how to steer", /Pip is walking/.test(await pad.textContent()) && /Arrow keys move, Space jumps/.test(await pad.textContent()), await pad.textContent());
    const away = ip.getByRole("button", { name: "Move away" });
    const p0 = await one(ic, 0);
    const ab = await away.boundingBox();
    await ip.mouse.move(ab.x + ab.width / 2, ab.y + ab.height / 2);
    await ip.mouse.down();
    await wait(900);
    await ip.mouse.up();
    const p1 = await one(ic, 0);
    check("pad: holding the up arrow walks Pip away from you", Math.hypot(p1.wx - p0.wx, p1.wz - p0.wz) > 0.1 && Math.cos(Math.atan2(p1.wx - p0.wx, p1.wz - p0.wz) - camera) < -0.5, JSON.stringify({ p0, p1 }));
    check("pad: pressing a pad button keeps focus on the scene", (await ip.evaluate(() => document.activeElement?.tagName)) === "CANVAS");
    await ip.getByRole("button", { name: "Jump" }).click();
    check("pad: clicking Jump keeps focus on the scene", (await ip.evaluate(() => document.activeElement?.tagName)) === "CANVAS");
    let padAir = false;
    for (let k = 0; k < 8; k++) { await wait(40); padAir ||= (await one(ic, 0)).mode === "air"; }
    check("pad: Jump jumps", padAir);
    await wait(1200);
    await ip.keyboard.press("Escape");
    await wait(80);
    check("Escape lets go: pad hidden, announced", (await ic.getAttribute("data-selected")) === "" && (await ip.locator(".pad").count()) === 0 && /You let go/.test(await status(ip)));
    const y2 = await yaw(ic);
    await ip.keyboard.press("ArrowLeft");
    await wait(60);
    check("after letting go, the arrow keys turn the island again", Math.abs((await yaw(ic)) - y2 - Math.PI / 16) < 0.05);
    await ip.keyboard.press("c");
    await wait(60);
    check("C takes hold of the first islander without a pointer", (await ic.getAttribute("data-selected")) === "0");
    await ip.keyboard.press("c");
    await wait(60);
    check("C again moves on to the next", (await ic.getAttribute("data-selected")) === "1" && /You have Bo/.test(await status(ip)));
    await ip.getByRole("button", { name: "Let go" }).focus();
    await ip.keyboard.press("Enter");
    await wait(60);
    check("pad: Let go, pressed from the keyboard, lets go and hands focus back to the scene", (await ic.getAttribute("data-selected")) === "" && (await ip.evaluate(() => document.activeElement?.tagName)) === "CANVAS");
    const hintI = await ip.evaluate(() => document.getElementById(document.querySelector("canvas").getAttribute("aria-describedby")).textContent);
    check("the description explains the islanders' controls", /press C/.test(hintI) && /Space jumps/.test(hintI) && /Escape lets go/.test(hintI), hintI);
    check("the label names the islanders", /Pip, Bo, Tiko/.test(await ic.getAttribute("aria-label")));
    check("islanders: no console errors", errs.length === 0, errs.join(" | "));
    await ictx.close();

    // With motion on, the islanders wander by themselves.
    const wctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const wp = await wctx.newPage();
    await wp.goto(url);
    const wc = wp.locator("canvas");
    await wp.waitForFunction(() => document.querySelector("canvas")?.dataset.critters);
    const s0 = await folk(wc);
    await wait(2500);
    const s1 = await folk(wc);
    check("with motion, the islanders wander on their own", s1.some((f, i) => Math.hypot(f.wx - s0[i].wx, f.wz - s0[i].wz) > 0.05), JSON.stringify(s1.map((f) => [f.wx, f.wz, f.mode])));
    await wctx.close();

    // Phones: islanders on the first screen; tap one, and the pad steers it by touch.
    for (const width of [320, 390]) {
      const pc = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: "reduce" });
      const pp = await pc.newPage();
      const perrs = [];
      watch(pp, perrs);
      await pp.goto(url);
      const c = pp.locator("canvas");
      await pp.waitForFunction(() => document.querySelector("canvas")?.dataset.critters);
      const fs = await folk(c);
      check(`${width}: at least two islanders on the first screen`, fs.filter((f) => f.box && f.box[0] >= 0 && f.box[0] + f.box[2] <= width && f.box[1] + f.box[3] <= 844).length >= 2, JSON.stringify(fs.map((f) => f.box)));
      const t = await centreOf(c, 0);
      await pp.touchscreen.tap(t.x, t.y);
      await wait(120);
      const pb = await pp.locator(".pad").boundingBox();
      check(`${width}: tapping Pip shows the pad inside the screen`, (await c.getAttribute("data-selected")) === "0" && pb && pb.x >= 0 && pb.x + pb.width <= width && pb.y + pb.height <= 844, JSON.stringify(pb));
      if (shots) await pp.screenshot({ path: join(shots, `islander-pad-${width}.png`) });
      const m = await pp.evaluate(() => ({ w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight }));
      check(`${width}: the pad causes no scroll`, m.w <= width && m.h <= 844, JSON.stringify(m));
      const cdp = await pc.newCDPSession(pp);
      const right = await pp.getByRole("button", { name: "Move right" }).boundingBox();
      const r0 = await one(c, 0);
      const pt = [{ x: right.x + right.width / 2, y: right.y + right.height / 2 }];
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt });
      await wait(900);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await wait(100);
      const r1 = await one(c, 0);
      check(`${width}: holding the pad's right arrow moves Pip`, Math.hypot(r1.wx - r0.wx, r1.wz - r0.wz) > 0.08, JSON.stringify({ r0, r1 }));
      await wait(600);
      const r2 = await one(c, 0);
      // With no push left, friction (or the water's drag) slows Pip; on the steep wet sand gravity may
      // still slide it on down into the sea, which is the physics working, not the pad.
      check(`${width}: lifting the finger stops the push`, r2.mode === "swim" || Math.hypot(r2.vx, r2.vz) < 0.6 * Math.hypot(r1.vx, r1.vz), JSON.stringify(r2));
      check(`${width}: islanders, no console errors`, perrs.length === 0, perrs.join(" | "));
      await pc.close();
    }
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
    await fp.waitForTimeout(100); // the yaw is published when the next frame is drawn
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
