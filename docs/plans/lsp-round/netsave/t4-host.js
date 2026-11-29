// T4: the real page HOSTS a room; Node is the relay + two guests. node t4-host.js
const D = '/tmp/claude-0/-home-user-jjfanwars-github-io/ffe53e6e-4e07-5d19-b54f-9ed2a8d6e2fa/scratchpad/lsp';
const H = require(D + '/harness.js'), {mockRelay, sleep} = require('./mock.js');
const ROOT = '/home/user/jjfanwars.github.io';
const log = (...a) => console.log(...a.map(x => typeof x === 'string' ? x : JSON.stringify(x)));
const station = (id, name, mods) => ({id, name, b: 0, t0: 0, r: [700000, 0, 0], v: [0, 0, 2245], q: [0, 0, 0, 1], visits: 0, mods: (mods || ['hub']).map((k, i) => ({k, p: [0, i * 5, 0], q: [0, 0, 0, 1], used: []}))});
(async () => {
  const g = await H.open({root: ROOT, storage: {'ye-world': {v: 1, nameI: 2, list: [station('s-a', 'Station Alpha', ['hub', 'hab', 'lab']), station('s-b', 'Station Bravo')]}, 'ye-ship': {name: 'Host Own', parts: [{k: 'tL', fins: 1}, {k: 'mule'}], paint: {base: '#112233'}}}});
  const p = g.page;
  try {
    const M = await mockRelay(p);
    await p.reload({waitUntil: 'load'}); await p.waitForFunction(() => typeof YE !== 'undefined' && YE.Net && document.getElementById('load').classList.contains('hidden'));
    await H.start(p, {sky: false, play: '#netHost'});
    await sleep(300);
    log('host up', await p.evaluate(() => ({role: Net.role, code: Net.code, auth: NET.auth, ship: SHIP.name, ves: VES.list.map(V => V.name)})), 'texts', M.texts.slice(0, 3), 'url', M.cur.url.replace(/^.*\/room/, '/room'));
    M.take();
    // guest g1 says hello
    M.asGuest('g1', {t: 'hello', name: 'Guesty<b>!!'}); await sleep(200);
    let out = M.take(); const wel = out.find(x => x.m && x.m.t === 'wel');
    log('wel to', wel.to, 'bytes', wel.bytes, 'keys', Object.keys(wel.m), 'ship keys', Object.keys(wel.m.ship), 'ves[0] keys', Object.keys(wel.m.ves[0]), 'rs keys n', Object.keys(wel.m.rs).length, {host: wel.m.host, auth: wel.m.auth, col: wel.m.col, T: wel.m.T});
    log('peer', await p.evaluate(() => [...Net.peers.values()]));
    // traffic for 2 s of frames
    await H.sim(p, 2); out = M.take(); const by = {}; for (const x of out) { const t = x.m ? x.m.t : '?'; by[t] = by[t] || {n: 0, bytes: 0}; by[t].n++; by[t].bytes += x.bytes; }
    log('host traffic in 2 s of frames (40 frames)', by, 'po sample', out.find(x => x.m.t === 'po').m);
    // a guest with an OLD module table lost Station Alpha on unpack, docks somewhere, and sends its list back
    M.asGuest('g1', {t: 'ves', l: [station('s-b', 'Station Bravo')]}); await sleep(100);
    log('after guest ves', await p.evaluate(() => ({ves: VES.list.map(V => V.name), worldLS: JSON.parse(localStorage.getItem('ye-world')).list.map(s => s.name)})), 'relayed', M.take().filter(x => x.m.t === 'ves').length);
    // guest launches "for the crew" while the host stands at the Space Centre
    M.asGuest('g1', {t: 'ship', parts: [{k: 'tM'}, {k: 'hopper'}], name: 'Guest Design', paint: {base: '#ff00ff'}, g: 3}); await sleep(100);
    log('after guest ship', await p.evaluate(() => ({ship: SHIP.name, parts: SHIP.parts.map(x => x.k), st: R.st, shipLS: JSON.parse(localStorage.getItem('ye-ship')).name})));
    // guest takes the pilot seat
    M.asGuest('g1', {t: 'authReq'}); await sleep(100); out = M.take();
    log('authReq ->', out.filter(x => x.m.t === 'auth' || x.m.t === 'authNo').map(x => x.m), 'host auth now', await p.evaluate(() => NET.auth));
    // the guest pilot flies: snapshots drive the host's rocket AND clock
    const snap = await p.evaluate(() => { const s = rocketSnap(); return s; });
    const up = await p.evaluate(() => { const u = SITE.clone().applyQuaternion(PLANET.q); const r = PLANET.R + 90000; const e = new V3(0, 1, 0).cross(u).normalize().multiplyScalar(Math.sqrt(PLANET.GM / r)); return {pos: u.multiplyScalar(r).toArray(), vel: e.toArray()}; });
    const fly = Object.assign({}, snap, {a: 'g1', g: 4, st: 'fly', T: 500000, pos: up.pos, vel: up.vel, lit: false, thr: 0, bot: 0});
    await p.evaluate(() => { for (const k in MIS.done) delete MIS.done[k]; board(); });
    for (let i = 0; i < 12; i++) { fly.T += .5; M.asGuest('g1', fly); await sleep(30); await H.sim(p, .5); }
    log('host mirrors the guest pilot', await p.evaluate(() => ({gt: Math.round(G.t), st: R.st, isAuth: isAuth(), clockMine: clockMine(), done: Object.keys(MIS.done), flightLS: (() => { const d = JSON.parse(localStorage.getItem('ye-flight') || 'null'); return d && {where: d.where, t: Math.round(d.t), ship: d.ship.name}; })(), launch: !!YE.LAUNCH})));
    // warp request from the non-pilot host goes to the guest pilot
    await p.evaluate(() => YE.setWarp(3)); await sleep(50); log('host asks for warp ->', M.take().filter(x => x.m.t === 'warp'));
    // host-only flow: host ends the flight while a guest pilots
    log('canBoss', await p.evaluate(() => canBoss()));
    // second guest: an own ship
    M.asGuest('g2', {t: 'hello', name: 'Two'}); await sleep(100); M.take();
    M.asGuest('g2', {t: 'od', name: 'Solo', parts: [{k: 'tL'}, {k: 'mule'}], paint: {}, g: 1, sl: 1}); M.asGuest('g2', Object.assign({}, snap, {t: 'os', g: 1, wc: 2, wy: 'engine burning'})); await sleep(100); await H.sim(p, .2);
    log('own ship ghost', await p.evaluate(() => [...NET.ships].map(([id, s]) => ({id, d: s.d && s.d.name, hasSnap: !!s.s, built: !!s.g}))), 'relayed types', [...new Set(M.take().map(x => x.m.t))]);
    // bad designs over the wire
    M.asGuest('g2', {t: 'od', name: 'Big', parts: Array.from({length: 61}, () => ({k: 'tL'})), paint: {}, g: 2, sl: 1});
    M.asGuest('g2', {t: 'od', name: 'NaN', parts: [{k: 'tL', side: {n: 2, parts: [{k: 'bay', cargo: 'bogus'}, {k: 'flea'}]}}, {k: 'mule'}], paint: {}, g: 3, sl: 1}); await sleep(100);
    M.asGuest('g2', Object.assign({}, snap, {t: 'os', g: 3, wc: 9, wy: ''})); await sleep(50); g.errors.length = 0; await p.evaluate(() => { __H.errs.length = 0; }); await H.sim(p, .2);
    log('NaN design ghost', await p.evaluate(() => [...NET.ships].map(([id, s]) => ({id, d: s.d && s.d.name, comY: s.comY, built: !!s.g}))), g.errors.slice(0, 2).map(s => s.slice(0, 200)), await p.evaluate(() => __H.errs.slice(0, 2)));
    // guest leaves
    M.text(JSON.stringify({c: 'leave', id: 'g1'})); await sleep(100);
    log('g1 left', await p.evaluate(() => ({auth: NET.auth, peers: Net.peers.size, isAuth: isAuth()})), M.take().map(x => x.m.t));
    // 5th guest
    for (const id of ['g3', 'g4', 'g5']) M.asGuest(id, {t: 'hello', name: id}); await sleep(100); M.take(); M.asGuest('g6', {t: 'hello', name: 'six'}); await sleep(100);
    log('5th guest ->', M.take().filter(x => x.to === 'g6').map(x => x.m), 'peers', await p.evaluate(() => Net.peers.size));
    log('errors', g.errors.slice(0, 5));
  } finally { await g.close(); }
})().catch(e => { console.error(e); process.exit(1); });
