// T3: the real page JOINS a room; Node is the relay + host. What a guest's saves and missions do. node t3-guest.js
const D = '/tmp/claude-0/-home-user-jjfanwars-github-io/ffe53e6e-4e07-5d19-b54f-9ed2a8d6e2fa/scratchpad/lsp';
const H = require(D + '/harness.js'), {mockRelay, sleep} = require('./mock.js');
const ROOT = '/home/user/jjfanwars.github.io';
const log = (...a) => console.log(...a.map(x => typeof x === 'string' ? x : JSON.stringify(x)));
const LUCAS = [{k: 'tM'}, {k: 'tM', legs: 1}, {k: 'swift'}, {k: 'dec'}, {k: 'tL'}, {k: 'tL', fins: 1}, {k: 'mule'}];
const station = (id, name) => ({id, name, b: 0, t0: 0, r: [700000, 0, 0], v: [0, 0, 2245], q: [0, 0, 0, 1], visits: 0, mods: [{k: 'hub', p: [0, 0, 0], q: [0, 0, 0, 1], used: []}]});
(async () => {
  const g = await H.open({root: ROOT});
  const p = g.page;
  try {
    // phase 1 (solo, throwaway): fly to orbit to get real snapshots
    await H.start(p, {sky: false}); await H.launch(p);
    const padSnap = await p.evaluate(() => { const s = rocketSnap(); return s; });
    let st;
    for (let i = 0; i < 60; i++) { await p.evaluate(() => { if (G.wi < 2 && !R.warpTo) YE.setWarp(2); }); await H.sim(p, 5); st = await H.state(p); if (st.st !== 'fly' || st.pe > 70000) break; }
    const orb = await p.evaluate(() => { YE.setWarp(0); const s = rocketSnap(); return {s, bytes: JSON.stringify(s).length, T: G.t}; });
    log('solo orbit', {ap: Math.round(st.ap), pe: Math.round(st.pe), t: Math.round(st.t), rsBytes: orb.bytes, rsKeys: Object.keys(orb.s)});
    // phase 2: a clean guest profile with its OWN station and its OWN saved flight, then join
    await p.evaluate(({own}) => { localStorage.clear(); localStorage.setItem('ye-set', JSON.stringify({gfx: 'low', pick: 1, scale: '1', name: 'Guesty'}));
      localStorage.setItem('ye-world', JSON.stringify({v: 1, nameI: 1, list: [own]})); localStorage.setItem('ye-flight', JSON.stringify({v: 1, at: Date.now(), t: 1, st: 'fly', where: 'GUEST OWN SAVE'})); }, {own: station('s-guest', 'Guest Station')});
    const M = await mockRelay(p);
    await p.reload({waitUntil: 'load'}); await p.waitForFunction(() => typeof YE !== 'undefined' && YE.Net);
    log('guest boot', await p.evaluate(() => ({ves: VES.list.map(V => V.name), mis: Object.keys(MIS.done), cont: document.getElementById('cont').textContent})));
    await p.evaluate(() => { document.getElementById('name').value = 'Guesty'; document.getElementById('netCode').value = 'ABCDE'; startOnline('join'); });
    await sleep(400); log('guest -> host', M.take());
    const rs = Object.assign({}, orb.s, {a: 'H', g: 7});
    M.toGuest({t: 'wel', host: 'Hosty', auth: 'H', col: 1, T: orb.T, ship: {parts: LUCAS, name: 'Crew One', paint: {base: '#3366ff'}}, ves: [station('s-host', 'Host Station')], rs});
    await sleep(700);
    log('after wel', await p.evaluate(() => ({on: G.on, role: Net.role, auth: NET.auth, ship: SHIP.name, paint: SHIP.paint.base, st: R.st, bot: R.bot, aboard: R.on, gt: Math.round(G.t), ves: VES.list.map(V => V.name), worldLS: JSON.parse(localStorage.getItem('ye-world')).list.map(s => s.name), shipLS: localStorage.getItem('ye-ship'), flightLS: JSON.parse(localStorage.getItem('ye-flight')).where})));
    // mirrored flight for 6 s of frames: snapshots at 15 Hz would come; send one every 0.5 s with the clock moving
    for (let i = 0; i < 12; i++) { rs.T += .5; M.toGuest(rs); await sleep(30); await H.sim(p, .5); }
    log('after 6 s mirrored (guest aboard)', await p.evaluate(() => ({st: R.st, gt: Math.round(G.t), flog: Object.keys(FLOG).filter(k => FLOG[k] === true), done: Object.keys(MIS.done), flightLS: (() => { const d = JSON.parse(localStorage.getItem('ye-flight') || 'null'); return d && {where: d.where, ship: d.ship && d.ship.name, launch: !!d.launch}; })(), errs: __H.errs.slice(0, 3)})));
    // host's stations change -> 'ves'
    M.toGuest({t: 'ves', l: [station('s-host', 'Host Station'), station('s-host2', 'Host Station 2')]}); await sleep(100);
    log('after ves', await p.evaluate(() => ({ves: VES.list.map(V => V.name), worldLS: JSON.parse(localStorage.getItem('ye-world')).list.map(s => s.name)})));
    // guest NOT aboard: step out (as if they stayed at the Space Centre) and a fresh crew flight goes pad -> orbit
    await p.evaluate(() => { onFoot(); P.body = PLANET; spawnPlayer(); for (const k in MIS.done) delete MIS.done[k]; });
    M.toGuest(Object.assign({}, padSnap, {a: 'H', g: 8, T: rs.T + 1})); await sleep(50); await H.sim(p, .5);
    for (let i = 0; i < 8; i++) { rs.T += .5; M.toGuest(Object.assign({}, rs, {g: 8})); await sleep(30); await H.sim(p, .5); }
    log('guest on the ground while the crew flies', await p.evaluate(() => ({aboard: R.on, st: R.st, flog: Object.keys(FLOG).filter(k => FLOG[k] === true), done: Object.keys(MIS.done), misLS: localStorage.getItem('ye-mis')})));
    // version skew: host launches a design with a part this client does not know, then flies it
    M.toGuest({t: 'ship', parts: [{k: 'tM'}, {k: 'swift'}, {k: 'dec'}, {k: 'tL'}, {k: 'warpdrive'}, {k: 'dec'}, {k: 'xL'}, {k: 'mammoth'}], name: 'Future ship', paint: {}, g: 9}); await sleep(50);
    M.toGuest(Object.assign({}, rs, {g: 9, bot: 0, fu: [80000, 9000, 4000, 0], cm: [0, 0, 0, 0], T: rs.T + 1})); await sleep(50); await p.evaluate(() => { __H.errs.length = 0; }); await H.sim(p, 1);
    log('unknown-part crew ship', await p.evaluate(() => ({ship: SHIP.name, crewShip: NET.crewShip && NET.crewShip.name, stages: STAGES.length, fuelLen: R.fuel.length, bot: R.bot, mass: rocketMass(), comY: R.comY, posOk: isFinite(R.pos.x), errs: __H.errs.slice(0, 2)})));
    log('console errors', g.errors.slice(0, 4));
    // malformed snapshot
    g.errors.length = 0; M.toGuest({t: 'rs', a: 'H', g: 9, T: rs.T + 2, st: 'fly', b: 0, bot: 0}); await sleep(100);
    log('malformed rs ->', g.errors.slice(0, 2).map(s => s.slice(0, 160)));
    // unknown message type
    g.errors.length = 0; M.toGuest({t: 'car', s: {funds: 1}}); await sleep(100); log('unknown type "car" ->', g.errors.length ? g.errors : 'ignored');
    // quit to menu: what is left on disk
    await p.evaluate(() => YE.toMenu()); await sleep(100);
    log('after quit to menu', await p.evaluate(() => ({role: Net.role, cont: document.getElementById('cont').textContent, flightLS: (() => { const d = JSON.parse(localStorage.getItem('ye-flight') || 'null'); return d && {where: d.where, ship: d.ship && d.ship.name}; })(), worldLS: JSON.parse(localStorage.getItem('ye-world')).list.map(s => s.name), ves: VES.list.map(V => V.name), shipMem: SHIP.name, shipLS: localStorage.getItem('ye-ship')})));
  } finally { await g.close(); }
})().catch(e => { console.error(e); process.exit(1); });
