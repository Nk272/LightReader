// ABOUTME: Live smoke tests for automatic conversion across real websites.
// ABOUTME: Save optional screenshots and compare the article across all reading styles.

const assert = require("node:assert/strict");
const { join } = require("node:path");
const { chromium } = require("playwright");
const { PNG } = require("pngjs");

const dir = process.env.EXT || join(__dirname, "..");
const output = process.env.CAPTURES;
const sites = {
  foal: 'https://foal.neocities.org/post/llm_programming',
  docs: 'https://antigravity.google/docs/learn/prompting/',
  github: 'https://github.com/microsoft/vscode',
  mdn: 'https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/filter',
  react: 'https://react.dev/learn',
  tailwind: 'https://tailwindcss.com/docs/installation/using-vite',
  vite: 'https://vite.dev/guide/',
  astro: 'https://docs.astro.build/en/getting-started/',
  node: 'https://nodejs.org/en/learn/getting-started/introduction-to-nodejs',
  vue: 'https://vuejs.org/guide/introduction.html',
  rust: 'https://doc.rust-lang.org/book/',
  python: 'https://docs.python.org/3/tutorial/',
  typescript: 'https://www.typescriptlang.org/docs/handbook/intro.html',
  example: 'https://example.com/',
  wikipedia: 'https://en.wikipedia.org/wiki/Color_theory',
  hackernews: 'https://news.ycombinator.com/',
  go: 'https://go.dev/doc/',
  css: 'https://www.w3.org/TR/css-color-4/',
  xkcd: 'https://xkcd.com/353/',
  obsidian: 'https://obsidian.md/',
};

const lightPages = new Set(["docs", "wikipedia", "hackernews", "xkcd"]);

async function run() {
  const ctx = await chromium.launchPersistentContext("", {
    channel: "chromium", headless: true, colorScheme: "dark",
    viewport: { width: 1440, height: 880 },
    args: ["--load-extension=" + dir, "--disable-extensions-except=" + dir, "--force-color-profile=srgb"]
  });
  try {
    const worker = ctx.serviceWorkers()[0] || await ctx.waitForEvent("serviceworker");
    const errors = [];
    ctx.on("console", msg => {
      if (msg.type() === "error" && msg.location().url.startsWith("chrome-extension://")) errors.push(msg.text());
    });
    ctx.on("weberror", e => {
      if (e.error().stack?.includes("chrome-extension://")) errors.push(e.error().message);
    });
    await worker.evaluate(() => chrome.storage.local.set({ isAlwaysEnabled: true }));
    const queue = Object.entries(sites);
    async function visit() {
      while (queue.length) {
        const [key, url] = queue.shift();
        const page = await ctx.newPage();
        try {
          if (key === "docs") await page.emulateMedia({ colorScheme: "light" });
          const response = await page.goto(url, { timeout: 60000 });
          assert.ok(response.ok(), "HTTP " + response.status());
          await page.waitForTimeout(1250);
          const active = await page.evaluate(() => getComputedStyle(document.documentElement).filter.includes("invert"));
          assert.equal(active, !lightPages.has(key), "unexpected conversion state");
          if (key === "rust") {
            const matching = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor ===
              getComputedStyle(document.querySelector(".page-wrapper")).backgroundColor);
            assert.ok(matching, "Reading column should match the surrounding page");
          }
          if (output) await page.screenshot({ path: join(output, key + ".png") });
          console.log(key, active ? "converted" : "untouched", await page.title());
        } catch (error) {
          errors.push(key + " " + error.message);
        } finally {
          await page.close();
        }
      }
    }
    await Promise.all([visit(), visit(), visit()]);
    const page = ctx.pages()[0];
    await page.goto(sites.foal);
    await page.waitForSelector("html[data-lr-mode]");
    const popup = await ctx.newPage();
    await page.bringToFront();
    await popup.goto(new URL("popup.html", worker.url()).href);
    await popup.waitForFunction(() => document.getElementById("pageName").textContent === "foal.neocities.org");
    for (const preset of ["bright", "soft", "warm"]) {
      await popup.check('[value="' + preset + '"]');
      await page.waitForSelector('html[data-lr-mode="' + preset + '"]');
      const png = PNG.sync.read(await page.screenshot(output ? { path: join(output, preset + ".png") } : {}));
      const [r, g, b] = png.data;
      console.log(preset, r, g, b);
      if (preset === "bright") assert.ok(r >= 245 && r < 255 && b >= r);
      if (preset === "soft") assert.ok(r > 210 && r < 240);
      if (preset === "warm") assert.ok(r - b >= 10);
    }
    await popup.uncheck("#toggleCurrentPageBtn");
    await page.waitForSelector("html[data-lr-mode]", { state: "detached" });
    if (output) await page.screenshot({ path: join(output, "original.png") });
    const [form] = await Promise.all([ctx.waitForEvent("page"), popup.click("#feedback")]);
    await form.waitForURL("https://docs.google.com/forms/**/viewform*");
    await form.getByRole("radio", { name: "Yes", exact: true }).click({ trial: true });
    await form.getByRole("textbox").click({ trial: true });
    assert.ok(await form.getByRole("textbox").isEditable());
    assert.equal(await form.evaluate(() => document.referrer), "");
    console.log("Feedback opened", await form.title(), "without sign-in or submission");
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
