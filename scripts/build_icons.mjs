// Renders static/images/favicon.svg to the raster icons the site serves:
//
//   static/images/icon.png              512px  link previews, README, Google
//   static/images/apple-touch-icon.png  180px  iOS home screen (no transparency)
//   static/favicon.ico                  16/32/48px, served at /favicon.ico
//
//   node scripts/build_icons.mjs
//
// Uses a headless Chromium (Edge or Chrome) to draw the SVG, so the PNGs match
// what browsers show. Set BROWSER to a browser executable if it isn't found.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SVG = readFileSync(join(ROOT, "static/images/favicon.svg"), "utf8");
const BG = "#05070a";   // --bg, for icons that can't be transparent

const candidates = [
  process.env.BROWSER,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter(Boolean);
const browserPath = candidates.find((p) => existsSync(p));
if (!browserPath) throw new Error("No Chromium-based browser found; set BROWSER=/path/to/browser");

const profile = mkdtempSync(join(tmpdir(), "icons-"));
const port = 9400 + Math.floor(Math.random() * 400);
const browser = spawn(browserPath, [
  "--headless=new", `--remote-debugging-port=${port}`, "--no-first-run",
  `--user-data-dir=${profile}`, "about:blank",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets;
for (let i = 0; i < 60 && !targets; i++) {
  try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); } catch { await sleep(250); }
}
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = {};
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending[m.id]) { pending[m.id](m.result); delete pending[m.id]; }
};
const send = (method, params = {}) =>
  new Promise((r) => { const i = ++id; pending[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });

async function render(size, background) {
  await send("Emulation.setDeviceMetricsOverride", { width: size, height: size, deviceScaleFactor: 1, mobile: false });
  await send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
  // An opaque icon fills edge to edge: the OS rounds the corners itself.
  const svg = background
    ? SVG.replace(/rx="13"/, 'rx="0"').replace(/stroke="#3e3322" stroke-width="2"/, 'stroke="none"')
    : SVG;
  const html = `<html><body style="margin:0;background:${background || "transparent"}">` +
    svg.replace("<svg ", `<svg width="${size}" height="${size}" style="display:block" `) + "</body></html>";
  await send("Page.navigate", { url: "data:text/html;base64," + Buffer.from(html).toString("base64") });
  await sleep(400);
  const shot = await send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: size, height: size, scale: 1 } });
  return Buffer.from(shot.data, "base64");
}

// An .ico file can hold PNG images directly: a header, one directory entry
// per image, then the PNG bytes.
function ico(pngs) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(pngs.length, 4);
  let offset = 6 + 16 * pngs.length;
  const entries = pngs.map(({ size, data }) => {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0); e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6);
    e.writeUInt32LE(data.length, 8); e.writeUInt32LE(offset, 12);
    offset += data.length;
    return e;
  });
  return Buffer.concat([header, ...entries, ...pngs.map((p) => p.data)]);
}

try {
  await send("Page.enable");
  writeFileSync(join(ROOT, "static/images/icon.png"), await render(512));
  writeFileSync(join(ROOT, "static/images/apple-touch-icon.png"), await render(180, BG));
  const small = [];
  for (const size of [16, 32, 48]) small.push({ size, data: await render(size) });
  writeFileSync(join(ROOT, "static/favicon.ico"), ico(small));
  console.log("wrote icon.png, apple-touch-icon.png, favicon.ico");
} finally {
  ws.close();
  browser.kill();
  await sleep(300);
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
}
