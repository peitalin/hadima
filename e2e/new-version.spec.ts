import {
  expect,
  test,
  type Page,
  type Route,
  type TestInfo,
} from "@playwright/test";

test(
  "An open window offers a reload when the server has a newer version",
  offersNewVersion,
);

async function offersNewVersion(
  { page }: { page: Page },
  info: TestInfo,
): Promise<void> {
  const notice = page.locator("[data-sonner-toast] [data-button]");
  // Only the version check asks for "/"; the page itself is at /decks.
  await page.route("**/", newerPage);
  await page.goto("/decks");
  await expect(page.locator("#main")).toBeVisible();
  await page.evaluate(focusWindow);
  await expect(notice).toBeVisible();
  await page.screenshot({
    path: info.outputPath("new-version.png"),
    animations: "disabled",
  });

  await page.unroute("**/", newerPage);
  await Promise.all([page.waitForEvent("load"), notice.click()]);
  await expect(page.locator("#main")).toBeVisible();
  const check = page.waitForResponse("**/");
  await page.evaluate(focusWindow);
  await (await check).finished();
  await expect(notice).toHaveCount(0);
}
async function newerPage(route: Route): Promise<void> {
  await route.fulfill({
    contentType: "text/html",
    body: '<!doctype html><script type="module" src="/assets/index-newer.js"></script>',
  });
}
function focusWindow(): void {
  window.dispatchEvent(new Event("focus"));
}
