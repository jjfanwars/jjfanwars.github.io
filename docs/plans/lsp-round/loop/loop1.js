// Loop playtest part 1: menu -> on foot -> mission list -> pause -> walk to the pad -> hangar -> builder -> pad
const path = require('path');
const D = '/tmp/claude-0/-home-user-jjfanwars-github-io/ffe53e6e-4e07-5d19-b54f-9ed2a8d6e2fa/scratchpad/lsp';
const H = require(D + '/harness.js');
const ROOT = '/home/user/jjfanwars.github.io';
const OUT = D + '/shots-loop';
const ui = p => p.evaluate(() => {
  const vis = id => { const e = document.getElementById(id); if (!e) return null; const cs = getComputedStyle(e); if (e.classList.contains('hidden') || cs.display === 'none' || +cs.opacity === 0) return null; return e.innerText.replace(/\s+/g, ' ').trim(); };
  const o = {}; for (const id of ['hint', 'hud', 'mis', 'act', 'toast', 'rep', 'rTag', 'fl', 'warpW', 'misL', 'pause', 'bld', 'menu', 'cross', 'lmTag', 'netBar', 'mapUI']) { const v = vis(id); if (v !== null) o[id] = v.slice(0, 600); }
  const t = document.getElementById('toast'); if (t && !t.classList.contains('on')) delete o.toast;
  return o;
});
const log = (...a) => console.log(...a.map(x => typeof x === 'string' ? x : JSON.stringify(x)));
(async () => {
  const g = await H.open({root: ROOT, viewport: {width: 1280, height: 720}, clearStorage: true, storage: {}});
  const p = g.page;
  try {
    log('boot ms', g.bootMs);
    // ---- main menu
    await H.tick(p, 1);
    await H.shotPage(p, OUT + '/01-menu.png', {frames: 0});
    log('MENU', await p.evaluate(() => ({text: document.querySelector('#menu .card').innerText, buttons: [...document.querySelectorAll('#menu button')].filter(b => !b.classList.contains('hidden') && b.offsetParent).map(b => b.id + ':' + b.innerText.replace(/\s+/g, ' '))})));
    // ---- play
    const st = await H.start(p);
    log('start', st.ms, st.parts);
    log('ONFOOT ui', await ui(p));
    log('player', await p.evaluate(() => { const s = bodyToSite(P.pos, new V3()); return {x: s.x, y: s.y, z: s.z, pads: site.pads.map(q => q.clone ? [q.x, q.y, q.z] : q), canBoard: canBoard()}; }));
    await H.shotPage(p, OUT + '/02-onfoot-spawn.png');
    // ---- mission list (J)
    await H.key(p, 'KeyJ'); await H.tick(p, 1, {render: false});
    log('J list ui', await p.evaluate(() => ({n: document.querySelectorAll('#misG button').length, items: [...document.querySelectorAll('#misG button')].map(b => b.className.trim() + '|' + b.innerText.replace(/\s+/g, ' ')).slice(0, 40)})));
    await H.shotPage(p, OUT + '/03-mission-list.png', {frames: 0});
    await H.key(p, 'KeyJ'); await H.tick(p, 1, {render: false});
    // ---- pause card
    await H.key(p, 'Escape'); await H.tick(p, 1, {render: false});
    log('PAUSE ui', (await ui(p)).pause);
    await H.shotPage(p, OUT + '/04-pause-onfoot.png', {frames: 0});
    await p.waitForTimeout(500); await H.key(p, 'Escape'); await H.tick(p, 2, {render: false});
    log('after unpause paused=', await p.evaluate(() => G.paused));
    // ---- walk east to the pad: turn right 90 deg, hold W + Shift
    const walk = await p.evaluate(() => {
      const up = P.pos.clone().normalize(); P.fwd.set(1, 0, 0).applyQuaternion(site.q); P.fwd.addScaledVector(up, -P.fwd.dot(up)).normalize();
      keys.KeyW = true; keys.ShiftLeft = true; const t0 = G.t; let n = 0, got = -1; const r0 = render; render = function () {};
      try { while (n < 2400) { __H.tick(1, 50); n++; if (canBoard()) { got = n; break; } } } finally { render = r0; keys.KeyW = false; keys.ShiftLeft = false; }
      const s = bodyToSite(P.pos, new V3()); return {frames: n, seconds: n * .05, gameT: G.t - t0, got, x: s.x, y: s.y, z: s.z, rTag: document.getElementById('rTag').innerText, act: document.getElementById('act').innerText};
    });
    log('WALK to pad (running)', walk);
    await H.buildTerrain(p); await H.settle(p);
    log('AT PAD ui', await ui(p));
    await H.shotPage(p, OUT + '/05-at-pad.png');
    // ---- F: board
    await H.key(p, 'KeyF'); await H.tick(p, 2, {render: false});
    log('BOARDED ui', await ui(p), await p.evaluate(() => ({on: R.on, seat: C.seat, view: C.view, pilot: pilot(), cpos: [C.pos.x, C.pos.y, C.pos.z], near: cabinNear && (() => { try { return JSON.stringify(cabinNear()); } catch (e) { return String(e); } })()})));
    await H.settle(p);
    await H.shotPage(p, OUT + '/06-cabin-standing.png');
    // try pressing Space before sitting (what a new player does)
    await H.key(p, 'Space'); await H.tick(p, 2, {render: false});
    log('SPACE before sitting', await ui(p), await p.evaluate(() => ({st: R.st, lit: R.lit})));
    await H.key(p, 'Digit5'); await H.tick(p, 1, {render: false});
    log('5 before sitting', (await ui(p)).hint);
    // walk to the seat: where is it?
    log('seats', await p.evaluate(() => ({SEATS: SEATS.map(s => ({n: s.name, p: s.p ? [s.p.x, s.p.y, s.p.z] : s})), c: [C.pos.x, C.pos.y, C.pos.z], yaw: C.yaw})));
    // press F right away (where the player stands after boarding)
    await H.key(p, 'KeyF'); await H.tick(p, 2, {render: false});
    log('F right after boarding', await ui(p), await p.evaluate(() => ({seat: C.seat, pilot: pilot(), on: R.on})));
    console.log('errors', g.errors, 'warnings', g.warnings.slice(0, 5));
  } finally { await g.close(); }
})().catch(e => { console.error(e); process.exit(1); });
