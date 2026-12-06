import { expect, firstPage, launchApp, test } from "./fixtures.ts";

test("arranca en modo claro y el modo oscuro sobrevive al reinicio", async ({
  app,
  page,
  dataDir,
}) => {
  const html = page.locator("html");
  await expect(html).not.toHaveClass(/dark/);
  await page.getByRole("button", { name: "Modo oscuro" }).click();
  await expect(html).toHaveClass(/dark/);
  await expect(page.getByRole("button", { name: "Modo claro" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await app.close();

  const relaunched = await launchApp(dataDir);
  try {
    const again = await firstPage(relaunched);
    await expect(again.locator("html")).toHaveClass(/dark/);
    await again.getByRole("button", { name: "Modo claro" }).click();
    await expect(again.locator("html")).not.toHaveClass(/dark/);
  } finally {
    await relaunched.close();
  }
});
