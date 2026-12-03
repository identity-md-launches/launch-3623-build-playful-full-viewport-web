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
    res.writeHead(200, { "content-type": "text/html" }).end(`<!doctype html><iframe sandbox="${sandbox}" src="/ipfs/site/index.html" style="width:390px;height:844px;border:0"></iframe>`);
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

const browser = await chromium.launch();
try {
  // Desktop pointer flows
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const problems = [];
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("requestfailed", (r) => problems.push(`failed ${r.url()}`));
  page.on("response", (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  await page.goto(url);
  await page.waitForSelector(".face-art");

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

  const face = page.locator(".face-art");
  const label = () => face.getAttribute("aria-label");
  check("face starts open", (await label()) === "ASCII smiley" && !(await face.textContent()).includes("'---'"));
  await face.hover();
  check("face winks with the mouse over it", (await label()) === "ASCII smiley, winking" && (await face.textContent()).includes("'---'"));
  await page.mouse.move(5, 5);
  check("face opens again when the mouse leaves", (await label()) === "ASCII smiley");
  if (shots) await page.screenshot({ path: join(shots, "desktop-1440.png") });

  await page.getByRole("button", { name: "Select the face" }).click();
  await page.waitForFunction(() => document.querySelector(".face-art")?.getAttribute("aria-label") === "ASCII smiley, winking", null, { timeout: 2000 }).catch(() => {});
  const selected = await page.evaluate(() => document.getSelection()?.toString() ?? "");
  check("Select the face selects its characters", selected.includes("'.__U__.'") && selected.split("\n").length === 10, `${selected.length} chars`);
  check("face winks while its characters are selected", (await label()) === "ASCII smiley, winking");
  await page.evaluate(() => document.getSelection()?.removeAllRanges());
  await page.waitForFunction(() => document.querySelector(".face-art")?.getAttribute("aria-label") === "ASCII smiley", null, { timeout: 2000 }).catch(() => {});
  check("face opens when the selection clears", (await label()) === "ASCII smiley");

  const input = page.getByLabel("Your word fills the blank");
  await page.getByRole("button", { name: "Add word" }).click();
  check("empty submit shows an error", (await page.locator(".note-error").textContent()) === "Type one word to fill the blank." && (await input.getAttribute("aria-invalid")) === "true");
  await input.fill("two words");
  await input.press("Enter");
  check("two words are refused", (await page.locator(".note-error").textContent()) === "Use one word, with no spaces.");
  await input.fill("sunny");
  check("typing clears the error", (await page.locator(".note-error").count()) === 0);
  await input.press("Enter");
  check("Enter adds the word to the sentence", (await page.locator(".word-added").allTextContents()).join(" ") === "sunny");
  check("blank clears and keeps focus for the next person", (await input.inputValue()) === "" && (await input.evaluate((el) => el === document.activeElement)));
  check("status announces the word", ((await page.locator('[role="status"]').textContent()) ?? "").startsWith("Added “sunny”"));
  check("count reads 1 word", (await page.locator(".count").textContent()) === "1 word added here");
  await input.fill("again!");
  await page.getByRole("button", { name: "Add word" }).click();
  check("button adds a second word", (await page.locator(".word-added").allTextContents()).join(" ") === "sunny again!");
  await page.reload();
  await page.waitForSelector(".face-art");
  check("words persist in this browser after reload", (await page.locator(".word-added").count()) === 2);
  await page.getByRole("button", { name: "Remove last word" }).click();
  check("Remove last word removes only the last word", (await page.locator(".word-added").allTextContents()).join(" ") === "sunny");
  await page.getByRole("button", { name: "Remove last word" }).click();
  check("Remove last word is disabled with no added words", await page.getByRole("button", { name: "Remove last word" }).isDisabled());

  // Fill to the limit, then start over.
  await page.evaluate(() => localStorage.setItem("changeme.blank.v1", JSON.stringify(Array.from({ length: 24 }, (_, i) => `w${i}`))));
  await page.reload();
  await page.waitForSelector(".face-art");
  check("a full sentence hides the blank", (await page.locator(".blank-input").count()) === 0 && (await page.getByText("The sentence is full.").count()) === 1);
  await page.getByRole("button", { name: "Start a new sentence" }).click();
  // Focus moves one animation frame later, once the blank has mounted again.
  await page.waitForFunction(() => document.activeElement?.className === "blank-input", null, { timeout: 2000 }).catch(() => {});
  check("Start a new sentence empties it and focuses the blank", (await page.locator(".word-added").count()) === 0 && (await page.locator(".blank-input").evaluate((el) => el === document.activeElement)));

  // Keyboard path: Tab reaches the face button and the blank with a visible focus outline.
  await page.reload();
  await page.waitForSelector(".face-art");
  await page.keyboard.press("Tab");
  const first = await page.evaluate(() => ({ text: document.activeElement?.textContent, outline: getComputedStyle(document.activeElement).outlineStyle }));
  await page.keyboard.press("Tab");
  const second = await page.evaluate(() => document.activeElement?.className);
  check("Tab order: Select the face, then the blank", first.text === "Select the face" && first.outline === "solid" && second === "blank-input", JSON.stringify({ first, second }));
  check("no console errors or failed requests", problems.length === 0, problems.join(" | "));
  await ctx.close();

  // Touch flow and first-screen layout on phones
  for (const width of [320, 390]) {
    const phone = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: true, isMobile: true });
    const p = await phone.newPage();
    await p.goto(url);
    await p.waitForSelector(".face-art");
    const m = await p.evaluate(() => {
      const btn = [...document.querySelectorAll("button")].find((b) => b.textContent === "Add word").getBoundingClientRect();
      const face = document.querySelector(".face-card").getBoundingClientRect();
      return { scroll: document.documentElement.scrollWidth, add: btn.bottom, faceL: face.left, faceR: face.right };
    });
    check(`${width}: no horizontal scroll`, m.scroll <= width, `scrollWidth ${m.scroll}`);
    check(`${width}: face and Add word on the first screen`, m.add <= 844 && m.faceL >= 0 && m.faceR <= width, JSON.stringify(m));
    await p.locator(".face-art").tap();
    check(`${width}: tapping the face winks`, (await p.locator(".face-art").getAttribute("aria-label")) === "ASCII smiley, winking");
    if (shots) await p.screenshot({ path: join(shots, `phone-${width}.png`) });
    await phone.close();
  }

  // Sandboxed iframe: adding words must not depend on form submission (allow-forms) or storage.
  for (const sandbox of ["allow-scripts", "allow-scripts allow-same-origin", "allow-scripts allow-forms"]) {
    const sctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const sp = await sctx.newPage();
    const blocked = [];
    sp.on("console", (m) => /Blocked form submission/.test(m.text()) && blocked.push(m.text()));
    await sp.goto(`${url.replace("/ipfs/site/", "/frame")}?sandbox=${encodeURIComponent(sandbox)}`);
    const f = sp.frameLocator("iframe");
    await f.locator(".face-art").waitFor();
    const fin = f.getByLabel("Your word fills the blank");
    await fin.fill("hello");
    await f.getByRole("button", { name: "Add word" }).click();
    await fin.fill("there");
    await fin.press("Enter");
    const added = (await f.locator(".word-added").allTextContents()).join(" ");
    const count = await f.locator(".count").textContent();
    check(`sandbox="${sandbox}": button and Enter add words`, added === "hello there" && count === "2 words added here" && (await fin.inputValue()) === "" && blocked.length === 0, JSON.stringify({ added, count, blocked }));
    const storageOk = await sp.frames()[1].evaluate(() => { try { localStorage.setItem("x", "1"); localStorage.removeItem("x"); return true; } catch { return false; } });
    const hint = await f.locator(".note").filter({ hasText: "One word, no spaces." }).textContent();
    const expected = storageOk ? "One word, no spaces. Words stay in this browser." : "One word, no spaces. Words clear when you leave this page.";
    check(`sandbox="${sandbox}": hint matches storage (${storageOk ? "kept" : "blocked"})`, hint === expected, hint);
    await sctx.close();
  }

  const reduced = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const r = await reduced.newPage();
  await r.goto(url);
  await r.waitForSelector(".face-art");
  check("reduced motion: no transition on the face card", (await r.locator(".face-tilt").evaluate((el) => getComputedStyle(el).transitionDuration)) === "0s");
  await reduced.close();
} finally {
  await browser.close();
  server.close();
}
const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
