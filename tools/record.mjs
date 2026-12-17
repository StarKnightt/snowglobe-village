// Scripted demo footage of the live game against the dev deployment, recorded on the real GPU.
//   node tools/record.mjs [--out .world-check/rec] [--scenes hero,duo,shake,street]
// Reset the dev village first:  pnpm exec convex run seed:clear  &&  pnpm exec convex run seed:village '{"count": 114}'
// Each scene is captured with a CDP screencast (frames + timestamps), then turned into a 30 fps clip with NVENC.
// Starts its own Vite server, refuses a software rasteriser, and cleans up on every exit path.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i < 0 ? d : args[i + 1];
};
const OUT = path.resolve(opt('out', '.world-check/rec'));
const SCENES = String(opt('scenes', 'hero,duo,shake,street')).split(',');
const PORT = 5213;
const URL = `http://127.0.0.1:${PORT}/?rec=1&guest=1`;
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
  setTimeout(() => process.exit(code), 400);
};
process.on('SIGINT', () => bye(130, 'interrupted'));
process.on('SIGTERM', () => bye(143, 'terminated'));
process.on('uncaughtException', (e) => bye(1, e));
process.on('unhandledRejection', (e) => bye(1, e));

vite = spawn('pnpm', ['exec', 'vite', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
await new Promise((ok, fail) => {
  const t = setTimeout(() => fail(new Error('vite did not start')), 30000);
  vite.stdout.on('data', (d) => String(d).includes(`${PORT}`) && (clearTimeout(t), ok()));
  vite.on('exit', (c) => fail(new Error(`vite exited ${c}`)));
});

browser = await chromium.launch({
  headless: true,
  channel: 'chrome',
  args: ['--use-angle=d3d11', '--use-gl=angle', '--enable-gpu', '--enable-gpu-rasterization', '--ignore-gpu-blocklist',
    '--force_high_performance_gpu', '--enable-unsafe-webgpu', '--enable-features=Vulkan'],
});

// A drawn pointer: headless captures have no cursor, and a viewer needs to see where the click lands.
const CURSOR = `
addEventListener('DOMContentLoaded', () => {
  const c = document.createElement('div');
  c.innerHTML = '<svg width="26" height="30" viewBox="0 0 26 30"><path d="M2 2 L2 24 L8 18 L12 28 L16 26 L12 16 L21 16 Z" fill="white" stroke="#222" stroke-width="2" stroke-linejoin="round"/></svg>';
  Object.assign(c.style, { position: 'fixed', left: '-40px', top: '-40px', zIndex: 2147483647, pointerEvents: 'none', filter: 'drop-shadow(0 2px 3px rgba(0,0,0,.45))' });
  document.body.appendChild(c);
  addEventListener('pointermove', (e) => { c.style.left = e.clientX - 2 + 'px'; c.style.top = e.clientY - 2 + 'px'; }, true);
  addEventListener('pointerdown', (e) => {
    const r = document.createElement('div');
    Object.assign(r.style, { position: 'fixed', left: e.clientX - 18 + 'px', top: e.clientY - 18 + 'px', width: '36px', height: '36px', borderRadius: '50%',
      border: '3px solid rgba(255,214,140,.95)', zIndex: 2147483646, pointerEvents: 'none', transition: 'transform .45s ease-out, opacity .45s ease-out' });
    document.body.appendChild(r);
    requestAnimationFrame(() => { r.style.transform = 'scale(1.8)'; r.style.opacity = '0'; });
    setTimeout(() => r.remove(), 500);
  }, true);
});`;

async function villager(w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await ctx.addInitScript(CURSOR);
  const page = await ctx.newPage();
  let gpu = '';
  const errors = [];
  page.on('console', (m) => {
    const t = m.text();
    if (t.startsWith('[gpu]')) gpu = t;
    if (m.type() === 'error' && !/Failed to load resource|favicon/.test(t)) errors.push(t);
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(URL);
  await page.waitForFunction(() => window.__rec && window.__rec.total() > 0, null, { timeout: 30000 });
  if (!/nvidia/i.test(gpu)) throw new Error(`not on the NVIDIA GPU: ${gpu || 'no [gpu] line'}`);
  console.log(gpu, `${w}x${h}`);
  page.errors = errors;
  return page;
}

const cam = (page, pos, target, rotate = 0) =>
  page.evaluate(([p, t, r]) => {
    const { camera, controls } = window.__rec;
    camera.position.set(...p);
    controls.target.set(...t);
    controls.autoRotate = r !== 0;
    controls.autoRotateSpeed = r;
    controls.update();
  }, [pos, target, rotate]);

async function screencast(pages, name, fn) {
  const caps = await Promise.all(
    pages.map(async (page, i) => {
      const cdp = await page.context().newCDPSession(page);
      const vp = page.viewportSize();
      const frames = [];
      cdp.on('Page.screencastFrame', async (f) => {
        frames.push({ data: f.data, t: f.metadata.timestamp });
        try { await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch {}
      });
      await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: vp.width, maxHeight: vp.height, everyNthFrame: 1 });
      return { cdp, frames, i };
    }),
  );
  const t0 = Date.now();
  await fn();
  const secs = (Date.now() - t0) / 1000;
  for (const c of caps) await c.cdp.send('Page.stopScreencast');
  for (const c of caps) {
    const dir = path.join(OUT, `${name}-${c.i}`);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const list = [];
    c.frames.forEach((f, k) => {
      const file = `f${String(k).padStart(5, '0')}.jpg`;
      fs.writeFileSync(path.join(dir, file), Buffer.from(f.data, 'base64'));
      const next = c.frames[k + 1];
      list.push(`file '${file}'`, `duration ${((next ? next.t : f.t + 1 / 30) - f.t).toFixed(4)}`);
    });
    fs.writeFileSync(path.join(dir, 'list.txt'), `ffconcat version 1.0\n${list.join('\n')}\n`);
    const clip = path.join(OUT, `${name}-${c.i}.mp4`);
    const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'),
      '-vf', 'fps=30,format=yuv420p', '-c:v', 'h264_nvenc', '-preset', 'p6', '-cq', '18', clip], { stdio: 'inherit' });
    if (r.status !== 0) throw new Error(`ffmpeg failed on ${name}-${c.i}`);
    console.log(`[clip] ${name}-${c.i}.mp4  ${c.frames.length} frames in ${secs.toFixed(1)} s (${(c.frames.length / secs).toFixed(0)} fps captured)`);
  }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Free cells that land well inside the frame, nearest the camera first. */
async function spots(page, used) {
  const vp = page.viewportSize();
  const cells = await page.evaluate(() => window.__rec.freeCells().map(([x, z]) => [x, z, ...window.__rec.cellToScreen(x, z)]));
  return cells
    .filter(([x, z, sx, sy]) => !used.has(`${x},${z}`) && sx > vp.width * 0.18 && sx < vp.width * 0.82 && sy > vp.height * 0.38 && sy < vp.height * 0.72)
    .sort((a, b) => Math.abs(a[2] - vp.width / 2) - Math.abs(b[2] - vp.width / 2));
}

async function glide(page, x, y, steps = 30) {
  await page.mouse.move(x, y, { steps });
}

async function build(page, used, pick = 0) {
  const s = (await spots(page, used))[pick];
  if (!s) throw new Error('no free cell in frame');
  used.add(`${s[0]},${s[1]}`);
  await glide(page, s[2], s[3]);
  await wait(500);
  await page.mouse.click(s[2], s[3]);
  return s;
}

const G = 8.68; // GROUND_Y
const CLOSE = [[5.5, G + 6.2, 12.5], [0, G + 0.8, 0.5]];

if (SCENES.includes('hero')) {
  const p = await villager(1920, 1080);
  await cam(p, [13, G + 6.5, 19], [0, G + 1.2, 0], 0.55);
  await wait(2500);
  await screencast([p], 'hero', () => wait(10000));
  await p.context().close();
}

if (SCENES.includes('duo')) {
  const a = await villager(960, 1080);
  const b = await villager(960, 1080);
  for (const p of [a, b]) await cam(p, ...CLOSE);
  await wait(3000);
  const used = new Set();
  const marks = {};
  let t0 = 0;
  const mark = (k) => (marks[k] = +((Date.now() - t0) / 1000).toFixed(2));
  await screencast([a, b], 'duo', async () => {
    t0 = Date.now();
    await wait(1200);
    mark('firstBuild');
    // A builds; it appears for B. Then B builds; it appears for A.
    await build(a, used, 0);
    await wait(2600);
    await build(b, used, 2);
    await wait(2600);
    mark('contest');
    // Both reach for the same cell at once: Convex lets one win.
    const s = (await spots(a, used))[1];
    used.add(`${s[0]},${s[1]}`);
    await Promise.all([glide(a, s[2], s[3], 25), glide(b, s[2], s[3], 25)]);
    await wait(400);
    await Promise.all([a.mouse.click(s[2], s[3]), b.mouse.click(s[2], s[3])]);
    await wait(3000);
    mark('climb');
    // Three more and the village reaches 120: the clock tower unlocks for everyone.
    await build(a, used, 0);
    await wait(1500);
    await build(b, used, 1);
    await wait(1500);
    // Take turns so neither villager hits the per-villager rate limit; give up rather than hang.
    let n = await a.evaluate(() => window.__rec.total());
    for (let k = 0; n < 120; k++) {
      if (k > 8) throw new Error(`village stuck at ${n} pieces`);
      await build(k % 2 ? a : b, used, k % 2 ? 0 : 1);
      await wait(1800);
      n = await a.evaluate(() => window.__rec.total());
    }
    mark('unlock');
    await wait(1500);
    await a.keyboard.press('8');
    await wait(600);
    await build(a, used, 0);
    // 120 is a Mayor milestone: the Mastra agent on Groq writes a proclamation and both globes show it.
    const shown = () => Promise.all([a, b].map((p) => p.evaluate(() => !document.querySelector('#mayor').hidden)));
    for (let k = 0; !(await shown()).every(Boolean); k++) {
      if (k > 80) throw new Error('the Mayor never spoke (is GROQ_API_KEY set on dev?)');
      await wait(250);
    }
    mark('mayor');
    await wait(6500);
    mark('end');
  });
  fs.writeFileSync(path.join(OUT, 'duo-marks.json'), JSON.stringify(marks, null, 2));
  console.log('[marks]', JSON.stringify(marks));
  for (const p of [a, b]) if (p.errors.length) console.warn('[page errors]', p.errors);
  await a.context().close();
  await b.context().close();
}

if (SCENES.includes('shake')) {
  const p = await villager(1920, 1080);
  await cam(p, [4.55, 17.85, 43.75], [0, 12.04, 0]);
  await wait(9000); // let the opening flurry settle so the shake reads
  const btn = await p.locator('button:has-text("Shake")').boundingBox();
  await screencast([p], 'shake', async () => {
    await wait(1200);
    await glide(p, btn.x + btn.width / 2, btn.y + btn.height / 2, 35);
    await wait(400);
    await p.mouse.click(btn.x + btn.width / 2, btn.y + btn.height / 2);
    await wait(7500);
  });
  await p.context().close();
}

if (SCENES.includes('street')) {
  const p = await villager(1920, 1080);
  await p.evaluate(() => document.querySelectorAll('#hud, .hud').forEach((e) => (e.style.display = 'none')));
  await cam(p, [6.5, G + 0.75, 4], [0, G + 1.1, 0], -0.9);
  await wait(4000);
  await screencast([p], 'street', () => wait(9000));
  await p.context().close();
}

await bye(0);
