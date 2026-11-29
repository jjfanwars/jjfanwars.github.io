// T1: boot with broken / future saves. node t1-boot.js
const D = '/tmp/claude-0/-home-user-jjfanwars-github-io/ffe53e6e-4e07-5d19-b54f-9ed2a8d6e2fa/scratchpad/lsp';
const H = require(D + '/harness.js');
const ROOT = '/home/user/jjfanwars.github.io';
const log = (...a) => console.log(...a.map(x => typeof x === 'string' ? x : JSON.stringify(x)));
(async () => {
  const storage = {
    'ye-ship': {name: 'Future', parts: [{k: 'tM'}, {k: 'warpdrive'}, {k: 'mule'}], paint: {base: '#00ff00'}},
    'ye-ships': {'Old array': [{k: 'tL', fins: 1}, {k: 'mule'}], 'New obj': {parts: [{k: 'tL'}, {k: 'mule'}], paint: {base: '#ff0000'}}, 'Future': {parts: [{k: 'warpdrive'}]}, 'Null': null, 'Str': 'x', 'Opt': {parts: [{k: 'tL', len: 2, opt: {a: 1}}, {k: 'mule', thrustLimit: .5}]}},
    'ye-world': {v: 1, nameI: 3, list: [
      {id: 's-ok', name: 'Station OK', b: 0, t0: 0, r: [700000, 0, 0], v: [0, 0, 2245], q: [0, 0, 0, 1], visits: 2, mods: [{k: 'hub', p: [0, 0, 0], q: [0, 0, 0, 1], used: []}]},
      {id: 's-newmod', name: 'Station NewMod', b: 0, t0: 0, r: [710000, 0, 0], v: [0, 0, 2230], q: [0, 0, 0, 1], mods: [{k: 'hub', p: [0, 0, 0], q: [0, 0, 0, 1], used: []}, {k: 'reactor', p: [0, 4, 0], q: [0, 0, 0, 1], used: [true]}]},
      {id: 's-body9', name: 'Station Body9', b: 9, t0: 0, r: [300000, 0, 0], v: [0, 0, 400], q: [0, 0, 0, 1], mods: [{k: 'hub', p: [0, 0, 0], q: [0, 0, 0, 1], used: []}]},
      {id: 's-nomods', name: 'Station NoMods', b: 1, t0: 0, r: [300000, 0, 0], v: [0, 0, 400], q: [0, 0, 0, 1], mods: []}]},
    'ye-mis': {done: {hop: true, ghost: true}, cur: 'ghost', best: {ghost: 3}},
    'ye-sci': 'garbage{',
    'ye-flight': {v: 2, at: Date.now(), t: 100, st: 'fly', where: 'In orbit'},
  };
  const g = await H.open({root: ROOT, storage});
  const p = g.page;
  try {
    log('--- boot A');
    log(await p.evaluate(() => ({ship: SHIP.name, parts: SHIP.parts.map(x => x.k), paint: SHIP.paint.base, ves: VES.list.map(V => V.id + ':' + V.b + ':' + V.mods.map(m => m.k).join('+')), nameI: VES.nameI,
      mis: JSON.stringify(MIS), sci: JSON.stringify(SCI), cont: !document.getElementById('cont').classList.contains('hidden'), contTxt: document.getElementById('cont').textContent, misSum: document.getElementById('misSum').textContent,
      rawShip: localStorage.getItem('ye-ship').slice(0, 80), rawWorld: JSON.parse(localStorage.getItem('ye-world')).list.length})));
    log('errors', g.errors);
    await H.start(p);
    log('--- after start');
    log(await p.evaluate(() => ({misCard: document.getElementById('mis') ? document.getElementById('mis').innerText.slice(0, 200) : null, cur: MIS.cur})));
    await H.sim(p, 1);
    log('after 1 s sim: cur', await p.evaluate(() => MIS.cur), 'errs', await p.evaluate(() => __H.errs));
    // builder: saved designs
    log('--- builder');
    const r = await p.evaluate(() => { YE.bldOpen(); const sel = document.getElementById('bldLoad'); const opts = [...sel.options].map(o => o.value); const out = {opts};
      for (const v of opts.filter(v => v.startsWith('s:'))) { BLD.parts = [{k: 'MARK'}]; sel.value = v; let err = null; try { sel.onchange(); } catch (e) { err = String(e); } out[v] = {parts: JSON.stringify(BLD.parts), paint: BLD.paint.base, err}; }
      return out; });
    log(r);
    // nested option object: is it shared between clones?
    log('--- cloneParts aliasing');
    log(await p.evaluate(() => { const a = [{k: 'tL', opt: {a: 1}, side: {n: 2, parts: [{k: 'cone', opt: {z: 1}}, {k: 'flea'}]}}]; const b = cloneParts(a); b[0].opt.a = 2; b[0].side.parts[0].opt.z = 9; b[0].side.n = 3; return {a: JSON.stringify(a)}; }));
    // does vesSave now drop the two skipped stations for good?
    log('--- vesSave after a skipped load');
    log(await p.evaluate(() => { YE.bldClose(); const before = JSON.parse(localStorage.getItem('ye-world')).list.map(s => s.id); const V = VES.list[0]; V.visits++; vesSave(); const after = JSON.parse(localStorage.getItem('ye-world')).list.map(s => s.id); return {before, after}; }));
    // bldSaveCur after a rejected ye-ship: the unknown design is overwritten when?
    log('--- ye-ship after boot (untouched until a launch):', await p.evaluate(() => localStorage.getItem('ye-ship').slice(0, 60)));
    // partOk edge cases
    log('--- partOk / shipLayout edge cases');
    log(await p.evaluate(() => { const T = {
        sideNoN: [{k: 'tL', side: {parts: [{k: 'cone'}, {k: 'flea'}]}}, {k: 'mule'}],
        sideN99: [{k: 'tL', side: {n: 99, parts: [{k: 'cone'}, {k: 'flea'}]}}, {k: 'mule'}],
        sideEmpty: [{k: 'tL', side: {n: 2, parts: []}}, {k: 'mule'}],
        sideBayBogus: [{k: 'tL', side: {n: 2, parts: [{k: 'bay', cargo: 'bogus'}, {k: 'flea'}]}}, {k: 'mule'}],
        bayNoCargo: [{k: 'bay'}, {k: 'tL'}, {k: 'mule'}],
        empty: [],
        topNotFirst: [{k: 'tL'}, {k: 'cone', top: 1}, {k: 'mule'}],
        nullPart: [null, {k: 'tL'}],
        strPart: ['tL'],
        protoKey: [{k: 'constructor'}], toStr: [{k: 'toString'}],
        n200: Array.from({length: 200}, () => ({k: 'tL'})).concat([{k: 'mule'}]) };
      const out = {}; for (const k in T) { let ok = null, lay = null, err = null; try { ok = !!T[k].every(partOk); } catch (e) { ok = 'throws ' + e.message; } if (ok === true) { try { const st = shipLayout(T[k]); lay = st.length + ' stages' + (st.some(S => !isFinite(S.dry) || !isFinite(S.fuel)) ? ' NaN' : ''); const s = YE.shipStats(st); lay += ', dv ' + (s.rows[0] ? Math.round(s.rows[0].dv) : '-'); } catch (e) { err = String(e).slice(0, 120); } } out[k] = {ok, lay, err}; } return out; }));
    log('errors', g.errors, await p.evaluate(() => __H.errs));
  } finally { await g.close(); }
})().catch(e => { console.error(e); process.exit(1); });
