// ABOUTME: Exercise the unpacked extension in real Chromium using Playwright and pngjs.
// ABOUTME: Check rendered pixels, tab behavior, popup preferences and opt-in feedback.

const assert = require("node:assert/strict");
const { createServer } = require("node:http");
const { join } = require("node:path");
const { chromium } = require("playwright");
const { PNG } = require("pngjs");

const dir = process.env.EXT || join(__dirname, "..");
const output = process.env.CAPTURES;
const server = createServer((request, response) => {
  response.setHeader("Content-Type", "text/html");
  response.end(`<!doctype html><style>
    body { background: #252422; color: #eaeaf9; margin:0; }
    body.light { background: white; color: #202020; }
    body.black { background: black; }
    body.wrapper { background: transparent; }
    body.light pre { width: 100vw; height: 90vh; }
    .wrapper main { background: oklch(25% 0.01 270); min-height: 100vh; }
    pre { background:#444; border:2px solid #666; margin:0; width:250px; height:40px; }
    canvas, img { display:block; }
  </style><body><main><pre>print(42)</pre>
    <canvas width="180" height="30"></canvas><img alt="chart">
    <p>A reading sample <a href="/">with a link</a></p></main>
    <script>
      const canvas = document.querySelector("canvas");
      const ctx = canvas.getContext("2d");
      ["#999999", "#ff0000", "#00ff00", "#0000ff", "#ad8090", "#ffbb22"].forEach((color, i) => {
        ctx.fillStyle = color;
        ctx.fillRect(i*30, 0, 30, 30);
      });
      document.querySelector("img").src = canvas.toDataURL();
    </script>`);
});

function pixel(png, x, y) {
  const index = (y * png.width + x) * 4;
  return [...png.data.slice(index, index + 3)];
}

async function test() {
  const ctx = await chromium.launchPersistentContext("", {
    channel: "chromium", headless: true, viewport: { width: 960, height: 720 },
    args: ["--load-extension=" + dir, "--disable-extensions-except=" + dir, "--force-color-profile=srgb"]
  });
  try {
    const worker = ctx.serviceWorkers()[0] || await ctx.waitForEvent("serviceworker");
    const extension = new URL(worker.url()).host;
    const errors = [];
    ctx.on("weberror", error => errors.push(error.error().message));
    ctx.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
    const page = ctx.pages()[0];
    const url = "http://127.0.0.1:" + server.address().port;
    await page.goto(url);
    const popup = await ctx.newPage();
    popup.setDefaultTimeout(5000);
    await popup.setViewportSize({ width: 320, height: 520 });
    const open = async () => {
      await page.bringToFront();
      await popup.goto("chrome-extension://" + extension + "/popup.html");
      await popup.waitForFunction(() => document.getElementById("pageName").textContent.length > 0);
      await popup.bringToFront();
    };
    const capture = async name => {
      const height = await popup.locator("body").evaluate(body => body.offsetHeight);
      await popup.setViewportSize({ width: 320, height });
      assert.ok(await popup.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (output) await popup.screenshot({ path: join(output, name + ".png") });
    };
    const screenshot = async () => PNG.sync.read(await page.screenshot());
    const mode = async value => {
      await page.waitForFunction(expected => document.documentElement.getAttribute("data-lr-mode") === expected,
        value, { timeout: 4000 });
    };
    const prefs = () => worker.evaluate(() => chrome.storage.local.get());
    const before = await screenshot();
    await open();
    await capture("popup");
    assert.equal(await popup.locator("#site").count(), 0);
    assert.equal(await popup.locator("#pageName").textContent(), "127.0.0.1");
    assert.equal(await popup.locator("#toggleCurrentPageBtn").isChecked(), false);
    await popup.click("#toggleCurrentPageBtn");
    await mode("bright");
    const bright = await screenshot();
    const paper = pixel(bright, 500, 300);
    assert.ok(paper.every(c => c >= 245 && c < 255), "Near-white paper " + paper);
    assert.ok(pixel(bright, 240, 20)[0] < paper[0] - 20, "Code block contrast");
    assert.ok(Math.abs(pixel(bright, 240, 0)[0] - pixel(bright, 240, 20)[0]) > 20, "Code border");
    for (const y of [55, 85]) {
      for (let x = 15; x < 180; x += 30) {
        const a = pixel(before, x, y), b = pixel(bright, x, y);
        assert.deepEqual(b, a, "Media pixel at " + x + "," + y);
      }
    }
    for (const preset of ["soft", "warm", "bright"]) {
      await popup.check('[value="' + preset + '"]');
      await mode(preset);
      const sample = pixel(await screenshot(), 500, 300);
      console.log(preset, sample);
      if (preset === "soft") assert.ok(sample[0] < paper[0] - 10);
      if (preset === "warm") assert.ok(sample[0] > sample[2] + 10);
    }
    await page.reload();
    await mode("bright");
    assert.equal((await prefs()).uses, 2);
    await popup.click("#toggleCurrentPageBtn");
    await mode(null);
    assert.deepEqual(await screenshot(), before, "Exact restoration on toggle off");
    await popup.check("#alwaysToggleSwitch");
    await mode("bright");
    const second = await ctx.newPage();
    await second.goto(url);
    await second.waitForSelector("html[data-lr-mode]");
    await popup.click("#toggleCurrentPageBtn");
    await mode(null);
    assert.equal(await second.locator("html").getAttribute("data-lr-mode"), "bright");
    await popup.uncheck("#alwaysToggleSwitch");
    await mode(null);
    await second.waitForSelector("html[data-lr-mode]", { state: "detached" });
    await second.close();
    await page.reload();
    await page.waitForTimeout(300);
    assert.equal(await page.locator("[data-lr-mode]").count(), 0);
    await popup.check("#alwaysToggleSwitch");
    await mode("bright");
    await page.evaluate(() => document.body.className = "light");
    await mode(null);
    assert.equal(await page.locator("[data-lr-paper]").count(), 0);
    for (const variant of ["black", "wrapper"]) {
      await page.evaluate(v => document.body.className = v, variant);
      await page.waitForTimeout(250);
      await mode("bright");
      assert.deepEqual(pixel(await screenshot(), 500, 300), paper);
    }
    await popup.uncheck("#alwaysToggleSwitch");
    await mode(null);
    assert.equal((await prefs())["site:127.0.0.1"], undefined);
    await popup.check("#alwaysToggleSwitch");
    await mode("bright");
    for (let i = 0; i < 4; i++) {
      await page.reload();
      await mode("bright");
    }
    await open();
    assert.equal((await prefs()).uses, 5);
    assert.equal(await popup.locator("#notice").isVisible(), true);
    assert.match(await popup.locator("aside a").getAttribute("href"), /gcofnphohffgcljifiejikcdbnbfjlad\/reviews$/);
    await capture("review");
    await popup.click("#dismiss");
    await popup.selectOption("#theme", "dark");
    await open();
    assert.equal(await popup.locator("#notice").isVisible(), false);
    assert.equal(await popup.locator("#theme").inputValue(), "dark");
    await capture("dark");
    await popup.selectOption("#theme", "system");
    await popup.emulateMedia({ colorScheme: "dark" });
    const dark = await popup.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await popup.selectOption("#theme", "light");
    assert.notEqual(await popup.evaluate(() => getComputedStyle(document.body).backgroundColor), dark);
    await capture("light");
    await popup.click("#feedback");
    await popup.fill("#message", "Link & text");
    const draft = await popup.locator("#draft").getAttribute("href");
    assert.ok(draft.startsWith("mailto:") && draft.includes("Link%20%26%20text") && !draft.includes("127.0.0.1"));
    await capture("feedback");
    assert.ok(await popup.locator("#draft").evaluate(item => item.getBoundingClientRect().bottom <= innerHeight));
    await popup.keyboard.press("Escape");
    assert.ok(!JSON.stringify(await prefs()).includes("Link & text"));
    assert.ok((await worker.evaluate(() => chrome.commands.getAll())).some(c => c.name === "toggle-page"));
    await worker.evaluate(() => chrome.storage.local.set({ showUpdate: true }));
    await open();
    assert.match(await popup.locator("#announcement").textContent(), /2\.1/);
    await popup.click("#dismiss");
    await open();
    assert.equal(await popup.locator("#notice").isVisible(), false);
    await page.goto("chrome://version/");
    await open();
    assert.equal(await popup.locator("#toggleCurrentPageBtn").isDisabled(), true);
    assert.equal(await popup.locator("#site").count(), 0);
    assert.deepEqual(errors, []);
    console.log("Popup, rendering, tab isolation, dynamic themes and outreach passed");
  } finally {
    await ctx.close();
  }
}

server.listen(0, "127.0.0.1", async () => {
  try { await test(); } catch (error) { console.error(error); process.exitCode = 1; }
  finally { server.close(); }
});
