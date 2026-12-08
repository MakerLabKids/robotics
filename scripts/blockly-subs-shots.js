// Screenshots and real console lines for two printable sheets:
//   Using subroutines in Blockly (mecanum/blockly-subroutines.html, scripts/blockly-subs.py)
//   Square IF, step by step       (mecanum/square-if.html, scripts/square-if.py)
// Each scene is a small program (or a part of the page): its picture goes to
// img/<scene>.png; scenes with run: true also run on the simulator (fastest speed, map and
// random choices pinned) and what the console said goes to scripts/blockly-subs-console.json,
// so the console lines printed on the sheets are real.
// Run: node scripts/blockly-subs-shots.js [scene...], then python3 scripts/blockly-subs.py
// and python3 scripts/square-if.py
const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");
const puppeteer = require(path.join(__dirname, "node_modules", "puppeteer"));
const root = path.resolve(__dirname, "..");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const only = process.argv.slice(2);
const CONSOLE_FILE = path.join(__dirname, "blockly-subs-console.json");

(async () => {
  const server = spawn("node", [path.join(__dirname, "serve.js"), "8212"], { cwd: __dirname, stdio: "ignore" });
  await sleep(700);
  const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-gpu"] });
  const page = await browser.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(String(e)));
  page.on("dialog", (d) => d.dismiss());
  await page.evaluateOnNewDocument(() => { try { localStorage.clear(); } catch (e) { /* fresh */ } });
  await page.setViewport({ width: 1400, height: 1000, deviceScaleFactor: 2 });
  await page.goto("http://127.0.0.1:8212/mecanum/blocks", { waitUntil: "load" });
  await sleep(1500);
  await page.addStyleTag({ content: ".blocklyMainBackground { fill: #fff !important; } .blocklyScrollbarHorizontal, .blocklyScrollbarVertical, .blocklyZoom, .blocklyTrash { display: none !important; }" });
  const names = await page.evaluate(() => {
    let ids = {};
    window.__subsReset = () => { ids = {}; };
    const v = (name) => { ids[name] = ids[name] || "subs_" + name.replace(/ /g, "_"); return ids[name]; };
    const num = (n) => ({ shadow: { type: "math_number", fields: { NUM: n } } });
    const txt = (t) => ({ shadow: { type: "text", fields: { TEXT: t } } });
    const realNum = (n) => ({ type: "math_number", fields: { NUM: n } });
    const get = (name) => ({ type: "variables_get", fields: { VAR: { id: v(name) } } });
    const chain = (list) => { for (let i = list.length - 2; i >= 0; i--) list[i].next = { block: list[i + 1] }; return list[0]; };
    const start = (blocks) => ({ type: "robot_start", x: 60, y: 20, next: blocks.length ? { block: chain(blocks) } : undefined });
    const drive = (mm) => ({ type: "robot_drive", fields: { DIRECTION: "0" }, inputs: { DISTANCE: num(mm) } });
    const driveVar = (name) => ({ type: "robot_drive", fields: { DIRECTION: "0" }, inputs: { DISTANCE: Object.assign(num(100), { block: get(name) }) } });
    const turn = (deg) => ({ type: "robot_turn", fields: { DIRECTION: "1" }, inputs: { ANGLE: num(deg) } });
    const repeat = (n, blocks) => ({ type: "controls_repeat_ext", inputs: { TIMES: num(n), DO: blocks.length ? { block: chain(blocks) } : undefined } });
    const set = (name, value) => ({ type: "variables_set", fields: { VAR: { id: v(name) } }, inputs: { VALUE: { block: value } } });
    const sayText = (t) => ({ type: "text_print", inputs: { TEXT: txt(t) } });
    const say = (value) => ({ type: "text_print", inputs: { TEXT: Object.assign(txt(""), { block: value }) } });
    const join = (items) => { const b = { type: "text_join", extraState: { itemCount: items.length }, inputs: {} }; items.forEach((it, i) => { b.inputs["ADD" + i] = { block: it }; }); return b; };
    const text = (t) => ({ type: "text", fields: { TEXT: t } });
    const closer = (mm) => ({ type: "robot_sees_closer", fields: { SENSOR: "sonar" }, inputs: { DISTANCE: num(mm) } });
    const ifElse = (cond, yes, no) => ({ type: "controls_if", extraState: no ? { hasElse: true } : undefined, inputs: Object.assign({ IF0: { block: cond }, DO0: yes.length ? { block: chain(yes) } : undefined }, no ? { ELSE: no.length ? { block: chain(no) } : undefined } : {}) });
    const call = (name, params, args) => { const b = { type: "procedures_callnoreturn", extraState: { name: name, params: params }, inputs: {} }; (args || []).forEach((a, i) => { b.inputs["ARG" + i] = { block: a }; }); return b; };
    const ask = (name, params, args) => Object.assign(call(name, params, args), { type: "procedures_callreturn" });
    const def = (name, params, body, x, y, extra) => Object.assign({ type: "procedures_defnoreturn", x: x, y: y, fields: { NAME: name }, extraState: params.length ? { params: params.map((p) => ({ name: p, id: v(p) })) } : undefined, inputs: body.length ? { STACK: { block: chain(body) } } : {} }, extra || {});
    const state = (tops) => ({ blocks: { languageVersion: 0, blocks: tops }, variables: Object.keys(ids).map((name) => ({ name: name, id: ids[name] })) });
    const ready = (name) => { const item = readyMadeSubroutineLibrary().subroutines.filter((s) => s.name === name)[0]; return item; };
    const readyDef = (name, x, y) => { const d = JSON.parse(JSON.stringify(ready(name).definition)); d.x = x; d.y = y; return d; };
    const squareBody = [repeat(4, [drive(300), turn(90)])];
    const scenes = {};

    // ---- Using subroutines, page 1: your own
    scenes["subs-jobs"] = { state: () => state([start([call("square", []), turn(45), call("square", [])]), def("square", [], squareBody, 330, 20)]), keep: true };
    scenes["subs-new"] = { state: () => state([def("my move", [], [], 60, 20)]) };
    scenes["subs-named"] = { state: () => state([def("square", [], squareBody, 60, 20)]) };
    scenes["subs-call"] = { state: () => state([start([call("square", [])])]) };
    scenes["subs-twice"] = { map: "square", state: () => state([start([call("square", []), turn(180), call("square", [])]), def("square", [], squareBody, 330, 20)]), keep: true, run: true };
    scenes["subs-gear"] = { state: () => state([def("square", ["size"], squareBody, 60, 20)]), mutator: true };
    scenes["subs-input"] = { state: () => state([def("square", ["size"], [repeat(4, [driveVar("size"), turn(90)])], 60, 20)]) };
    scenes["subs-numbers"] = { map: "square", state: () => state([start([call("square", ["size"], [realNum(200)]), call("square", ["size"], [realNum(500)])]),
      def("square", ["size"], [repeat(4, [driveVar("size"), turn(90)])], 330, 20)]), keep: true, run: true };
    scenes["subs-return"] = { map: "wall", state: () => state([start([say(join([text("the wall is "), ask("wall distance", [])])), call("creep to wall", ["stop at", "power"], [realNum(150), realNum(45)]), say(join([text("now it is "), ask("wall distance", [])]))]),
      readyDef("wall distance", 470, 20), readyDef("creep to wall", 470, 330)]), run: true, crop: "start", fold: ["wall distance", "creep to wall"] };
    scenes["subs-folded"] = { state: () => state([start([call("square", ["size"], [realNum(300)])]), def("square", ["size"], [repeat(4, [driveVar("size"), turn(90)])], 60, 110, { collapsed: true })]), keep: true };
    // ---- page 2: ready-made
    scenes["subs-flyout"] = { flyout: true };
    scenes["subs-dropped"] = { state: () => state([readyDef("creep to wall", 60, 20)]), keep: true };
    scenes["subs-wall"] = { map: "wall", state: () => state([start([call("creep to wall", ["stop at", "power"], [realNum(100), realNum(45)])]), readyDef("creep to wall", 60, 120)]), run: true, crop: "start", fold: ["creep to wall"] };
    scenes["subs-helpers"] = { state: () => state([readyDef("find gap by sweeping", 60, 20), readyDef("wall distance", 760, 20), readyDef("gap width", 760, 330)]), fold: ["find gap by sweeping", "wall distance", "gap width"] };
    scenes["subs-gap"] = { map: "gap", state: () => state([start([call("find gap by sweeping", ["side", "wall", "need", "step"], [realNum(1), realNum(635), realNum(300), realNum(5)]), drive(1200)]),
      readyDef("find gap by sweeping", 60, 160), readyDef("wall distance", 900, 160), readyDef("gap width", 900, 460)]), run: true, crop: "start", random: 0.9, fold: ["find gap by sweeping", "wall distance", "gap width"] };
    scenes["subs-light"] = { map: "light", state: () => state([start([repeat(12, [call("face the light", []), drive(150)])]), readyDef("face the light", 60, 200)]), run: true, crop: "start", random: 0.1, fold: ["face the light"] };

    // ---- Square IF, step by step
    const squareIf = () => listLiveExamplePrograms().filter((e) => e.name === "Square IF")[0].state;
    scenes["sqif-program"] = { state: () => JSON.parse(JSON.stringify(squareIf())) };
    scenes["sqif-repeat"] = { state: () => state([repeat(4, [])]) };
    scenes["sqif-if"] = { state: () => state([ifElse(closer(250), [], [])]) };
    scenes["sqif-blocked"] = { state: () => state([sayText("blocked: no forward")]) };
    scenes["sqif-clear"] = { state: () => state([sayText("clear: forward"), drive(200)]) };
    scenes["sqif-turn"] = { state: () => state([turn(90)]) };
    scenes["sqif-corner"] = { map: "square", state: () => JSON.parse(JSON.stringify(squareIf())), startAt: [650, 650], run: true, noBlocks: true };
    scenes["sqif-open"] = { map: "square", state: () => JSON.parse(JSON.stringify(squareIf())), startAt: [0, 0], run: true, noBlocks: true };
    window.__subsScenes = scenes;
    return Object.keys(scenes);
  });

  // hide the simulator and console for block pictures (more room), show them again for runs
  const sidePanel = async (hide) => {
    const hidden = await page.evaluate(() => !!editorSettings.sidePanelHidden);
    if (hidden !== hide) { await page.click("#sidePanelToggleButton"); await sleep(400); }
  };
  const consoleText = fs.existsSync(CONSOLE_FILE) ? JSON.parse(fs.readFileSync(CONSOLE_FILE, "utf8")) : {};
  for (const name of names) {
    if (only.length && !only.includes(name)) continue;
    if (name === "subs-flyout") {
      // the bottom of the Subroutines category: the ready-made ones, folded, under their groups
      await sidePanel(true);
      await page.evaluate(() => { addProgram("empty", { blocks: { languageVersion: 0, blocks: [] } }); });
      await page.evaluate(() => {
        const toolbox = blockWorkspace.getToolbox();
        toolbox.setSelectedItem(toolbox.getToolboxItems().filter((i) => i.getName && i.getName() === "Subroutines")[0]);
      });
      await sleep(500);
      await page.evaluate(() => {
        const flyoutTop = document.querySelector(".blocklyFlyout").getBoundingClientRect().top;
        const heading = document.querySelector(".ready-made-heading").getBoundingClientRect().top;
        blockWorkspace.getToolbox().getFlyout().getWorkspace().scrollbar.setY(heading - flyoutTop - 20);
      });
      await sleep(400);
      const clip = await page.evaluate(() => {
        const box = document.querySelector(".blocklyFlyout").getBoundingClientRect();
        const heading = document.querySelector(".ready-made-heading").getBoundingClientRect();
        return { x: Math.floor(box.left), y: Math.floor(Math.max(box.top, heading.top - 10)), width: Math.ceil(Math.min(box.width, 460)), height: 532 };
      });
      await page.screenshot({ path: path.join(root, "img", name + ".png"), clip });
      await page.evaluate(() => { blockWorkspace.getToolbox().clearSelection(); });
      console.log(name, clip.width + "x" + clip.height);
      continue;
    }
    const scene = await page.evaluate((name) => {
      Blockly.DropDownDiv.hideWithoutAnimation();
      window.__subsReset();
      const s = window.__subsScenes[name];
      addProgram(name, s.state());
      blockWorkspace.setScale(1);
      if (s.fold) blockWorkspace.getTopBlocks(false).forEach((b) => { if (s.fold.includes(b.getFieldValue && b.getFieldValue("NAME"))) b.setCollapsed(true); });
      if (!s.keep) blockWorkspace.cleanUp();
      blockWorkspace.getTopBlocks(false).forEach((t) => t.moveBy(40, 0));
      blockWorkspace.scroll(0, 0);
      if (s.mutator) { const b = blockWorkspace.getTopBlocks(false)[0]; b.getIcon(Blockly.icons.IconType.MUTATOR).setBubbleVisible(true); }
      if (s.comment) {
        const b = blockWorkspace.getTopBlocks(false).filter((t) => t.getFieldValue && t.getFieldValue("NAME") === s.comment)[0];
        const icon = b.getIcon(Blockly.icons.IconType.COMMENT);
        icon.setBubbleVisible(true);
        const at = b.getRelativeToSurfaceXY();
        if (icon.setBubbleLocation) icon.setBubbleLocation(new Blockly.utils.Coordinate(at.x + b.getHeightWidth().width + 30, at.y + 60));
      }
      return { run: !!s.run, map: s.map || null, crop: s.crop || null, mat: !!s.mat, noBlocks: !!s.noBlocks, startAt: s.startAt || null, random: s.random === undefined ? 0.5 : s.random };
    }, name);
    await sidePanel(true);
    await sleep(700);
    if (!scene.noBlocks) {
      const box = await page.evaluate((crop) => {
        let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
        const add = (r) => { if (!r || r.width < 2 || r.height < 2) return; left = Math.min(left, r.left); top = Math.min(top, r.top); right = Math.max(right, r.right); bottom = Math.max(bottom, r.bottom); };
        blockWorkspace.getTopBlocks(false).forEach((b) => {
          if (crop === "start" && b.type !== "robot_start") return;
          if (crop && crop !== "start" && b.type !== "robot_start" && b.getFieldValue("NAME") !== crop) return;
          add(b.getSvgRoot().getBoundingClientRect());
        });
        document.querySelectorAll(".blocklyBubbleCanvas > g").forEach((g) => add(g.getBoundingClientRect()));
        return { x: Math.floor(left - 6), y: Math.floor(top - 6), width: Math.ceil(right - left + 12), height: Math.ceil(bottom - top + 12) };
      }, scene.crop);
      await page.screenshot({ path: path.join(root, "img", name + ".png"), clip: box, captureBeyondViewport: false });
      console.log(name, box.width + "x" + box.height);
    }
    if (scene.run) {
      await sidePanel(false);
      await page.evaluate((scene) => {
        chooseSimulatorMap(scene.map);
        if (scene.startAt) { editorSettings.simulatorStartRightMm = scene.startAt[0]; editorSettings.simulatorStartForwardMm = scene.startAt[1]; resetSimulatorWorld(true); }
        const speed = document.getElementById("simulatorSpeedSelect"); speed.value = "60"; speed.dispatchEvent(new Event("change"));
        clearConsoleLines();
        mapTestDraws = new Array(500).fill(scene.random);
        document.getElementById("runButton").click();
      }, scene);
      const started = Date.now();
      while (Date.now() - started < 60000) { await sleep(200); if (await page.evaluate(() => activeRun === null)) break; }
      if (await page.evaluate(() => activeRun !== null)) await page.evaluate(() => document.getElementById("stopButton").click());
      await sleep(400);
      consoleText[name] = await page.evaluate(() => Array.from(document.getElementById("consoleLines").children).map((l) => [l.className.replace("console-line-", ""), l.textContent]));
      console.log("  console:", JSON.stringify(consoleText[name]).slice(0, 300));
      if (scene.mat) {
        const clip = await page.evaluate(() => { const r = document.getElementById("simulatorCanvas").getBoundingClientRect(); return { x: Math.floor(r.left), y: Math.floor(r.top), width: Math.ceil(r.width), height: Math.ceil(r.height) }; });
        await page.screenshot({ path: path.join(root, "img", name + ".png"), clip });
        console.log(name, "mat", clip.width + "x" + clip.height);
      }
    }
  }
  fs.writeFileSync(CONSOLE_FILE, JSON.stringify(consoleText, null, 1) + "\n");
  console.log("errors:", JSON.stringify(errors));
  await browser.close();
  server.kill();
})().catch((e) => { console.error(e); process.exit(1); });
