// perf instrumentation helpers (read-only on the repo; everything is injected into the page)
const H = require('../harness.js');
const ROOT = '/home/user/jjfanwars.github.io';

// install per-pass instrumentation: wraps RND.render and RND.shadowMap.render; off by default
async function install(page) {
  await page.evaluate(() => {
    if (window.__P) return;
    const P = window.__P = {on: false, sync: true, log: [], ctx: ''};
    const gl = RND.getContext(), I = RND.info;
    const names = new Map();
    const reg = (n, m) => { try { names.set(m, n); } catch (e) {} };
    reg('ssao', ssaoM); reg('atmo', atmoM); reg('haze', hazeM); reg('cloud', cloudM); reg('weather', weatherM); reg('lum', lumM); reg('avg', avgM); reg('bright', brightM); reg('down', downM); reg('blur', blurM);
    reg('comp', compM); reg('rays', raysM); reg('fxaa', fxaaM); reg('taa', taaM); reg('sharp', sharpM);
    P.names = names;
    // wait for the GPU: gl.finish() returns at once in Chrome, so read one pixel back from the target that was just drawn
    const b8 = new Uint8Array(4), b16 = new Uint16Array(4), bf = new Float32Array(4);
    const fin = tgt => { if (!P.sync) return; try {
      if (tgt && tgt.isWebGLRenderTarget && !tgt.isWebGLCubeRenderTarget) { const ty = tgt.texture.type; RND.readRenderTargetPixels(tgt, 0, 0, 1, 1, ty === THREE.HalfFloatType ? b16 : ty === THREE.FloatType ? bf : b8); }
      else if (!tgt) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b8);
      else gl.finish(); } catch (e) { P.err = String(e); } };
    const r0 = RND.render;
    RND.render = function (sc, cm) {
      if (!P.on) return r0.call(this, sc, cm);
      const tgt = RND.getRenderTarget(); let label;
      if (sc === fsScene) { const m = fsQuad.material; label = names.get(m) || (m === _cbm ? 'cloudBlur' : 'fs?'); }
      else if (sc === scene) label = 'main'; else label = P.ctx || 'other';
      const w = tgt ? tgt.width : RND.domElement.width, h = tgt ? tgt.height : RND.domElement.height;
      const c0 = I.render.calls, t0 = I.render.triangles, T0 = performance.now(); P.sh = null;
      r0.call(this, sc, cm); fin(tgt);
      const e = {label, w, h, calls: I.render.calls - c0, tris: I.render.triangles - t0, ms: performance.now() - T0};
      if (P.sh) { e.calls -= P.sh.calls; e.tris -= P.sh.tris; e.ms -= P.sh.ms; P.log.push(Object.assign({label: 'shadow', w: sunL.shadow.mapSize.x, h: sunL.shadow.mapSize.y}, P.sh)); }
      P.log.push(e);
    };
    const s0 = RND.shadowMap.render;
    RND.shadowMap.render = function (lights, sc, cm) {
      if (!P.on) return s0.call(this, lights, sc, cm);
      const c0 = I.render.calls, t0 = I.render.triangles, T0 = performance.now();
      s0.call(this, lights, sc, cm); if (I.render.calls > c0) { for (const L of [sunL, sunL2]) if (L.castShadow && L.shadow.map) fin(L.shadow.map); }
      const d = {calls: I.render.calls - c0, tris: I.render.triangles - t0, ms: performance.now() - T0};
      if (d.calls) P.sh = d;
    };
    const ue0 = updateEnv; updateEnv = function (dt, c) { P.ctx = 'env'; try { return ue0(dt, c); } finally { P.ctx = ''; } };
  });
}

// run n frames (whole frame loop) with the instrumentation on; returns {passes: [{label,w,h,calls,tris,ms,n}], total, jsMs}
async function passTable(page, n = 3, o = {}) {
  return page.evaluate(({n, shadows, renderOnly}) => {
    const P = __P, I = RND.info, a0 = I.autoReset, se0 = G.shadowEvery; I.autoReset = false; if (shadows) G.shadowEvery = true;
    const agg = new Map(); let frames = 0, wall = 0;
    try {
      __H.sync();
      for (let f = 0; f < n; f++) { P.log = []; I.reset(); P.on = true; const t0 = performance.now(); if (renderOnly) render(.016); else __H.tick(1); __H.sync(); wall += performance.now() - t0; P.on = false; frames++;
        const fr = new Map();
        for (const e of P.log) { const k = e.label + '@' + e.w + 'x' + e.h; let a = agg.get(k); if (!a) agg.set(k, a = {label: e.label, w: e.w, h: e.h, calls: 0, tris: 0, ms: 0, n: 0, min: 1e9, mc: 0}); a.calls += e.calls; a.tris += e.tris; a.ms += e.ms; a.n++; fr.set(k, (fr.get(k) || 0) + e.ms); }
        for (const [k, v] of fr) { const a = agg.get(k); a.min = Math.min(a.min, v); a.mc++; } }
    } finally { I.autoReset = a0; G.shadowEvery = se0; P.on = false; I.reset(); }
    // ms = the fastest frame for that pass (robust when another process shares the CPUs); avg = mean over the frames it ran in
    const passes = [...agg.values()].map(a => ({label: a.label, size: a.w + 'x' + a.h, perFrame: +(a.n / frames).toFixed(2), calls: Math.round(a.calls / frames), tris: Math.round(a.tris / frames), ms: +a.min.toFixed(1), avg: +(a.ms / a.mc).toFixed(1)}));
    const tot = passes.reduce((s, p) => ({calls: s.calls + p.calls, tris: s.tris + p.tris, ms: s.ms + p.ms}), {calls: 0, tris: 0, ms: 0});
    return {passes, total: {calls: tot.calls, tris: tot.tris, passMs: +tot.ms.toFixed(1), wallMs: +(wall / frames).toFixed(1)}, gfx: SET.gfx, lite: !!G.lite, w: RND.domElement.width, h: RND.domElement.height};
  }, {n, shadows: o.shadows !== false, renderOnly: !!o.renderOnly});
}

function fmtTable(t, title) {
  const L = [];
  L.push(`### ${title} (${t.gfx}${t.lite ? ' lite' : ''}, canvas ${t.w}x${t.h})`);
  L.push('| pass | target | per frame | calls | tris | ms min (swiftshader) | ms avg | share |'); L.push('|---|---|---|---|---|---|---|---|');
  const tot = t.total.passMs || 1;
  for (const p of t.passes.slice().sort((a, b) => b.ms - a.ms)) L.push(`| ${p.label} | ${p.size} | ${p.perFrame} | ${p.calls} | ${p.tris} | ${p.ms} | ${p.avg} | ${(p.ms / tot * 100).toFixed(1)}% |`);
  L.push(`| **total** | | | ${t.total.calls} | ${t.total.tris} | ${t.total.passMs} | (wall avg ${t.total.wallMs}) | |`);
  return L.join('\n');
}

// CDP CPU profile around fn(); returns {totalMs, top: [{fn, at, selfMs}], incl: [{fn, ms}]}
const fs = require('fs');
let THREE_SRC = null;
function threeSnip(line, col) { try { THREE_SRC = THREE_SRC || fs.readFileSync(ROOT + '/three-r170.js', 'utf8').split('\n'); const L = THREE_SRC[line] || ''; return L.slice(Math.max(0, col - 40), col + 70).replace(/\s+/g, ' '); } catch (e) { return ''; } }
async function cpuProfile(page, cdp, fn, arg, o = {}) {
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', {interval: o.interval || 150});
  await cdp.send('Profiler.start');
  const ret = await page.evaluate(fn, arg);
  const {profile} = await cdp.send('Profiler.stop');
  const dt = profile.timeDeltas, samples = profile.samples, self = new Map(); let total = 0;
  const byId = new Map(); for (const n of profile.nodes) byId.set(n.id, n);
  for (let i = 0; i < samples.length; i++) { const d = dt[i] / 1000; total += d; self.set(samples[i], (self.get(samples[i]) || 0) + d); }
  const keyOf = n => { const cf = n.callFrame, url = (cf.url || '').replace(/^.*\//, '').replace(/\?.*$/, ''); return (cf.functionName || '(anon)') + ' ' + url + ':' + (cf.lineNumber + 1) + (url.startsWith('three') ? ':' + cf.columnNumber : ''); };
  const agg = new Map();
  for (const [id, ms] of self) { const n = byId.get(id), k = keyOf(n); let a = agg.get(k); if (!a) agg.set(k, a = {fn: k, selfMs: 0, n}); a.selfMs += ms; }
  const all = [...agg.values()].sort((a, b) => b.selfMs - a.selfMs);
  const idle = all.filter(a => /^\((idle|program|garbage collector)\)/.test(a.fn));
  // inclusive time per function (outermost occurrence only, so recursion is not counted twice)
  const incl = new Map(); const stack = new Set();
  const walk = n => { let t = self.get(n.id) || 0; const k = keyOf(n), top = !stack.has(k); if (top) stack.add(k); for (const c of n.children || []) t += walk(byId.get(c)); if (top) { stack.delete(k); incl.set(k, (incl.get(k) || 0) + t); } return t; };
  walk(profile.nodes[0]);
  const dec = a => { const cf = a.n.callFrame; return /three-r170/.test(cf.url || '') ? ' «' + threeSnip(cf.lineNumber, cf.columnNumber) + '»' : ''; };
  return {ret, totalMs: +total.toFixed(1), special: idle.map(a => ({fn: a.fn, ms: +a.selfMs.toFixed(1)})),
    top: all.filter(a => !/^\((idle|program)\)/.test(a.fn)).slice(0, o.top || 30).map(a => ({fn: a.fn + (o.snip ? dec(a) : ''), selfMs: +a.selfMs.toFixed(1)})),
    incl: [...incl.entries()].filter(([k]) => !/^\((root|idle|program)\)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, o.topIncl || 50).map(([k, v]) => ({fn: k, ms: +v.toFixed(1)}))};
}

module.exports = {H, ROOT, install, passTable, fmtTable, cpuProfile, threeSnip};
