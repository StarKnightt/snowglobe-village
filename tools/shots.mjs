// Screenshots of the offline demo village from every fixed camera, on the real GPU.
//   node tools/shots.mjs [--out .world-check/shots] [--cams hero,wide] [--size 1600x900] [--allow-software]
// Starts its own Vite server, refuses to run on a software rasteriser, and cleans up on every exit path.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i < 0 ? d : args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true;
};
const OUT = path.resolve(opt('out', '.world-check/shots'));
const [W, H] = String(opt('size', '1600x900')).split('x').map(Number);
const CAMS = opt('cams', '');
const EXTRA = opt('query', '');
const PORT = 5212;
fs.mkdirSync(OUT, { recursive: true });

let vite;
let browser;
const bye = async (code, why) => {
  if (why) console.error('[teardown]', why);
  try { await browser?.close(); } catch {}
  try {
    if (vite && !vite.killed) {
      if (process.platform === 'win32') spawn('taskkill', ['/pid', String(vite.pid), '/T', '/F'], { stdio: 'ignore' });
      else vite.kill('SIGTERM');
    }
  } catch {}
  setTimeout(() => process.exit(code), 300);
};
process.on('SIGINT', () => bye(130, 'interrupted'));
process.on('SIGTERM', () => bye(143, 'terminated'));
process.on('uncaughtException', (e) => bye(1, e));
process.on('unhandledRejection', (e) => bye(1, e));

vite = spawn('pnpm', ['exec', 'vite', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
  shell: true,
  stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((ok, fail) => {
  const t = setTimeout(() => fail(new Error('vite did not start')), 30000);
  vite.stdout.on('data', (d) => String(d).includes(`${PORT}`) && (clearTimeout(t), ok()));
  vite.on('exit', (c) => fail(new Error(`vite exited ${c}`)));
});

browser = await chromium.launch({
  headless: true,
  channel: 'chrome', // the installed Chrome: its WebGPU uses the real driver
  args: ['--use-angle=d3d11', '--use-gl=angle', '--enable-gpu', '--enable-gpu-rasterization', '--ignore-gpu-blocklist',
    '--force_high_performance_gpu', '--enable-unsafe-webgpu', '--enable-features=Vulkan'],
});
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => {
  const t = m.text();
  if ((m.type() === 'error' && !/Failed to load resource/.test(t)) || /warning.*shader/i.test(t)) errors.push(t);
  if (t.startsWith('[gpu]')) console.log(t);
});
page.on('pageerror', (e) => errors.push(String(e)));
page.on('response', (r) => r.status() >= 400 && !r.url().endsWith('favicon.ico') && errors.push(`${r.status()} ${r.url()}`));

await page.goto(`http://127.0.0.1:${PORT}/?demo=1&hud=0${EXTRA ? '&' + EXTRA : ''}`);
const gpu = await page.evaluate(async () => {
  const a = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
  return a ? `${a.info.vendor} ${a.info.architecture} ${a.info.description}` : 'no webgpu';
});
console.log('[gpu]', gpu);
if (!/nvidia/i.test(gpu) && !args.includes('--allow-software')) throw new Error(`Not on the RTX 4060: ${gpu}`);

await page.waitForFunction(() => window.__worldTaste, null, { timeout: 30000 });
const cams = CAMS ? String(CAMS).split(',') : await page.evaluate(() => window.__worldTaste.cameras);
const fps = await page.evaluate(() => new Promise((ok) => {
  let n = 0; const t0 = performance.now();
  const f = () => (++n < 120 ? requestAnimationFrame(f) : ok((n * 1000) / (performance.now() - t0)));
  requestAnimationFrame(f);
}));
console.log('[fps]', fps.toFixed(1), '(headless, vsync-bound)');
for (const name of cams) {
  await page.evaluate((n) => window.__worldTaste.setCamera(n), name);
  await page.waitForTimeout(1200);
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file });
  console.log('[shot]', file);
}
if (!CAMS || args.includes('--shake')) {
  // Three frames of a shake, seen from the hero camera.
  await page.evaluate(() => window.__worldTaste.setCamera('close'));
  await page.waitForTimeout(600);
  await page.evaluate(() => (window.__shake(), window.__shake()));
  for (const [i, ms] of [[1, 300], [2, 900], [3, 2400]]) {
    await page.waitForTimeout(i === 1 ? ms : ms - [0, 300, 900][i - 1]);
    const file = path.join(OUT, `shake-${i}.png`);
    await page.screenshot({ path: file });
    console.log('[shot]', file);
  }
}
if (errors.length) {
  console.error('[errors]\n' + errors.slice(0, 20).join('\n'));
  await bye(1);
} else await bye(0);
