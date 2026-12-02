/**
 * The plan picker (OWN-2) on the development-only /design/marketing page: accessible in both themes,
 * and the Premium price and saving follow the term (every plan renews until cancelled).
 */
import { expect, test } from "@playwright/test";

import { audit } from "../support/axe";

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme });

    test("the plan cards pass axe", async ({ page }) => {
      await page.goto("/design/marketing");
      await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
      await expect(page.getByText("Most popular")).toBeVisible();
      await audit(page, `${colorScheme} pricing`);
    });
  });
}

test("Premium's price and saving follow the term, and every plan renews by itself", async ({
  page,
}) => {
  await page.goto("/design/marketing");
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
  await expect(page.getByText("£19.90")).toBeVisible();
  await expect(page.getByText("£199.90")).toBeVisible();
  await expect(page.getByText("Save 44%")).toBeVisible();
  await expect(page.getByText(/Every plan renews automatically until you cancel/)).toBeVisible();
  await page.getByRole("radio", { name: "3 years" }).click();
  await expect(page.getByText("£549.90")).toBeVisible();
  await expect(page.getByText("Save 48%")).toBeVisible();
  await page.getByRole("radio", { name: "Monthly" }).click();
  await expect(page.getByText("£29.90")).toBeVisible();
  await expect(page.getByRole("radio", { name: /Pay once/ })).toHaveCount(0);
});
