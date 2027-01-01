import { test, expect, type Page, type TestInfo } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import lessons from "../src/client/food-hygiene-lessons.json" with { type: "json" };

test(
  "The lesson pages open from the sidebar, keep their answers, and lead back to the app",
  lessonPages,
);

async function lessonPages(
  { page }: { page: Page },
  info: TestInfo,
): Promise<void> {
  // Other tests change the language, and this heading is the same in each.
  const heading = page.locator(".lesson-pages h2");
  await page.goto("/study");
  await page.locator('.sidebar-nav [data-action="lessons"]').click();
  await expect(page).toHaveURL(/\/lessons$/);
  await expect(heading).toContainText("食品衛生責任者");
  const links = page.locator(".lesson-pages a");
  await expect(links).toHaveCount(lessons.length);
  const audit = await new AxeBuilder({ page }).include("main").analyze();
  expect(audit.violations).toEqual([]);
  await page.screenshot({ path: info.outputPath("lessons.png") });

  // A practice test keeps its answers after a reload.
  await links.first().click();
  await expect(page).toHaveURL(/\/lessons\/food-hygiene\/lesson-1(\.html)?$/);
  await expect(page.locator("h1")).toContainText("Lesson 1");
  await page.locator("#q1 button.opt").first().click();
  await expect(page.locator("#stat")).toContainText("Answered 1 of 10");
  await page.reload();
  await expect(page.locator("#stat")).toContainText("Answered 1 of 10");

  // The pages link to each other and back to the list.
  await page.locator(".series a", { hasText: "Lesson 7" }).click();
  await expect(page.locator("h1")).toContainText("Lesson 7");
  await expect(page.locator("#quiz .q")).toHaveCount(10);
  await page.locator("a.home").click();
  await expect(heading).toContainText("食品衛生責任者");

  // Every page of the list exists, and none needs another site for its links.
  for (const lesson of lessons) {
    await page.goto(lesson.href);
    await expect(page.locator("h1")).toContainText(`Lesson ${lesson.number}`);
    await expect(page.locator('a[href*="claude.ai"]')).toHaveCount(0);
  }

  // The pages follow the theme of the app, not the one of the device.
  await page.evaluate(useDarkTheme);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  // An address that does not exist opens the list. A phone shows it too.
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/lessons/food-hygiene/lesson-99");
  await expect(page).toHaveURL(/\/lessons$/);
  await expect(links).toHaveCount(lessons.length);
  const wide = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(wide).toBe(false);
  await page.screenshot({ path: info.outputPath("lessons-phone.png") });
}
function useDarkTheme(): void {
  localStorage.setItem("hadimar-appearance-v1", JSON.stringify("dark"));
}
