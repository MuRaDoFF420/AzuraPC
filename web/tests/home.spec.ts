import { expect, test } from "@playwright/test";

test("Azərbaycan dilində dürüst başlanğıc səhifəsi", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("lang", "az");
  await expect(page).toHaveTitle("AzuraPC — Kompüterini düşün, özünə uyğun qur");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Öz PC-niözün qur.");
  await expect(page.getByRole("banner")).toBeVisible();
  await expect(page.getByRole("main")).toBeVisible();
  await expect(page.getByRole("contentinfo")).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "PC yığmağa başla" }).first()).toHaveAttribute("href", "/builder");
  await expect(page.getByRole("navigation", { name: "Komponent kateqoriyaları" }).getByRole("link")).toHaveCount(9);
  await expect(page.locator("#builder-status")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(errors).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath("home.png"), fullPage: true });
});

test("Klaviatura keçidi və azaldılmış hərəkət", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Əsas məzmuna keç" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await expect(skip).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await expect(page.locator(".studio-poster")).toBeVisible();
  await expect(page.locator(".story canvas")).toHaveCount(1);
  await expect(page.getByRole("main").getByRole("link", { name: "PC yığmağa başla" }).first()).not.toBeFocused();
});
