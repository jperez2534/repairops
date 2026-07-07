import { test, expect } from "@playwright/test";

test.describe("RepairOps E2E", () => {
  test("home page loads", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "RepairOps" })).toBeVisible();
  });

  test("tenant intake form renders", async ({ page }) => {
    await page.goto("/request-maintenance/sunbelt-pm");
    await expect(page.getByRole("heading", { name: "Request Maintenance" })).toBeVisible();
    await expect(page.getByLabel("Full Name")).toBeVisible();
    await expect(page.getByLabel("Describe the problem")).toBeVisible();
  });

  test("health endpoint returns ok", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.status).toBe("ok");
  });
});
