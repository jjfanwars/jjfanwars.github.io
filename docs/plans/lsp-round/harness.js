'use strict';
// Headless test harness for Lucas Space Program (space/). Dependency-free apart from playwright.
// Everything takes the repo root (or a served URL) as a parameter, so it works from any git worktree.
// How-to, timings and pitfalls: HARNESS.md next to this file.
//
//   const H = require('/abs/path/harness.js');
//   const s = await H.serve('/abs/repo/root');                 // static server on a free port
//   const g = await H.open({url: s.url});                      // {browser, context, page, errors, warnings, logs, close()}
//   await H.start(g.page);                                     // main menu -> on foot at the space centre, Low graphics
//   await H.shot(g.page, '/abs/out/site.png');                 // canvas PNG (+ brightness stats)
//   await H.jump(g.page, 'orbit');                             // YE.TESTS.orbit() + terrain + camera
//   await H.stepFlight(g.page, 5);                             // 5 s of flight physics, no rendering
//   console.log(await H.getInfo(g.page), g.errors);
//   await g.close(); await s.close();

const http = require('http');
const fs = require('fs');
const path = require('path');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.map': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.ktx2': 'image/ktx2', '.hdr': 'application/octet-stream', '.exr': 'application/octet-stream',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.mp4': 'video/mp4', '.webm': 'video/webm', '.wasm': 'application/wasm',
};

// ---------------------------------------------------------------- static server
// serve(root, port) -> Promise<{url, port, root, hits, missing, close()}>. port 0 / undefined = any free port. Never caches (edits show on reload).
function serve(root, port) {
  root = path.resolve(root);
  if (!fs.existsSync(path.join(root, 'space', 'index.html'))) throw new Error('serve: ' + root + ' has no space/index.html (pass the repo root)');
  const hits = [], missing = [];
  const srv = http.createServer((req, res) => {
    let rel;
    try { rel = decodeURIComponent((req.url || '/').split('?')[0].split('#')[0]); } catch (e) { res.writeHead(400); return res.end('bad url'); }
    let file = path.normalize(path.join(root, rel));
    if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403); return res.end('forbidden'); }
    fs.stat(file, (e, st) => {
      if (!e && st.isDirectory()) { if (!rel.endsWith('/')) { res.writeHead(301, {Location: rel + '/' + (req.url.includes('?') ? '?' + req.url.split('?')[1] : '')}); return res.end(); } file = path.join(file, 'index.html'); }
      fs.stat(file, (e2, st2) => {
        if (e2 || !st2.isFile()) { missing.push(rel); res.writeHead(404, {'Content-Type': 'text/plain'}); return res.end('not found: ' + rel); }
        hits.push(rel);
        const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
        const head = {'Content-Type': type, 'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*'};
        const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
        if (m && (m[1] || m[2])) { // media elements ask for ranges
          let a = m[1] ? +m[1] : Math.max(0, st2.size - +m[2]), b = m[1] && m[2] ? Math.min(+m[2], st2.size - 1) : st2.size - 1;
          if (a > b || a >= st2.size) { res.writeHead(416, {'Content-Range': 'bytes */' + st2.size}); return res.end(); }
          res.writeHead(206, {...head, 'Content-Range': 'bytes ' + a + '-' + b + '/' + st2.size, 'Content-Length': b - a + 1});
          return req.method === 'HEAD' ? res.end() : fs.createReadStream(file, {start: a, end: b}).pipe(res);
        }
        res.writeHead(200, {...head, 'Content-Length': st2.size});
        if (req.method === 'HEAD') return res.end();
        fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
      });
    });
  });
  const socks = new Set(); srv.on('connection', s => { socks.add(s); s.on('close', () => socks.delete(s)); });
  return new Promise((resolve, reject) => {
    srv.once('error', reject);
    srv.listen(port || 0, '127.0.0.1', () => {
      const p = srv.address().port;
      resolve({url: 'http://127.0.0.1:' + p, port: p, root, hits, missing, server: srv,
        close: () => new Promise(r => { for (const s of socks) s.destroy(); srv.close(() => r()); })});
    });
  });
}

// ---------------------------------------------------------------- browser
// Flags that give WebGL2 (ANGLE on SwiftShader, CPU) in this container. WebGL2 also comes up with no flags at all here
// (Playwright's headless shell already passes --use-angle=swiftshader-webgl --enable-unsafe-swiftshader), but being explicit
// keeps it working on Chromium builds that block software GL by default.
const CHROMIUM_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server',
  '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'];

// Runs in the page before any game script. rAF is replaced by a queue the test drives:
//   mode 'manual' (default): nothing runs until __H.tick(n, dtMs) (frames get a virtual clock: dtMs apart, so the game's fps reads 60
//                            and its adaptive-resolution / auto-quality code stays quiet)
//   mode 'timer': callbacks fire from a setTimeout every gapMs with real timestamps (the game free-runs, but page.evaluate still gets a turn)
function initScript(o) {
  const H = window.__H = {mode: o.raf, gapMs: o.gapMs, q: new Map(), id: 0, frames: 0, vt: 0, timer: 0, errs: [], noRender: 0};
  window.requestAnimationFrame = cb => { const id = ++H.id; H.q.set(id, cb); if (H.mode === 'timer') H.arm(); return id; };
  window.cancelAnimationFrame = id => { H.q.delete(id); };
  H.flush = ts => { const q = H.q; H.q = new Map(); for (const cb of q.values()) { try { cb(ts); } catch (e) { H.errs.push(String(e && e.stack || e)); console.error('[harness] frame callback threw: ' + (e && e.stack || e)); } } H.frames++; };
  H.arm = () => { if (H.timer) return; H.timer = setTimeout(() => { H.timer = 0; if (H.mode === 'timer') H.flush(performance.now()); }, H.gapMs); };
  // run n frames now, dtMs of game time apart. Returns wall ms.
  H.tick = (n, dtMs) => { const t0 = performance.now(); n = n == null ? 1 : n; dtMs = dtMs == null ? 1000 / 60 : dtMs; if (!H.vt) H.vt = performance.now();
    for (let i = 0; i < n; i++) { if (window.YE) try { fps = 60; } catch (e) {} H.vt += dtMs; H.flush(H.vt); } // fps = 60: game.js's frame-rate meter; keeps its adaptive resolution / auto quality code from reacting to test frames
    return performance.now() - t0; };
  // wait for the GPU to finish everything queued so far (WebGL calls return at once; the work happens later). Returns ms waited.
  H.sync = () => { const t0 = performance.now(); try { RND.setRenderTarget(null); const gl = RND.getContext(), px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } catch (e) {} return performance.now() - t0; };
  H.setMode = m => { H.mode = m; if (m === 'timer' && H.q.size) H.arm(); };
  window.addEventListener('error', e => { H.errs.push(String(e.message) + ' @' + e.filename + ':' + e.lineno); });
  window.addEventListener('unhandledrejection', e => { H.errs.push('unhandledrejection: ' + String(e.reason && e.reason.stack || e.reason)); });
  // localStorage seed: once per tab (sessionStorage flag), so page.reload() keeps what the game saved
  try { if (o.storage && !sessionStorage.getItem('__h_seeded')) { sessionStorage.setItem('__h_seeded', '1'); if (o.clearStorage) localStorage.clear(); for (const k in o.storage) { const v = o.storage[k]; if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } } } catch (e) {}
  // Pointer lock: page.evaluate carries a user gesture, so the game's lockPointer() really gets the lock in headless Chromium, and from then on the
  // compositor redraws flat out (3 threads at ~100% CPU, memory climbing by GBs once a WebGL frame exists). Without the API the game falls back to drag-to-look.
  if (!o.pointerLock) { try { Element.prototype.requestPointerLock = undefined; } catch (e) {} }
  if (o.preserve) { const g0 = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, a) { if (/^webgl/.test(t)) a = Object.assign({}, a, {preserveDrawingBuffer: true}); return g0.call(this, t, a); }; }
}

// At most `n` harness browsers at once on this machine (4 CPUs, and software GL uses all of them): lock files next to this file, stale ones (dead pid) are taken over.
async function takeSlot(n, waitMs) {
  if (!n) return {release() {}};
  const dir = path.join(__dirname, '.locks'), t0 = Date.now(); try { fs.mkdirSync(dir, {recursive: true}); } catch (e) { return {release() {}}; }
  for (;;) {
    for (let i = 0; i < n; i++) { const f = path.join(dir, 'slot' + i + '.lock');
      try { const pid = +fs.readFileSync(f, 'utf8'); let alive = false; try { process.kill(pid, 0); alive = true; } catch (e) { alive = e.code === 'EPERM'; } if (!alive) fs.unlinkSync(f); } catch (e) {}
      try { fs.writeFileSync(f, String(process.pid), {flag: 'wx'}); let done = false; const release = () => { if (done) return; done = true; try { fs.unlinkSync(f); } catch (e) {} }; process.once('exit', release); return {file: f, release}; } catch (e) {} }
    if (Date.now() - t0 > waitMs) { console.error('[harness] all ' + n + ' browser slots still busy after ' + Math.round(waitMs / 1000) + ' s (' + dir + '): going ahead without one'); return {release() {}}; }
    await new Promise(r => setTimeout(r, 2000));
  }
}

// open(opts) -> {browser, context, page, errors, warnings, logs, url, close()}
//   url        base URL from serve() (or give root and open() serves it itself)
//   root       repo root; used when url is missing (the server is closed by close())
//   path       '/space/index.html'
//   query      'noprops' (default; the only test flag the game has besides relay=). '' = load the GLTF props too
//   viewport   {width: 800, height: 450}
//   gfx        'low' | 'med' | 'high' written to localStorage ye-set before load (default 'low'; null = leave the game's default, Medium)
//   storage    {key: value|object|null} extra localStorage to seed before load (ye-mis, ye-ship, ye-ships, ye-flight, ye-world, ye-boom, ...)
//   clearStorage  true = localStorage.clear() before seeding (a fresh profile already starts empty)
//   raf        'manual' (default) | 'timer'; gapMs for timer mode (30)
//   pointerLock  false (default) = the Pointer Lock API is removed before load (see initScript: with it, headless Chromium spins and eats memory)
//   preserve   true = force preserveDrawingBuffer on WebGL contexts (lets page.screenshot / late toDataURL see the last frame)
//   minFreeMB  1500: a watchdog closes THIS browser when the machine's free RAM falls under this (0 = off). An out-of-memory kill costs ~10 min of thrash first.
//   memLimitMB 0: same, on the summed RSS of all Chromium processes (off by default: shared memory is counted twice in that sum)
//   needFreeMB 3000: open() waits (up to waitMs, 5 min) until that much RAM is free before launching, so parallel agents do not pile up
//   slots      3: at most this many harness browsers on the machine at once (lock files in <harness dir>/.locks; 0 = no lock). After waitMs it goes ahead anyway.
//   args, headless, timeout (boot, default 180000)
async function open(opts = {}) {
  const {chromium} = require('playwright');
  let own = null, base = opts.url;
  if (!base && !opts.root) throw new Error('open: give url (from serve) or root');
  const vp = opts.viewport || {width: 800, height: 450};
  const waitMs = opts.waitMs === undefined ? 300000 : opts.waitMs;
  const slot = await takeSlot(opts.slots === undefined ? 3 : opts.slots, waitMs);
  let browser = null, wd = null;
  const close = async () => { if (wd) clearInterval(wd); try { if (browser) await browser.close(); } catch (e) {} if (own) await own.close(); slot.release(); };
  try {
    const need = opts.needFreeMB === undefined ? 3000 : opts.needFreeMB, tw = Date.now();
    while (need) { const m = memMB(); if (m.freeMB === null || m.freeMB >= need) break; if (Date.now() - tw > waitMs) throw new Error('open: only ' + m.freeMB + ' MB of RAM free after waiting ' + Math.round(waitMs / 1000) + ' s (need ' + need + '; other browsers running? ' + JSON.stringify(m) + ')'); await new Promise(r => setTimeout(r, 3000)); }
    if (!base) { own = await serve(opts.root, opts.port); base = own.url; }
    browser = await chromium.launch({headless: opts.headless !== false, args: [...CHROMIUM_ARGS, ...(opts.args || [])]});
  } catch (e) { await close(); throw e; }
  const errors = [], warnings = [], logs = [];
  let page, context;
  try {
    context = await browser.newContext({viewport: vp, deviceScaleFactor: opts.dpr || 1});
    page = await context.newPage();
    page.setDefaultTimeout(opts.timeout || 180000);
    page.on('console', m => { const t = m.type(), s = m.text(); const loc = m.location(), at = loc && loc.url ? ' @' + loc.url.replace(base, '') + ':' + loc.lineNumber : '';
      if (t === 'error') errors.push('console.error: ' + s + at); else if (t === 'warning') warnings.push(s + at); if (logs.length < 2000) logs.push('[' + t + '] ' + s); });
    page.on('pageerror', e => errors.push('pageerror: ' + (e && (e.stack || e.message) || e)));
    page.on('requestfailed', r => { const f = r.failure(); if (f && /ERR_ABORTED/.test(f.errorText)) return; errors.push('requestfailed: ' + r.url().replace(base, '') + ' ' + (f ? f.errorText : '')); });
    page.on('response', r => { if (r.status() >= 400) errors.push('http ' + r.status() + ': ' + r.url().replace(base, '')); });
    page.on('crash', () => errors.push('PAGE CRASHED (out of memory? one page at a time, Low graphics)'));
    const storage = Object.assign({}, opts.gfx === null ? {} : {'ye-set': {gfx: opts.gfx || 'low', pick: 1, scale: '1', name: 'Tester'}}, opts.storage || {});
    await page.addInitScript(initScript, {raf: opts.raf || 'manual', gapMs: opts.gapMs || 30, storage, clearStorage: !!opts.clearStorage, preserve: !!opts.preserve, pointerLock: !!opts.pointerLock});
    const q = opts.query === undefined ? 'noprops' : opts.query;
    const url = base + (opts.path || '/space/index.html') + (q ? '?' + String(q).replace(/^\?/, '') : '');
    const t0 = Date.now();
    await page.goto(url, {waitUntil: 'load', timeout: opts.timeout || 180000}); // boot() runs synchronously at the end of polish.js, so 'load' = booted
    await page.waitForFunction(() => { const l = document.getElementById('load'); return typeof YE !== 'undefined' && YE.G && YE.FLIGHT && (!l || l.classList.contains('hidden')); }, null, {timeout: opts.timeout || 180000, polling: 200}); // "Making a planet…" gone = boot() finished
    await page.waitForLoadState('networkidle', {timeout: 20000}).catch(() => {}); // textures
    const h = {browser, context, page, errors, warnings, logs, url, base, bootMs: Date.now() - t0, close, peakMB: 0, minFreeSeenMB: null, killed: false};
    // memory watchdog: an out-of-memory kill here costs ~10 minutes of thrashing first (and may hit another agent's process), so close the browser early instead
    const lim = opts.memLimitMB || 0, minFree = opts.minFreeMB === undefined ? 1500 : opts.minFreeMB;
    wd = setInterval(() => { const m = memMB(); if (m.chromeMB > h.peakMB) h.peakMB = m.chromeMB; if (m.freeMB !== null && (h.minFreeSeenMB === null || m.freeMB < h.minFreeSeenMB)) h.minFreeSeenMB = m.freeMB;
      if (!h.killed && ((lim && m.chromeMB > lim) || (minFree && m.freeMB !== null && m.freeMB < minFree))) { h.killed = true; errors.push('harness: memory watchdog closed the browser (' + JSON.stringify(m) + ', min free ' + minFree + ' MB' + (lim ? ', limit ' + lim + ' MB' : '') + ')'); console.error('[harness] memory watchdog: closing the browser ' + JSON.stringify(m)); browser.close().catch(() => {}); } }, 1000); wd.unref();
    return h;
  } catch (e) { e.message += '\n  console errors so far: ' + JSON.stringify(errors.slice(0, 8)); await close(); throw e; }
}

const evalJS = (page, fn, arg) => page.evaluate(fn, arg);

// ---------------------------------------------------------------- frames
// tick(page, n, {dtMs, render}) -> wall ms. Runs n whole game frames (manual rAF mode). render:false stubs the GPU world render
// (everything else runs: physics, camera, terrain budget, HUD, missions, saves), which is ~100x cheaper in software GL.
async function tick(page, n = 1, o = {}) {
  return page.evaluate(({n, dtMs, rnd, sync}) => {
    if (__H.mode !== 'manual') throw new Error('tick needs raf: "manual"');
    if (rnd) { const t0 = performance.now(); __H.tick(n, dtMs); if (sync) __H.sync(); return performance.now() - t0; }
    const r0 = render; render = function () {}; try { return __H.tick(n, dtMs); } finally { render = r0; }
  }, {n, dtMs: o.dtMs, rnd: o.render !== false, sync: o.sync !== false});
}
// sim(page, seconds, {dtMs}) = tick without rendering for `seconds` of frame time (game time = seconds * G.warp). The whole frame loop runs.
async function sim(page, seconds, o = {}) { const dtMs = Math.min(50, o.dtMs || 50); return tick(page, Math.max(1, Math.round(seconds * 1000 / dtMs)), {dtMs, render: false}); }

// buildTerrain(page, ms): put the camera where the game would (on foot or flight camera) and build terrain chunks synchronously.
// (YE.prebuild() does this for the on-foot camera only.)
async function buildTerrain(page, ms = 8000) {
  return page.evaluate(ms => {
    if (R.on) FLIGHT.camera(0); else placeCamera();
    for (const b of BODIES) { b.group.position.copy(b.c).sub(G.O); b.group.quaternion.copy(b.q); }
    const t0 = performance.now(); let left = 0; while ((left = updateTerrain(200)) > 0 && performance.now() - t0 < ms);
    return {ms: Math.round(performance.now() - t0), left};
  }, ms);
}

// ---------------------------------------------------------------- start
// start(page, {gfx, name, sky, play}) : main menu -> play, on foot at the space centre. No pointer lock needed. Resolves after one rendered frame.
//   gfx 'low' (default) | 'med' | 'high' · play: selector of the menu button to click (default '#play'; '#cont' = Continue flight, '#testPlay' = test mode)
//   sky: false skips the star-map bake (black space; saves ~5 s on Low, ~17 s on Medium/High)
async function start(page, o = {}) {
  const gfx = o.gfx || 'low';
  const t0 = Date.now();
  const st = await page.evaluate(({gfx, name, play}) => {
    if (typeof TAA !== 'undefined') TAA.gap = 1e9; // headless frames are seconds apart: without this TAA resets every frame
    if (SET.gfx !== gfx) setGfx(gfx); else if (!SET.pick) { SET.pick = 1; }
    if (!G.on) { const n = document.getElementById('name'); if (n) n.value = name; const b = document.querySelector(play); if (!b) throw new Error('start: no ' + play + ' button in the menu (pass {play: selector})'); b.click(); }
    return {on: G.on, gfx: SET.gfx};
  }, {gfx, name: o.name || 'Tester', play: o.play || '#play'});
  if (!st.on) throw new Error('start: G.on is false after clicking ' + (o.play || '#play') + ' (does the menu need another click first? pass {play: selector} or set things up with page.evaluate)');
  const manual = await page.evaluate(() => __H.mode === 'manual');
  const T = {}; let t1 = Date.now(); const lap = k => { T[k] = Date.now() - t1; t1 = Date.now(); };
  if (manual) {
    if (o.sky === false) await page.evaluate(() => { G.skyBake = null; }); // no star map (black space): saves the bake
    await tick(page, 2, {render: false}); lap('first2'); // first frames in play: site props hook, camera, HUD
    if (o.sky !== false) { await tick(page, 6, {render: false}); await page.evaluate(() => __H.sync()); lap('sky'); } // the star map bakes one cube face per frame for the first 6 frames (game.js:325)
    await buildTerrain(page, o.terrainMs || 8000); lap('terrain');
    await tick(page, 1); lap('frame1'); // first world render: compiles what warmShaders did not
    await settle(page); lap('settle');
  } else { await page.waitForFunction(() => __H.frames > 8, null, {polling: 500}); lap('frames'); }
  const info = await page.evaluate(() => ({paused: !!G.paused, st: R.st, inRocket: R.on, gfx: SET.gfx, frames: __H.frames, errs: __H.errs.slice()}));
  if (info.paused) await page.evaluate(() => { try { YE.setPause(false, false); } catch (e) {} });
  return {...info, ms: Date.now() - t0, parts: T};
}

// settle(page): one render with a huge dt so the eye adaptation (auto exposure) snaps to the current view. Use after any teleport / time-of-day change.
async function settle(page, n = 1) { return page.evaluate(n => { const t0 = performance.now(); for (let i = 0; i < n; i++) render(10); __H.sync(); return performance.now() - t0; }, n); }

// jump(page, name, {terrainMs}) : YE.TESTS[name]() (pad, cabin, orbit, reentry, chute, moonOrbit, moonLand, moonWalk, rustOrbit, frostOrbit, rustWalk,
// frostWalk, mc, deck, centre, sunrise, noon, sunset, night, fuel, stationIn, ...), then camera + terrain + exposure so the next shot is valid.
// Note: every jump (not the sky ones) sets FLOG.test, so missions do not count afterwards (flow.js:72).
async function jump(page, name, o = {}) {
  const t0 = Date.now();
  await page.evaluate(name => { if (!YE.TESTS[name]) throw new Error('no YE.TESTS.' + name + ' (have: ' + Object.keys(YE.TESTS).join(', ') + ')'); YE.TESTS[name](); if (typeof TAA !== 'undefined') TAA.reset = true; const t = document.getElementById('test'); if (t) t.classList.add('hidden'); }, name);
  if (await page.evaluate(() => __H.mode === 'manual')) { await tick(page, 2, {render: false}); const bt = await buildTerrain(page, o.terrainMs || 8000); await tick(page, 1, {render: false}); if (o.settle !== false) await settle(page); return {ms: Date.now() - t0, terrain: bt}; }
  return {ms: Date.now() - t0};
}

// launch(page, {guide, ship}) : a REAL flight (not test mode, so missions count): fresh rocket on pad 1, you in the Pilot seat, engine lit.
//   guide: true (default) = SAS 'guide' (key 5): the ascent autopilot stages, cuts off at Ap 80 km and circularises by itself (nav.js guideAuto/autoStep)
//   ship:  name of a SHIP_PRESETS entry ('Lucas I', 'Hopper', 'Lander', 'Heavy', ...) to fly instead of the current design
// Then advance with sim(page, seconds) (whole frame loop: missions, saves) at YE.setWarp(2) (x4, the cap under thrust).
async function launch(page, o = {}) {
  await page.evaluate(({guide, ship}) => {
    onFoot(); if (ship) { const d = SHIP_PRESETS[ship]; if (!d) throw new Error('no SHIP_PRESETS.' + ship + ' (have: ' + Object.keys(SHIP_PRESETS).join(', ') + ')'); shipApply(cloneParts(d.parts || d), ship); }
    resetRocket(); FLOG.test = false; board(); toPilot(); if (guide) setSas('guide'); stage();
  }, {guide: o.guide !== false, ship: o.ship || ''});
  await tick(page, 2, {render: false});
  return state(page);
}

// ---------------------------------------------------------------- physics
// stepFlight(page, seconds, dt, {warp}) : the notes' recipe, synchronously and without any rendering:
//   G.t += dt * G.warp; bodyState(all, G.t); (stepPlayer on foot); FLIGHT.step(dt)
// seconds is frame time: game time advanced = seconds * G.warp. dt is capped at .05 like the real frame loop.
// FLIGHT.step = throttle keys, rocketStep substeps, debris, legs, cabin walk, ascent guide / auto-burn, warp guard.
// It does NOT run FLIGHT.visuals (missions misPoll, flight save, heat, stations, launch snapshot): use sim() when those matter.
// Returns state(page).
async function stepFlight(page, seconds, dt = 0.05, o = {}) {
  await page.evaluate(({seconds, dt, warp}) => {
    dt = Math.min(.05, dt); if (warp != null) YE.setWarp(warp);
    const n = Math.max(1, Math.round(seconds / dt));
    for (let i = 0; i < n; i++) {
      G.dt = dt; G.t += dt * (G.on ? G.warp : 1);
      for (const b of BODIES) bodyState(b, G.t);
      if (G.on && !G.noGrav && !R.on) { const k = Math.ceil(dt / .02); for (let j = 0; j < k; j++) stepPlayer(dt / k); }
      FLIGHT.step(dt);
    }
    if (R.on) FLIGHT.camera(dt); else placeCamera(); // leave the scene consistent for the next render
    for (const b of BODIES) { b.group.position.copy(b.c).sub(G.O); b.group.quaternion.copy(b.q); }
  }, {seconds, dt, warp: o.warp});
  return state(page);
}

// state(page) -> plain numbers describing the rocket / player right now
async function state(page) {
  return page.evaluate(() => {
    const b = domBody(R.pos), o = R.st === 'fly' || R.st === 'docked' ? orbitOf(b) : null, fin = v => Number.isFinite(v) ? Math.round(v) : null;
    return {t: +G.t.toFixed(2), warp: G.warp, on: G.on, paused: !!G.paused, inRocket: R.on, st: R.st, body: b.name, stage: R.bot, stages: STAGES.length, lit: !!R.lit, thr: +R.thr.toFixed(2), sas: R.sas,
      fuel: R.fuel.map(f => Math.round(f)), alt: fin(R.pos.distanceTo(b.c) - b.R), speed: fin(R.vel.length()), ap: o ? fin(o.ap) : null, pe: o ? fin(o.pe) : null,
      seat: C.seat, view: C.view, playerBody: P.body ? P.body.name : null, test: !!FLOG.test, mission: MIS.cur, done: Object.keys(MIS.done).filter(k => MIS.done[k])};
  });
}

// ---------------------------------------------------------------- pictures
// shot(page, file, {frames, dtMs, canvas, type, quality}) -> {file, w, h, mean, max, dark, ms}
// Renders `frames` (default 1) game frames and reads the canvas with toDataURL in the SAME task (the WebGL back buffer is gone after the task ends).
// Canvas only: no DOM (HUD, menus, map labels). For those use shotPage().
// mean/max are 0..255 luma over a 64x36 downsample; dark = share of pixels under 6. A blank frame is mean < 2.
async function shot(page, file, o = {}) {
  const t0 = Date.now();
  const r = await page.evaluate(({frames, dtMs, sel, type, quality}) => {
    if (__H.mode === 'manual') { if (frames > 0) __H.tick(frames, dtMs); } else if (sel === '#gl') render(.016);
    const c = document.querySelector(sel); if (!c) throw new Error('shot: no canvas ' + sel);
    const url = c.toDataURL(type, quality);
    const s = document.createElement('canvas'); s.width = 64; s.height = 36; const x = s.getContext('2d', {willReadFrequently: true}); x.drawImage(c, 0, 0, 64, 36);
    const d = x.getImageData(0, 0, 64, 36).data; let sum = 0, mx = 0, dark = 0; for (let i = 0; i < d.length; i += 4) { const l = .2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2]; sum += l; if (l > mx) mx = l; if (l < 6) dark++; }
    return {url, w: c.width, h: c.height, mean: +(sum / (64 * 36)).toFixed(1), max: Math.round(mx), dark: +(dark / (64 * 36)).toFixed(3)};
  }, {frames: o.frames == null ? 1 : o.frames, dtMs: o.dtMs, sel: o.canvas || '#gl', type: o.type || (/\.jpe?g$/i.test(file) ? 'image/jpeg' : 'image/png'), quality: o.quality || .9});
  fs.mkdirSync(path.dirname(path.resolve(file)), {recursive: true});
  fs.writeFileSync(file, Buffer.from(r.url.split(',')[1], 'base64'));
  return {file: path.resolve(file), w: r.w, h: r.h, mean: r.mean, max: r.max, dark: r.dark, ms: Date.now() - t0};
}

// shotPage(page, file, {frames}) -> {file, ms}: canvas + DOM (HUD, menus, map overlay) in one picture.
// Renders a frame, pins the canvas pixels into an <img> under the DOM for the capture (so it does not depend on the compositor keeping the WebGL frame), then page.screenshot.
async function shotPage(page, file, o = {}) {
  const t0 = Date.now();
  await page.evaluate(({frames, dtMs}) => {
    if (__H.mode === 'manual' && frames > 0) __H.tick(frames, dtMs); else if (__H.mode !== 'manual') render(.016);
    for (const c of document.querySelectorAll('canvas')) { const r = c.getBoundingClientRect(); if (!r.width || !r.height || getComputedStyle(c).display === 'none') continue; let url; try { url = c.toDataURL('image/png'); } catch (e) { continue; }
      c.dataset.hBg = c.style.backgroundImage || ''; c.dataset.hBs = c.style.backgroundSize || ''; c.dataset.hPin = '1'; c.style.backgroundImage = 'url(' + url + ')'; c.style.backgroundSize = '100% 100%'; }
  }, {frames: o.frames == null ? 1 : o.frames, dtMs: o.dtMs});
  fs.mkdirSync(path.dirname(path.resolve(file)), {recursive: true});
  try { await page.screenshot({path: file, timeout: o.timeout || 60000, animations: 'disabled', caret: 'hide'}); }
  finally { await page.evaluate(() => { for (const c of document.querySelectorAll('canvas[data-h-pin]')) { c.style.backgroundImage = c.dataset.hBg; c.style.backgroundSize = c.dataset.hBs; delete c.dataset.hPin; delete c.dataset.hBg; delete c.dataset.hBs; } }).catch(() => {}); }
  return {file: path.resolve(file), ms: Date.now() - t0};
}

// ---------------------------------------------------------------- renderer stats
// getInfo(page, {shadows}) -> {calls, triangles, points, lines, geometries, textures, programs, frameMs, gfx, w, h}
// three resets RND.info on every RND.render() call (and a frame is ~15 passes), so this turns autoReset off, renders ONE whole frame, and sums it.
// shadows: true (default) forces the shadow maps to redraw in that frame (they normally redraw every 2nd/4th frame), so numbers are stable. Low has no shadows.
async function getInfo(page, o = {}) {
  return page.evaluate(({shadows}) => {
    const I = RND.info, a0 = I.autoReset, se0 = G.shadowEvery; I.autoReset = false; I.reset(); if (shadows) G.shadowEvery = true;
    let out, t0;
    try { __H.sync(); t0 = performance.now(); if (__H.mode === 'manual') __H.tick(1); else render(.016); __H.sync();
      out = {calls: I.render.calls, triangles: I.render.triangles, points: I.render.points, lines: I.render.lines, geometries: I.memory.geometries, textures: I.memory.textures, programs: I.programs ? I.programs.length : 0,
        frameMs: Math.round(performance.now() - t0), gfx: SET.gfx, lite: !!G.lite, rs: G.rs || 1, w: RND.domElement.width, h: RND.domElement.height, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null};
    } finally { I.autoReset = a0; G.shadowEvery = se0; I.reset(); }
    return out;
  }, {shadows: o.shadows !== false});
}

// bench(page, n) -> ms per render() (YE.bench: world render only, no game logic; readPixels forces the GPU to finish)
const bench = (page, n = 3) => page.evaluate(n => YE.bench(n), n);

// setGfx(page, 'low'|'med'|'high'): same as the menu buttons (rebuilds render targets), plus TAA.gap for headless
const setGfx = (page, v) => page.evaluate(v => { setGfx(v); TAA.gap = 1e9; TAA.reset = true; return SET.gfx; }, v);

// key(page, code, {down, up, ms}) : real keyboard events (the game reads e.code, e.g. 'KeyW', 'Space', 'KeyM', 'Digit5', 'Escape')
async function key(page, code, o = {}) { await page.evaluate(({code, type}) => { const k = code.startsWith('Key') ? code.slice(3).toLowerCase() : code.startsWith('Digit') ? code.slice(5) : code === 'Space' ? ' ' : code; for (const t of type) window.dispatchEvent(new KeyboardEvent(t, {code, key: k, bubbles: true, cancelable: true})); }, {code, type: o.down ? ['keydown'] : o.up ? ['keyup'] : ['keydown', 'keyup']}); }

// memMB() -> {chromeMB, gpuMB, rendererMB, procs, freeMB}: resident memory of every Chromium process on the machine (the memory limit is shared,
// and software GL keeps everything in RAM) and what the machine has left.
function memMB() {
  const {spawnSync} = require('child_process'); let mb = 0, gpu = 0, ren = 0, n = 0, free = null;
  try { for (const l of spawnSync('ps', ['-eo', 'rss=,args='], {encoding: 'utf8'}).stdout.split('\n')) { const m = /^\s*(\d+)\s+(.*)$/.exec(l); if (!m || !/chrome|headless_shell/.test(m[2])) continue; const v = +m[1] / 1024; mb += v; n++; if (/--type=gpu-process/.test(m[2])) gpu += v; else if (/--type=renderer/.test(m[2])) ren += v; } } catch (e) {}
  try { const m = /MemAvailable:\s+(\d+)/.exec(fs.readFileSync('/proc/meminfo', 'utf8')); if (m) free = Math.round(+m[1] / 1024); } catch (e) {}
  return {chromeMB: Math.round(mb), gpuMB: Math.round(gpu), rendererMB: Math.round(ren), procs: n, freeMB: free};
}

// syntaxCheck(root) -> [{file, ok, err}] : node --check on every space/*.js (run it before opening a browser)
function syntaxCheck(root) {
  const {spawnSync} = require('child_process'), dir = path.join(path.resolve(root), 'space'), out = [];
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort()) { const r = spawnSync(process.execPath, ['--check', path.join(dir, f)], {encoding: 'utf8'}); out.push({file: 'space/' + f, ok: r.status === 0, err: r.status === 0 ? '' : (r.stderr || '').trim().split('\n').slice(0, 6).join('\n')}); }
  return out;
}

module.exports = {serve, open, start, shot, shotPage, stepFlight, sim, tick, settle, jump, launch, buildTerrain, state, getInfo, bench, setGfx, key, evalJS, syntaxCheck, memMB, CHROMIUM_ARGS, MIME};
