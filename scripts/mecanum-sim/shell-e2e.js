// End-to-end: the robot shell (robot.html + robot-host.js + robot-client.js).
// One connection, made on one page, must survive going from page to page: Sticks -> Blockly
// -> Tune -> Programming with IR Remote -> Sticks, over a serial port and over Bluetooth LE,
// with programming.ino in simavr answering. The fake port and the fake Bluetooth device live
// in the shell's window (as the real ones would) and count how often they are asked for,
// opened and closed, and how many listeners pages leave on them.
// Run: node scripts/mecanum-sim/shell-e2e.js
const { spawn, execSync } = require('child_process');
const os = require('os');
const path = require('path');
const fs = require('fs');
const puppeteer = require('puppeteer');

const SKETCH = 'programming';
const PORT = 8290;
const root = path.resolve(__dirname, '..', '..');
const build = path.join(root, 'temp', 'mecanum-sim', 'shell-e2e');
const simBinary = path.join(build, 'uno-sim');
const sketchCopy = path.join(build, SKETCH);
const elf = path.join(build, 'out', SKETCH + '.ino.elf');

function buildEverything() {
  fs.mkdirSync(sketchCopy, { recursive: true });
  execSync(`gcc -O2 -o "${simBinary}" "${path.join(__dirname, 'uno-sim.c')}" -lsimavr -lelf -lm`, { stdio: 'inherit' });
  fs.copyFileSync(path.join(root, SKETCH, SKETCH + '.ino'), path.join(sketchCopy, SKETCH + '.ino'));
  execSync(`"${path.join(os.homedir(), '.local', 'bin', 'arduino-cli')}" compile --fqbn arduino:avr:uno --output-dir "${path.join(build, 'out')}" "${sketchCopy}"`, { stdio: 'ignore' });
}
const failures = [];
function check(condition, message) {
  console.log((condition ? 'ok   ' : 'FAIL ') + message);
  if (!condition) failures.push(message);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Runs in every frame before its scripts; only the shell's window gets the fakes (the pages
// in the frame get the client's stand-ins, which must lead back here).
function installFakes() {
  if (window !== window.top) return;
  const fake = window.fake = {
    serialRequests: 0, serialOpens: 0, serialCloses: 0, serialSent: [], controller: null, portOpen: false,
    bleRequests: 0, bleConnects: 0, bleDisconnects: 0, bleSent: [], mode: 'serial'
  };
  function makeTarget(obj) {
    obj.listeners = {};
    obj.addEventListener = (type, fn) => { (obj.listeners[type] = obj.listeners[type] || []).push(fn); };
    obj.removeEventListener = (type, fn) => { obj.listeners[type] = (obj.listeners[type] || []).filter((f) => f !== fn); };
    obj.fire = (type, event) => (obj.listeners[type] || []).slice().forEach((fn) => fn(event));
    obj.count = (type) => (obj.listeners[type] || []).length;
    return obj;
  }
  const port = makeTarget({
    readable: null, writable: null,
    getInfo: () => ({ usbVendorId: 0x2341, usbProductId: 0x0043 }),
    open: async () => {
      if (fake.portOpen) throw new DOMException('The port is already open.', 'InvalidStateError');
      fake.serialOpens++;
      fake.portOpen = true;
      port.readable = new ReadableStream({ start: (c) => { fake.controller = c; } });
      port.writable = new WritableStream({ write: (chunk) => { fake.serialSent.push(new TextDecoder().decode(chunk)); return window.simWrite(Array.from(chunk)); } });
    },
    close: async () => { fake.serialCloses++; fake.portOpen = false; port.readable = null; port.writable = null; if (window.fakeEvent) window.fakeEvent('serial-close'); }
  });
  fake.port = port;
  Object.defineProperty(navigator, 'serial', { configurable: true, value: { requestPort: async () => { fake.serialRequests++; return port; }, getPorts: async () => [port], addEventListener() {}, removeEventListener() {} } });

  const rx = makeTarget({ uuid: '0000ffe1-0000-1000-8000-00805f9b34fb', properties: { notify: true, write: true, writeWithoutResponse: true }, value: null,
    startNotifications: async () => rx, stopNotifications: async () => rx,
    writeValue: async (b) => { fake.bleSent.push(new TextDecoder().decode(b)); return window.simWrite(Array.from(new Uint8Array(b.buffer || b, b.byteOffset || 0, b.byteLength))); } });
  rx.writeValueWithoutResponse = rx.writeValue;
  rx.writeValueWithResponse = rx.writeValue;
  const device = makeTarget({ name: 'Pixel', id: 'pixel-1' });
  const server = { connected: false, device,
    getPrimaryService: async () => ({ uuid: '0000ffe0-0000-1000-8000-00805f9b34fb', getCharacteristics: async () => [rx], getCharacteristic: async () => rx }),
    disconnect: () => { if (server.connected) { server.connected = false; fake.bleDisconnects++; device.fire('gattserverdisconnected', { type: 'gattserverdisconnected', target: device }); } } };
  device.gatt = { get connected() { return server.connected; }, connect: async () => { if (!server.connected) { fake.bleConnects++; } server.connected = true; return server; }, disconnect: () => server.disconnect() };
  fake.device = device;
  fake.rx = rx;
  Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: { requestDevice: async () => { fake.bleRequests++; return device; }, getAvailability: async () => true } });
  // bytes from the robot: to whichever link is open
  fake.push = (bytes) => {
    const data = new Uint8Array(bytes);
    if (fake.mode === 'serial' && fake.portOpen && fake.controller) fake.controller.enqueue(data);
    if (fake.mode === 'ble' && server.connected) {
      for (let i = 0; i < data.length; i += 20) {
        rx.value = new DataView(data.slice(i, i + 20).buffer);
        rx.fire('characteristicvaluechanged', { type: 'characteristicvaluechanged', target: rx });
      }
    }
  };
}

(async () => {
  buildEverything();
  const server = spawn('node', [path.join(root, 'scripts', 'serve.js'), String(PORT)], { cwd: path.join(root, 'scripts'), stdio: 'ignore' });
  const sim = spawn(simBinary, [elf, 'live']);
  let simLog = '';
  await sleep(800);
  // a browser that does not say it is driven by a test, so a page opened on its own moves into the shell
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--disable-blink-features=AutomationControlled'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 900, height: 800 });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  page.on('dialog', (dialog) => dialog.accept());
  await page.evaluateOnNewDocument(installFakes);
  await page.exposeFunction('simWrite', (bytes) => sim.stdin.write(Buffer.from(bytes)));
  const events = [];
  await page.exposeFunction('fakeEvent', (name) => { events.push(name); });
  sim.stdout.on('data', (chunk) => {
    simLog += chunk.toString();
    page.evaluate((bytes) => window.fake && window.fake.push(bytes), [...chunk]).catch(() => {});
  });
  const control = (text) => sim.stdin.write('\x01' + text + '\n');
  const pwm = async () => {
    const before = simLog.length;
    control('pwm');
    for (let i = 0; i < 40; i++) {
      await sleep(25);
      const match = /\[pwm (\d+) (\d+) (\d+) (\d+)\]/.exec(simLog.slice(before));
      if (match) return match.slice(1).map(Number);
    }
    return null;
  };
  const moving = (duties) => !!duties && duties.some((d) => d > 0);
  const fake = (expr) => page.evaluate('(' + expr + ')');
  const pageFrame = () => page.frames().find((f) => f !== page.mainFrame());
  const inPage = async (fn, ...args) => { const f = pageFrame(); return f ? f.evaluate(fn, ...args) : undefined; };
  const waitFor = async (fn, label, timeoutMs = 10000) => {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      try { if (await fn()) return true; } catch (error) { /* frame changing */ }
      await sleep(80);
    }
    check(false, 'timed out waiting for ' + label);
    return false;
  };
  const framePath = () => inPage(() => location.pathname);
  // go to another page the way a kid does: tap its link in the page's own menu
  const tapLink = async (href, lands = href) => {
    const f = pageFrame();
    await f.evaluate((h) => {
      const a = [...document.querySelectorAll('a[href]')].find((el) => el.getAttribute('href') === h);
      if (!a) throw new Error('no link to ' + h);
      a.click();
    }, href);
    await waitFor(async () => (await framePath()) === lands && (await inPage(() => document.readyState)) === 'complete', 'the frame to show ' + lands);
    await sleep(400);
  };

  control('reboot');
  await sleep(3000);
  check(/programming v\d+\.\d+\.\d+/.test(simLog), 'robot booted (programming.ino)');

  // ---- A robot page opened on its own moves into the shell ----
  await page.goto(`http://127.0.0.1:${PORT}/sticks`, { waitUntil: 'load' });
  await waitFor(async () => pageFrame() && (await framePath()) === '/sticks', 'Sticks in the shell');
  check(new URL(page.url()).pathname === '/robot' && new URL(page.url()).hash === '#/sticks', 'Sticks opened on its own is now /robot#/sticks: ' + page.url());
  check(await page.evaluate(() => document.title) === await inPage(() => document.title), 'the shell takes the page\'s title: ' + await page.evaluate(() => document.title));
  check(await inPage(() => Boolean(window.mlkShell) && window.mlkShell.kind() === ''), 'Sticks knows it is in the shell, nothing connected yet');

  // ---- Serial: connect on Sticks ----
  await pageFrame().click('#connectUsbButton');
  await waitFor(() => inPage(() => Boolean(link) && link.kind === 'usb'), 'Sticks connected over serial');
  check(await fake('fake.serialRequests') === 1 && await fake('fake.serialOpens') === 1, 'one port asked for and opened, by the shell\'s window');
  await sleep(3000);   // Sticks asks for the robot's numbers after 2.5 s
  check((await fake('fake.serialSent')).length > 0, 'Sticks talks to the robot through the shell: ' + JSON.stringify((await fake('fake.serialSent')).slice(0, 3)));
  const heardBefore = simLog.length;
  await inPage(() => send('v300,0,0;'));
  await sleep(500);
  check(moving(await pwm()), 'a drive command from Sticks reaches the robot: the wheels turn');
  await inPage(() => send('xx'));
  await sleep(300);
  check(!moving(await pwm()), 'stop from Sticks: the wheels stop');
  check(simLog.length > heardBefore, 'the robot answered');

  // ---- to Blockly: still connected, no list, no second open ----
  await tapLink('/blocks');
  check(new URL(page.url()).hash === '#/blocks', 'the address follows the page: ' + page.url());
  await waitFor(() => inPage(() => robotLink.isConnected && robotLink.kind === 'serial'), 'Blockly connected without asking');
  check(await fake('fake.serialRequests') === 1 && await fake('fake.serialOpens') === 1 && await fake('fake.serialCloses') === 0,
    'Blockly: the same port, never asked for or opened again, never closed');
  const heard = () => inPage(() => { window.heardLines = window.heardLines || []; if (!window.heardHook) { window.heardHook = true; robotLink.lineListeners.push((line) => window.heardLines.push(line)); } return window.heardLines; });
  await heard();
  await inPage(() => sendToRobot('?'));
  check(await waitFor(async () => (await heard()).some((line) => /^ready/.test(line)), 'Blockly hears the robot answer ?', 6000), 'Blockly hears the robot\'s lines through the shell (its answer to ?)');
  await inPage(() => sendToRobot('m0,200,0;'));
  await sleep(400);
  check(moving(await pwm()), 'a move sent from Blockly drives the robot');
  await inPage(() => sendStopToRobot());
  await sleep(500);

  // ---- to Tune: reads the robot's numbers over the same link ----
  await tapLink('/tune');
  await waitFor(() => inPage(() => Boolean(link) && robot.numbers !== null), 'Tune connected and read the robot\'s numbers', 15000);
  check(await inPage(() => Math.abs(robot.numbers[6] - 0.612) < 0.002), 'Tune read the turn number from the robot: ' + await inPage(() => robot.numbers && robot.numbers[6]));
  check(await fake('fake.serialOpens') === 1 && await fake('fake.serialCloses') === 0, 'Tune: still the first open, never closed');
  await pageFrame().evaluate(() => document.getElementById('turnOnceButton').click());
  await sleep(600);
  check(moving(await pwm()), 'Tune\'s One turn drives the robot');
  await waitFor(() => inPage(() => busy === ''), 'the turn to end', 10000);

  // ---- to Programming with IR Remote, then back to Sticks ----
  await tapLink('/remote-guide');
  check(!(await inPage(() => Boolean(window.mlkShell))), 'a page without a robot link (the Remote guide) shows in the shell too');
  await page.evaluate(() => { location.hash = '#/ir'; });
  await waitFor(async () => (await framePath()) === '/ir', 'the address bar moves the frame (Programming with IR Remote)');
  await waitFor(() => inPage(() => Boolean(link)), 'Programming with IR Remote connected without asking');
  await page.evaluate(() => { location.hash = '#/sticks'; });
  await waitFor(async () => (await framePath()) === '/sticks', 'back to Sticks');
  await waitFor(() => inPage(() => Boolean(link) && link.kind === 'usb'), 'Sticks connected again without asking');
  check(await fake('fake.serialRequests') === 1 && await fake('fake.serialOpens') === 1 && await fake('fake.serialCloses') === 0,
    'five pages, one port: asked for once, opened once (the Uno reset once), never closed');
  await inPage(() => send('v300,0,0;'));
  await sleep(500);
  check(moving(await pwm()), 'Sticks still drives the robot');
  await inPage(() => send('xx'));
  await sleep(300);

  // ---- Disconnect is still a real disconnect ----
  await pageFrame().click('#connectUsbButton');
  await waitFor(() => fake('fake.serialCloses === 1'), 'Disconnect closes the port');
  check(await page.evaluate(() => window.mlkRobotHost.kind()) === '', 'the shell has no link after Disconnect');
  await tapLink('/blocks');
  await sleep(500);
  check(!(await inPage(() => robotLink.isConnected)), 'Blockly after a Disconnect: not connected');

  // ---- Bluetooth LE: connect on Blockly, keep it through Sticks and Tune ----
  await page.evaluate(() => { fake.mode = 'ble'; });
  await pageFrame().click('#connectBluetoothButton');
  await waitFor(() => inPage(() => robotLink.isConnected && robotLink.kind === 'bluetooth'), 'Blockly connected over Bluetooth');
  check(await fake('fake.bleRequests') === 1 && await fake('fake.bleConnects') === 1, 'one Bluetooth device asked for and connected');
  const notifyListeners = await fake('fake.rx.count("characteristicvaluechanged")');
  const dropListeners = await fake('fake.device.count("gattserverdisconnected")');
  await inPage(() => sendToRobot('m0,200,0;'));
  await sleep(400);
  check(moving(await pwm()), 'Bluetooth: a move from Blockly drives the robot');
  await inPage(() => sendStopToRobot());
  await sleep(500);
  // Blockly's menu: Sticks goes to /robot#/sticks; in the frame that shell becomes the page
  await tapLink('/robot#/sticks', '/sticks');
  await waitFor(() => inPage(() => Boolean(link) && link.kind === 'ble'), 'Sticks on the same Bluetooth link');
  await tapLink('/tune');
  await waitFor(() => inPage(() => Boolean(link) && robot.numbers !== null), 'Tune read the numbers over Bluetooth', 15000);
  await tapLink('/blocks');
  await waitFor(() => inPage(() => robotLink.isConnected && robotLink.kind === 'bluetooth'), 'Blockly back on the same Bluetooth link');
  check(await fake('fake.bleRequests') === 1 && await fake('fake.bleConnects') === 1 && await fake('fake.bleDisconnects') === 0,
    'four pages, one Bluetooth device: asked for once, connected once, never dropped');
  check(await fake('fake.rx.count("characteristicvaluechanged")') === notifyListeners && await fake('fake.device.count("gattserverdisconnected")') === dropListeners,
    'pages that went took their listeners with them: ' + await fake('fake.rx.count("characteristicvaluechanged")') + ' and ' + await fake('fake.device.count("gattserverdisconnected")'));
  await heard();
  const before = (await heard()).length;
  await inPage(() => sendToRobot('?'));
  check(await waitFor(async () => (await heard()).slice(before).some((line) => /^ready/.test(line)), 'Blockly hears the robot over Bluetooth', 6000), 'Bluetooth: Blockly hears the robot\'s lines through the shell');
  await pageFrame().click('#disconnectButton');
  await waitFor(() => fake('fake.bleDisconnects === 1'), 'Disconnect drops Bluetooth');

  // ---- USB unplugged while Tune is open: the page hears it, the shell lets go ----
  await page.evaluate(() => { fake.mode = 'serial'; location.hash = '#/sticks'; });
  await waitFor(async () => (await framePath()) === '/sticks', 'Sticks again');
  await pageFrame().click('#connectUsbButton');
  await waitFor(() => inPage(() => Boolean(link) && link.kind === 'usb'), 'Sticks connected over serial again');
  await tapLink('/tune');
  await waitFor(() => inPage(() => Boolean(link) && robot.numbers !== null), 'Tune on the new serial link', 15000);
  await page.evaluate(() => { fake.controller.error(new Error('The device has been lost.')); fake.portOpen = false; fake.port.fire('disconnect', { type: 'disconnect' }); });
  await waitFor(() => inPage(() => !link), 'Tune notices the robot is gone');
  check(/Disconnected/.test(await inPage(() => document.getElementById('connectSay').textContent)) && await page.evaluate(() => window.mlkRobotHost.kind()) === '',
    'unplugged: Tune says Disconnected, the shell has no link: ' + await inPage(() => document.getElementById('connectSay').textContent));

  // ---- a link off the site leaves the shell, closing the link first ----
  await pageFrame().click('#connectUsbButton');
  await waitFor(() => inPage(() => Boolean(link) && robot.numbers !== null), 'Tune connected again', 15000);
  const closesBefore = events.filter((e) => e === 'serial-close').length;
  await page.setRequestInterception(true);
  let leftFor = '', leftFromTop = false;
  const offSite = (request) => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith('http://127.0.0.1')) {
      leftFor = request.url();
      leftFromTop = request.isNavigationRequest() && request.frame() === page.mainFrame();
      request.abort();
    } else { request.continue(); }
  };
  page.on('request', offSite);
  await pageFrame().evaluate(() => { const a = document.querySelector('a[href^="https://makerlabkids.com"]'); a.click(); });
  await waitFor(() => Promise.resolve(leftFor !== ''), 'the shell to follow the link off the site', 5000);
  const closesAfter = events.filter((e) => e === 'serial-close').length;
  check(closesAfter === closesBefore + 1 && /^https:\/\/makerlabkids\.com/.test(leftFor) && leftFromTop,
    'off the site: the port closed first, then the whole window (not the frame) went to ' + leftFor + ' (closes ' + closesBefore + ' -> ' + closesAfter + ')');
  page.off('request', offSite);
  await page.setRequestInterception(false);

  // ---- the shell never frames another site ----
  await page.goto(`http://127.0.0.1:${PORT}/robot#/blocks`, { waitUntil: 'load' });
  await waitFor(async () => (await framePath()) === '/blocks', 'the shell on Blockly');
  check(await page.evaluate(() => { location.hash = '#//evil.example/x'; return true; }) && await waitFor(async () => (await framePath()) === '/sticks', 'an address off the site falls back to Sticks'), 'the shell never frames another site');

  // ---- links from before 2026-12-10 (the printed guide's QR codes): /mecanum/... still lands on the page ----
  await page.goto(`http://127.0.0.1:${PORT}/mecanum/robot#/mecanum/tune`, { waitUntil: 'load' });
  await waitFor(async () => (await framePath()) === '/tune', 'an old shell link (/mecanum/robot#/mecanum/tune) on Tune');
  check(new URL(page.url()).pathname === '/robot' && new URL(page.url()).hash === '#/tune', 'an old shell link becomes /robot#/tune: ' + page.url());
  await page.goto(`http://127.0.0.1:${PORT}/mecanum/sticks`, { waitUntil: 'load' });
  await waitFor(async () => (await framePath()) === '/sticks', 'the printed /mecanum/sticks on Sticks');
  check(new URL(page.url()).pathname === '/robot' && new URL(page.url()).hash === '#/sticks', 'the printed /mecanum/sticks becomes /robot#/sticks: ' + page.url());

  // ---- ?shell=0 and a test browser stay on their own ----
  const solo = await browser.newPage();
  await solo.goto(`http://127.0.0.1:${PORT}/tune?shell=0`, { waitUntil: 'load' });
  check(new URL(solo.url()).pathname === '/tune', '?shell=0: Tune stays on its own');
  await solo.close();

  check(pageErrors.length === 0, 'no page errors' + (pageErrors.length ? ': ' + pageErrors.join(' | ') : ''));
  await browser.close();
  sim.kill();
  server.kill();
  console.log(failures.length ? `\n${failures.length} FAILED` : '\nall passed');
  process.exit(failures.length ? 1 : 0);
})().catch((error) => { console.error(error); process.exit(1); });
