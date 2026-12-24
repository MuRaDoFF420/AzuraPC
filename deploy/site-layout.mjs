// Read-only browser checks. By default use the isolated rehearsal listener.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(new URL("../web/package.json", import.meta.url))("playwright");
const live = process.argv.includes("--public");
const origin = "https://azurapc.site";
const output = new URL("./private/layout/", import.meta.url);
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const width of [320, 390, 768, 1024, 1440]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 768 ? 640 : 900 },
      serviceWorkers: "block", reducedMotion: width === 1024 ? "reduce" : "no-preference",
    });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    if (!live) await page.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      const response = await route.fetch({
        url: `http://127.0.0.1:13103${url.pathname}${url.search}`,
        headers: { host: url.host, "x-forwarded-proto": "https" }, maxRedirects: 0,
      });
      await route.fulfill({ response });
    });
    const checkWidth = async () => assert(await page.evaluate(() =>
      document.documentElement.scrollWidth <= innerWidth + 1), `Overflow: ${width} ${page.url()}`);
    assert.equal((await page.goto(origin)).status(), 200);
    await page.locator(".story:not([data-mode=poster])").waitFor();
    await page.evaluate(() => document.fonts.ready);
    const mode = await page.locator(".story").getAttribute("data-mode");
    if (width <= 740 || width === 1024) assert.equal(mode, "still");
    const dimensions = await page.evaluate(() => [
      document.body.scrollHeight, ...[".story",".part-index",".selected-parts",".build-guide"]
        .map(selector => document.querySelector(selector).offsetHeight),
    ]);
    console.log(width, mode, "page/scene/categories/products/guide", dimensions);
    assert(dimensions[2] < 480);
    assert.equal(await page.locator(".part-index nav a").count(), 9);
    assert.equal(await page.locator(".featured-card").count(), 4);
    await checkWidth();
    const switcher = page.locator(".store-header .theme-switch");
    for (const theme of ["dark", "light"]) {
      if (theme === "light") await switcher.click();
      await page.locator(`html[data-theme="${theme}"]`).waitFor();
      const mismatches = await page.evaluate(() => {
        const root = getComputedStyle(document.documentElement);
        const probe = document.createElement("span");
        document.body.append(probe);
        const errors = [];
        for (const selector of ["#kataloq", ".blueprint"]) {
          const section = document.querySelector(selector);
          for (const [element, property, token] of [
            [section, "backgroundColor", "--surface"],
            [section.querySelector("h2"), "color", "--foreground"],
            [section.querySelector(".line-link"), "color", "--primary"],
          ]) {
            probe.style.color = root.getPropertyValue(token);
            if (getComputedStyle(element)[property] !== getComputedStyle(probe).color)
              errors.push(`${selector} ${token}`);
          }
        }
        probe.remove();
        return errors;
      });
      assert.deepEqual(mismatches, [], `${theme} theme at ${width}: ${mismatches.join(", ")}`);
      await checkWidth();
    }
    await switcher.click();
    await page.locator('html[data-theme="dark"]').waitFor();
    if (width === 390 || width === 1440) {
      await page.locator(".build-guide img").evaluate(async image => {
        image.loading = "eager";
        await image.decode();
      });
      await page.screenshot({ fullPage: true, path: fileURLToPath(new URL(`${width}.png`, output)) });
    }
    const toggle = page.locator(".studio-controls button");
    await toggle.click();
    await page.locator(".story[data-view=inside] .component-key:not([inert])").waitFor();
    if (mode === "live") {
      await page.locator(".stage[data-marked=true]").waitFor();
      await page.locator(".component-key button").nth(1).focus();
      await page.locator(".component-key button:nth-of-type(2)[aria-pressed=true]").waitFor();
    } else {
      assert.equal(await page.locator(".component-key a").count(), 8);
      if (width === 1024) assert.equal(await page.locator(".open-poster").evaluate(
        el => getComputedStyle(el).transitionDuration), "0s");
    }
    await checkWidth();
    await toggle.click();
    await page.locator(`.story[data-view=${mode === "live" ? "end" : "start"}]`).waitFor();
    await page.locator(".part-index nav a").first().click();
    await page.waitForURL("**/components?category=cpu");
    await page.locator(".product-card").first().waitFor();
    await checkWidth();
    await page.locator(".product-card h2 a").first().click();
    await page.waitForURL("**/components/*");
    await checkWidth();
    await page.goto(origin + "/hardware");
    await page.locator(".reference-card").first().waitFor();
    await checkWidth();
    await page.goto(origin + "/builder");
    const offer = page.locator(".pc-offer-card").first();
    await offer.waitFor();
    assert.equal(await page.locator(".compatibility-rules[open]").count(), 0);
    await checkWidth();
    await offer.getByRole("button", { name: "Seç", exact: true }).click();
    await page.locator(".compatibility-rules[open] li").first().waitFor();
    await checkWidth();
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}
