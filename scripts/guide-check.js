// Checks the built guide (guide/index.html) the way it prints:
//   - every page fits its sheet (7 x 10 in inside the margins): fails on overflow
//   - warns when more than 15% of a content page is empty above the footer
//   - every picture loads
//   - --pdf: prints resources/robotics-guide.pdf (letter, background graphics OFF, as a
//     browser prints by default) and checks it has exactly one PDF page per guide page
// Run: node scripts/guide-check.js [--pdf] [--shots <dir>]   (port 8227)
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");
const puppeteer = require(path.join(__dirname, "node_modules", "puppeteer"));
const root = path.resolve(__dirname, "..");
const PORT = Number(process.env.GUIDE_PORT) || 8227;
const IN = 96;
const MAX_BLANK = 0.15;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wantPdf = process.argv.includes("--pdf");
const shotsAt = process.argv.indexOf("--shots");
const shotDir = shotsAt > 0 ? process.argv[shotsAt + 1] : null;

(async () => {
  const server = spawn("node", [path.join(root, "scripts", "serve.js"), String(PORT)], { cwd: path.join(root, "scripts"), stdio: "ignore" });
  await sleep(700);
  const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-gpu"] });
  let failures = 0;
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 7 * IN, height: 10 * IN });
    await page.emulateMediaType("print");
    await page.goto("http://127.0.0.1:" + PORT + "/guide/", { waitUntil: "networkidle0" });
    await page.evaluateHandle("document.fonts.ready");
    const rows = await page.evaluate(() => [...document.querySelectorAll(".page")].map((pg, i) => {
      const foot = pg.querySelector(".page-foot");
      const kids = [...pg.children].filter((k) => k !== foot);
      const top = pg.getBoundingClientRect().top;
      const bottom = kids.length ? Math.max(...kids.map((k) => k.getBoundingClientRect().bottom)) - top : 0;
      const gap = parseFloat(getComputedStyle(pg).rowGap) || 0;
      const needed = bottom + (foot ? gap + foot.getBoundingClientRect().height : 0);
      // anything inside that sticks out sideways
      const wide = [...pg.querySelectorAll("*")].some((el) => el.getBoundingClientRect().right > pg.getBoundingClientRect().right + 1);
      const todo = pg.querySelectorAll(".ref.todo").length;
      const broken = [...pg.querySelectorAll("img")].filter((im) => !im.complete || im.naturalWidth === 0).map((im) => im.getAttribute("src"));
      // a photo or screenshot drawn at another shape than its own is stretched (an SVG keeps its shape inside its box)
      const stretched = [...pg.querySelectorAll("img")].filter((im) => im.naturalWidth && !/\.svg$/.test(im.getAttribute("src")) && getComputedStyle(im).objectFit !== "contain" && !im.closest(".mtile")).filter((im) => {
        const r = im.getBoundingClientRect();
        return r.height > 0 && Math.abs((r.width / r.height) / (im.naturalWidth / im.naturalHeight) - 1) > 0.02;
      }).map((im) => im.getAttribute("src"));
      return { i, id: pg.id || (pg.classList.contains("blank") ? "(blank)" : "?"), kind: pg.classList.contains("blank") ? "blank" : pg.classList.contains("cover") ? "cover" : pg.classList.contains("toc") ? "toc" : "page",
        pno: foot ? foot.querySelector(".pno").textContent : "", needed, box: pg.clientHeight, wide, broken, stretched, todo, loose: pg.classList.contains("loose") };
    }));
    // the smallest label in each drawing, at the size it is printed (1 CSS px = 0.75 pt)
    const small = await page.evaluate(async () => {
      const out = [];
      for (const pg of document.querySelectorAll(".page")) {
        for (const im of pg.querySelectorAll('img[src$=".svg"]')) {
          const svg = await (await fetch(im.src)).text();
          const sizes = [...svg.matchAll(/font-size="([\d.]+)"/g)].map((m) => +m[1]);
          if (!sizes.length) continue;
          const vb = (svg.match(/viewBox="([^"]+)"/) || [, "0 0 100 100"])[1].split(/\s+/).map(Number);
          const box = im.getBoundingClientRect();
          const scale = Math.min(box.width / vb[2], box.height / vb[3]);
          const pt = Math.min(...sizes) * scale * 0.75;
          out.push({ page: pg.id, src: im.getAttribute("src"), pt });
        }
      }
      return out;
    });
    const MIN_PT = 7.5;
    for (const f of small) {
      if (f.pt < MIN_PT) { console.log("SMALL LABELS (" + f.pt.toFixed(1) + " pt) in " + f.src + " on " + f.page); failures++; }
    }
    for (const r of rows) {
      if (r.kind === "blank") continue;
      const over = r.needed - r.box;
      const blank = -over / r.box;
      let verdict = "fits, " + Math.round(blank * 100) + "% blank";
      if (over > 0.5) { verdict = "OVERFLOWS by " + (over / IN).toFixed(2) + " in"; failures++; }
      else if (r.kind === "page" && !r.loose && blank > MAX_BLANK) verdict = "too much blank: " + Math.round(blank * 100) + "% (warning)";
      if (r.wide) { verdict += ", SOMETHING STICKS OUT SIDEWAYS"; failures++; }
      if (r.todo) { verdict += ", " + r.todo + " UNRESOLVED REF(S)"; failures++; }
      if (r.stretched.length) { verdict += ", STRETCHED PICTURES: " + r.stretched.join(" "); failures++; }
      if (r.broken.length) { verdict += ", MISSING PICTURES: " + r.broken.join(" "); failures++; }
      console.log(String(r.i + 1).padStart(3) + "  " + (r.pno || "").padEnd(5) + " " + r.id.padEnd(28) + " " + verdict);
    }
    console.log(rows.length + " pages, " + rows.length / 2 + " sheets");

    if (shotDir) {
      fs.mkdirSync(shotDir, { recursive: true });
      const handles = await page.$$(".page");
      for (let i = 0; i < handles.length; i++) await handles[i].screenshot({ path: path.join(shotDir, "p" + String(i + 1).padStart(3, "0") + ".png") });
      console.log("page pictures in " + shotDir);
    }
    if (wantPdf) {
      const out = path.join(root, "resources", "robotics-guide.pdf");
      await page.pdf({ path: out, printBackground: false, preferCSSPageSize: true });
      const text = fs.readFileSync(out, "latin1");
      const count = (text.match(/\/Type\s*\/Page[^s]/g) || []).length;
      console.log("PDF: " + path.relative(root, out) + ", " + count + " pages" + (count === rows.length ? "" : " - EXPECTED " + rows.length));
      if (count !== rows.length) failures++;
    }
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(failures ? failures + " PROBLEM(S)" : "guide ok");
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
