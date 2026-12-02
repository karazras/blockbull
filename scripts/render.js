// Renders an SVG/HTML file to a PNG of the given size with a local headless Brave/Chrome.
// Usage: node scripts/render.js <browser.exe> <input.svg|html> <output.png> <width> <height> [scale]
'use strict';
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const [, , browser, input, output, w, h, scale = '1'] = process.argv;
const PORT = 9444;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-render-'));
  const proc = spawn(browser, [`--user-data-dir=${profile}`, '--headless=new', `--remote-debugging-port=${PORT}`,
    '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  try {
    let ver = null;
    for (let i = 0; i < 40 && !ver; i++) { await sleep(300); ver = await fetch(`http://127.0.0.1:${PORT}/json/version`).then((r) => r.json()).catch(() => null); }
    const list = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json());
    const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((r) => { ws.onopen = r; });
    let id = 0; const pend = new Map();
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    await send('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: +scale, mobile: false });
    await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    await send('Page.enable');
    await send('Page.navigate', { url: pathToFileURL(path.resolve(input)).href });
    await sleep(1200);
    const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: +w, height: +h, scale: 1 } });
    fs.writeFileSync(output, Buffer.from(shot.result.data, 'base64'));
    console.log('wrote', output);
    ws.close();
  } finally {
    proc.kill();
    setTimeout(() => fs.rmSync(profile, { recursive: true, force: true }), 1500);
  }
})().catch((e) => { console.error(e); process.exit(1); });
