// The app icons (manifest.webmanifest): the stylized robot (img/mecanumbot-3q.svg) on white,
// inside the middle 70% so a round or squircle mask does not cut it. Run: node scripts/app-icons.js
const path = require("path");
const fs = require("fs");
const puppeteer = require(path.join(__dirname, "node_modules", "puppeteer"));
const root = path.resolve(__dirname, "..");
(async () => {
  const svg = fs.readFileSync(path.join(root, "img", "mecanumbot-3q.svg"), "utf8");
  const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-gpu"] });
  const page = await browser.newPage();
  for (const size of [192, 512]) {
    await page.setViewport({ width: size, height: size });
    await page.setContent("<html><body style='margin:0;width:" + size + "px;height:" + size + "px;background:#fff;display:flex;align-items:center;justify-content:center'>" +
      "<img style='width:66%;height:66%;object-fit:contain' src='data:image/svg+xml;base64," + Buffer.from(svg).toString("base64") + "'></body></html>");
    await new Promise((r) => setTimeout(r, 200));
    await page.screenshot({ path: path.join(root, "img", "app", "icon-" + size + ".png") });
  }
  await browser.close();
})();
