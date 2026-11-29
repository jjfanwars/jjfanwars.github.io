// shared helpers for the loop playtest
const D = '/tmp/claude-0/-home-user-jjfanwars-github-io/ffe53e6e-4e07-5d19-b54f-9ed2a8d6e2fa/scratchpad/lsp';
const H = require(D + '/harness.js');
const ROOT = '/home/user/jjfanwars.github.io';
const OUT = D + '/shots-loop';
const ui = p => p.evaluate(() => {
  const vis = id => { const e = document.getElementById(id); if (!e) return null; const cs = getComputedStyle(e); if (e.classList.contains('hidden') || cs.display === 'none' || +cs.opacity === 0) return null; return e.innerText.replace(/\s+/g, ' ').trim(); };
  const o = {}; for (const id of ['hint', 'hud', 'mis', 'act', 'toast', 'rep', 'rTag', 'fl', 'warpW', 'misL', 'pause', 'bld', 'menu', 'lmTag', 'netBar', 'mapInfo', 'navQ', 'nodeP', 'stInfo']) { const v = vis(id); if (v !== null) o[id] = v.slice(0, 700); }
  const t = document.getElementById('toast'); if (t && !t.classList.contains('on')) delete o.toast;
  return o;
});
const log = (...a) => console.log(...a.map(x => typeof x === 'string' ? x : JSON.stringify(x)));
// install in-page helpers: hint/toast log with game time, run-until loop
const install = p => p.evaluate(() => {
  if (window.__L) return; window.__L = [];
  const sh0 = showHint; showHint = function (t, ms) { __L.push([+G.t.toFixed(1), 'hint', t]); return sh0.apply(this, arguments); };
  const ft0 = flowToast; flowToast = function (h, s) { __L.push([+G.t.toFixed(1), 'toast', h + (s ? ' | ' + s : '')]); return ft0.apply(this, arguments); };
  window.__run = (condSrc, maxFrames, wi) => { const cond = new Function('return (' + condSrc + ')'); const r0 = render; render = function () {}; let n = 0; const t0 = G.t;
    try { while (n < maxFrames) { if (wi != null && !R.warpTo) { const c = warpCap(); let w = Math.min(wi, c.mx), ev = Infinity; if (PRED.air && PRED.air.t > G.t) ev = Math.min(ev, PRED.air.t - G.t); if (PRED.imp && PRED.imp.t > G.t) ev = Math.min(ev, PRED.imp.t - G.t); if (typeof NODE !== 'undefined' && NODE && NODE.t > G.t) ev = Math.min(ev, NODE.t - (NODE.burn || 0) / 2 - 20 - G.t); while (w > 2 && WARPS[w] * 1.2 > ev) w--; if (G.wi < w) { G.wi = w; G.warp = WARPS[w]; } } __H.tick(1, 50); n++; if (cond()) break; } } finally { render = r0; }
    return {frames: n, wallS: +(n * .05).toFixed(1), gameS: +(G.t - t0).toFixed(1), t: +G.t.toFixed(1), hit: cond()}; };
  window.__st = () => { const b = domBody(R.pos), o = R.st === 'fly' ? orbitOf(b) : null, r = v => Number.isFinite(v) ? Math.round(v) : null; return {t: +G.t.toFixed(1), T: R.t0 ? +(G.t - R.t0).toFixed(1) : 0, st: R.st, on: R.on, seat: C.seat, view: C.view, body: b.name, bot: R.bot, lit: !!R.lit, thr: +R.thr.toFixed(2), sas: R.sas, chute: R.chute, fuel: R.fuel.map(f => Math.round(f)), alt: r(R.pos.distanceTo(b.c) - b.R), v: r(relVel(new V3()).length()), ap: o ? r(o.ap) : null, pe: o ? r(o.pe) : null, warp: G.warp, cur: MIS.cur, done: Object.keys(MIS.done), test: !!FLOG.test, paused: !!G.paused}; };
});
const run = (p, cond, maxFrames = 4000, wi = null) => p.evaluate(({cond, maxFrames, wi}) => __run(cond, maxFrames, wi), {cond, maxFrames, wi});
const st = p => p.evaluate(() => __st());
const hints = p => p.evaluate(() => { const l = __L.slice(); __L.length = 0; return l; });
// shot of the game with HUD after putting the camera / terrain / exposure right
async function hudShot(p, file, o = {}) { await H.tick(p, 2, {render: false}); if (o.terrain !== false) await H.buildTerrain(p, 6000); if (o.settle !== false) await H.settle(p); return H.shotPage(p, OUT + '/' + file, {frames: o.frames == null ? 1 : o.frames}); }
// sit in the pilot seat the way a player would: W until the prompt shows, then F
async function sitPilot(p) { return p.evaluate(() => { const r0 = render; render = function () {}; let n = 0; const first = []; try { keys.KeyW = true; while (n < 60 && !(cabinNear() && cabinNear().k === 'sit' && cabinNear().i === 0)) { __H.tick(1, 50); n++; const c = cabinNear(); if (c) first.push(n + ':' + c.t + '@z' + C.pos.z.toFixed(2)); } keys.KeyW = false; } finally { render = r0; } const near = cabinNear(); window.dispatchEvent(new KeyboardEvent('keydown', {code: 'KeyF', key: 'f', bubbles: true})); window.dispatchEvent(new KeyboardEvent('keyup', {code: 'KeyF', key: 'f', bubbles: true})); return {frames: n, near, first, seat: C.seat, pilot: pilot()}; }); }
module.exports = {D, H, ROOT, OUT, ui, log, install, run, st, hints, hudShot, sitPilot};
