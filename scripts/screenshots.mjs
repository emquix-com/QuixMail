import { chromium } from "playwright-core";
import { mkdir } from "node:fs/promises";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox"],
});
try {
  await mkdir("docs/previews", { recursive: true });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1080 },
    deviceScaleFactor: 1,
  });
  for (const [name, file] of [
    ["setup", "01-setup"],
    ["credentials", "02-api-access"],
    ["dashboard", "03-dashboard"],
    ["logs", "04-logs"],
  ]) {
    await page.goto(`http://127.0.0.1:4173/?page=${name}`);
    await page.getByText("Native EmDash Block Kit", { exact: false }).waitFor();
    const directory =
      name === "credentials" || name === "logs"
        ? "docs/previews"
        : "screenshots";
    await page.screenshot({ path: `${directory}/${file}.jpg`, quality: 70 });
  }
} finally {
  await browser.close();
}
