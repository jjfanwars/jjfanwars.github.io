// Feasibility pokes (page-only monkey patches, repo untouched): rocket mesh counts, 6 side boosters, proposed new parts, steel finish in the builder.
const path = require('path');
const H = require('../harness.js');
const ROOT = '/home/user/jjfanwars.github.io';
const OUT = path.join(__dirname, 'out');
(async () => {
  const g = await H.open({root: ROOT, viewport: {width: 1280, height: 720}});
  const p = g.page;
  try {
    // 1. mesh counts of the real flight rocket per preset (boot() has built the site, so resetRocket works from the menu)
    const mc = await p.evaluate(() => { const out = {}; for (const k of ['Lucas I', 'Hopper', 'Atlas Pro', 'Mega Lifter', 'Station Hauler']) { YE.shipApply(SHIP_PRESETS[k], k); resetRocket(); const per = R.sg.map((gr, i) => { let m = 0, t = 0, mats = new Set(); gr.traverse(o => { if (o.isMesh || o.isLineSegments) { m++; mats.add(o.material.uuid); const gg = o.geometry; t += (gg.index ? gg.index.count : gg.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); } }); return [STAGES[i].name, m, mats.size, Math.round(t)]; }); out[k] = {per, total: per.reduce((a, x) => a + x[1], 0), tris: per.reduce((a, x) => a + x[3], 0)}; } return out; });
    for (const k in mc) console.log('MESHES', k, JSON.stringify(mc[k]));
    // 2. six side boosters: patch the clamp in sideStage (page only)
    const six = await p.evaluate(() => { const src = String(sideStage); if (!src.includes('2, 4)')) return {err: 'clamp not found'}; sideStage = eval('(' + src.replace('2, 4)', '2, 6)') + ')');
      const mk = (core, pre, n) => [{k: 'tL'}, {k: 'swift'}, {k: 'dec'}, {k: core, side: {n, parts: SIDE_PRESETS[pre].parts.map(q => ({...q}))}}, {k: core === 'xL' ? 'mammoth' : core === 'hL' ? 'titan' : 'mule'}];
      const rows = []; for (const [core, pre] of [['tXL', 'hammer'], ['tXL', 'thumper'], ['tXL', 'liquid'], ['hL', 'thumper'], ['hL', 'kraken'], ['xL', 'kraken'], ['xL', 'thumper']]) for (const n of [4, 6, 8]) { sideStage = eval('(' + src.replace('2, 4)', '2, 8)') + ')'); const st = shipLayout(mk(core, pre, n)), S = st.find(x => x.side), s = shipStats(st); const gap = 2 * S.side.off * Math.sin(Math.PI / n) - 2 * S.rs; rows.push([core, pre, n, 'off ' + S.side.off.toFixed(2), 'gap ' + gap.toFixed(2), 'twr ' + s.rows[0].twr.toFixed(2), 'dv ' + Math.round(s.tot)]); }
      sideStage = eval('(' + src.replace('2, 4)', '2, 6)') + ')'); return rows; });
    console.log('SIX', JSON.stringify(six));
    // 3. proposed parts (data only) through the existing code paths
    const np = await p.evaluate(() => { const add = (k, o) => { PARTS[k] = Object.assign({k}, o); const q = PARTS[k]; if (q.cat === 'tank') q.dry = Math.round(q.fuel * .08 / 10) * 10; if (q.cat === 'engine') q.h = q.mount + q.bl; };
      add('coneX', {cat: 'struct', name: 'Nose cone XXL', r: 2.5, h: 4.6, dry: 520, nose: true, desc: '5 m nose cone'});
      add('rhino', {cat: 'engine', name: 'Rhino', gim: .05, r: 1.9, mount: 1.2, bl: 2.6, rT: .34, rE: 1.25, dry: 1900, thrust: 420000, ispS: 215, ispV: 348, hot: 0, desc: 'Big upper stage engine, 3.8 m'});
      add('bayS', {cat: 'cargo', name: 'Small cargo bay', r: 1.25, h: 3.4, dry: 420, desc: 'Carries a small payload'});
      MODULES.sat = {k: 'sat', name: 'Satellite', m: 900, L: 2.4, w: .9, desc: 'A little satellite'};
      const out = {}; const T = (nm, parts) => { try { const st = shipLayout(parts), s = shipStats(st); out[nm] = {mass: Math.round(s.mass), dv: Math.round(s.tot), rows: s.rows.map(r => [r.S.name, Math.round(r.dv), +r.twr.toFixed(2), Math.round(r.burn)]), warn: st.flatMap(S => S.warn)}; } catch (e) { out[nm] = 'ERR ' + e.message; } };
      T('Heavy (swift upper, today)', SHIP_PRESETS['Heavy']); T('Heavy 3.8 upper + rhino', [{k: 'hM'}, {k: 'rhino'}, {k: 'dec'}, {k: 'hL'}, {k: 'hM', fins: 1}, {k: 'titan'}]);
      T('Mega: xM + rhino upper', [{k: 'hM', legs: 1}, {k: 'rhino'}, {k: 'dec'}, {k: 'xL'}, {k: 'xL', bigfins: 1, side: {n: 2, parts: [{k: 'coneX'}, {k: 'xL'}, {k: 'mammoth'}]}}, {k: 'mammoth'}]);
      T('Sat launcher (bayS)', [{k: 'bayS', cargo: 'cupola'}, {k: 'tM'}, {k: 'swift'}, {k: 'dec'}, {k: 'tL'}, {k: 'tL', fins: 1}, {k: 'mule'}]);
      return out; });
    console.log('NEWPARTS', JSON.stringify(np));
    // builder: draw the new parts + 6 boosters
    await p.evaluate(() => { document.getElementById('menuBld').click(); bldSet([{k: 'bayS', cargo: 'cupola'}, {k: 'hM'}, {k: 'rhino'}, {k: 'dec'}, {k: 'xL'}, {k: 'xL', bigfins: 1, side: {n: 6, parts: [{k: 'coneL'}, {k: 'tXL'}, {k: 'mule'}]}}, {k: 'mammoth'}], 'Six pack'); BLD.sel = -9; bldHl(); BLD.dist = BLD.tdist = 95; BLD.cy = BLD.tcy = 22; BLD.pitch = .35; });
    await H.tick(p, 3);
    console.log('SIXB', JSON.stringify(await p.evaluate(() => ({stages: BLD.st.map(S => [S.name, S.side ? S.side.n : 0, Math.round(S.dry), S.fuel, S.thrust]), warn: [...document.querySelectorAll('#bldNum .bwarn div')].map(d => d.textContent.trim()), cat: !!document.querySelector('[data-add="rhino"]')}))));
    await H.shotPage(p, path.join(OUT, 'bld-9-sixpack.png'), {frames: 2});
    // 4. steel finish: metalness on the tank materials, with and without an environment in the builder scene
    await p.evaluate(() => { bldSet(SHIP_PRESETS['Lucas I'], 'Steel'); BLD.paint.base = '#d9dde2'; BLD.paint.pat = 'plain'; bldRebuild(); for (const k in TANKM) { TANKM[k].metalness = .9; TANKM[k].roughness = .28; } BLD.dist = BLD.tdist = 46; });
    await H.tick(p, 2); await H.shot(p, path.join(OUT, 'bld-10-steel-noenv.png'), {canvas: '#bldC', frames: 1});
    const env = await p.evaluate(() => { try { const pm = new THREE.PMREMGenerator(BLD.rnd), sc = new THREE.Scene(); sc.background = new THREE.Color(0xdfe6ee); const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 16, 8), new THREE.MeshBasicMaterial({side: THREE.BackSide, vertexColors: true})); const pos = dome.geometry.attributes.position, col = new Float32Array(pos.count * 3); for (let i = 0; i < pos.count; i++) { const t = pos.getY(i) / 50 * .5 + .5, c = t > .5 ? [.75 + .25 * t, .85 + .15 * t, 1] : [.55 * t * 2 + .12, .52 * t * 2 + .12, .5 * t * 2 + .12]; col.set(c, i * 3); } dome.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3)); sc.add(dome);
        const t0 = performance.now(); BLD.scene.environment = pm.fromScene(sc, .04).texture; pm.dispose(); return {ok: true, ms: Math.round(performance.now() - t0)}; } catch (e) { return {err: e.message}; } });
    console.log('ENV', JSON.stringify(env));
    await H.tick(p, 2); await H.shot(p, path.join(OUT, 'bld-11-steel-env.png'), {canvas: '#bldC', frames: 1});
    console.log('errors', JSON.stringify(g.errors));
  } finally { await g.close(); }
})().catch(e => { console.error(e); process.exit(1); });
