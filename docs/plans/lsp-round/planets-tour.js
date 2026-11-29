// Planet art tour: node planets-tour.js [set] [gfx] [w] [h]
// set = all | home | sats | far | <comma list of shot names>
const path = require('path');
const fs = require('fs');
const H = require('./harness.js');
const ROOT = '/home/user/jjfanwars.github.io';
const OUT = path.join(__dirname, 'shots');
const SETN = process.argv[2] || 'all', GFX = process.argv[3] || 'med', W = +(process.argv[4] || 1280), HH = +(process.argv[5] || 720);
const QUERY = process.env.PROPS ? '' : 'noprops';
const log = (...a) => { const s = a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '); console.log(s); fs.appendFileSync(path.join(OUT, 'tour.log'), s + '\n'); };

// installs the custom camera hooks in the page
function install() {
  if (window.__T) return;
  const T = window.__T = {view: null};
  const pc0 = placeCamera;
  placeCamera = function () { if (!T.view) return pc0(); T.view(); };
  // the real game caps exposure at 1.4 for the outside (chase) camera in sunlit space (game.js updateLight); the custom camera has no ship, so do the same here
  const ul0 = updateLight; updateLight = function () { ul0(); if (T.view && !T.raw) { const alt = G.O.distanceTo(PLANET.c) - PLANET.R, c = sunL.color, lit = Math.max(c.r, c.g, c.b); const k = sstep(.05, .4, lit) * sstep(PLANET.atmo * .5, PLANET.atmo * 1.5, alt); G.emS = EMAX.value = lerp(11, 1.4, k); } };
  const Y = new V3(0, 1, 0);
  const basis = () => { const t = new V3().crossVectors(Y, SUN).normalize(), n = new V3().crossVectors(SUN, t).normalize(); return {t, n}; };
  // direction (inertial) at angle `ph` from the sub-solar point, rotated `roll` around the sun axis
  T.dir = (ph, roll) => { const {t, n} = basis(); return SUN.clone().multiplyScalar(Math.cos(ph)).addScaledVector(t, Math.sin(ph) * Math.cos(roll || 0)).addScaledVector(n, Math.sin(ph) * Math.sin(roll || 0)).normalize(); };
  const setCam = (O, target, up, fov) => { G.O.copy(O); cam.position.set(0, 0, 0); const m = new THREE.Matrix4().lookAt(O, target, up); cam.quaternion.setFromRotationMatrix(m); if (fov && Math.abs(cam.fov - fov) > .01) { cam.fov = fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(); };
  // whole-disc view: camera `k` radii from the centre
  T.hero = (bi, k, ph, roll, fov, offY) => { T.view = () => { const b = BODIES[bi], d = T.dir(ph, roll), O = b.c.clone().addScaledVector(d, b.R * k); const tg = b.c.clone(); if (offY) tg.addScaledVector(Y, offY * b.R); setCam(O, tg, Y, fov || 70); }; };
  // low orbit: `alt` metres up, looking along azimuth `az` from the sun's ground direction, pitched down `pitch` (rad)
  T.low = (bi, alt, ph, roll, az, pitch, fov) => { T.view = () => { const b = BODIES[bi], d = T.dir(ph, roll), O = b.c.clone().addScaledVector(d, b.R + alt);
      const s = SUN.clone().addScaledVector(d, -SUN.dot(d)).normalize(), e = new V3().crossVectors(d, s).normalize(), f = s.clone().multiplyScalar(Math.cos(az)).addScaledVector(e, Math.sin(az));
      const look = f.multiplyScalar(Math.cos(pitch)).addScaledVector(d, -Math.sin(pitch)); setCam(O, O.clone().addScaledVector(look, 1000), d, fov || 70); }; };
  // from one body look at another with a long lens
  T.tele = (from, to, fov, k) => { T.view = () => { const a = BODIES[from], b = BODIES[to], d = b.c.clone().sub(a.c).normalize(), side = new V3().crossVectors(Y, d).normalize(); const O = a.c.clone().addScaledVector(d, a.R * (k || 1.3)).addScaledVector(side, a.R * .2); setCam(O, b.c, Y, fov); }; };
  T.off = () => { T.view = null; if (Math.abs(cam.fov - 70) > .01) { cam.fov = 70; cam.updateProjectionMatrix(); } };
  // stand on body bi where the sun is `el` rad above the horizon; face `az` from the sun's ground direction
  T.stand = (bi, el, roll, az, pitch, up) => { T.off(); const b = BODIES[bi]; if (R.on) onFoot(); const dI = T.dir(Math.PI / 2 - el, roll), qi = b.q.clone().invert(), d = dI.clone().applyQuaternion(qi);
    P.body = b; P.pos.copy(d).multiplyScalar(b.R + Math.max(heightAt(b, d.x, d.y, d.z), b.water ? 0 : -1e9) + (up || 0)); P.vel.set(0, 0, 0);
    const sB = SUN.clone().applyQuaternion(qi); const s = sB.addScaledVector(d, -sB.dot(d)).normalize(), e = new V3().crossVectors(d, s).normalize();
    P.fwd.copy(s).multiplyScalar(Math.cos(az)).addScaledVector(e, Math.sin(az)).normalize(); P.pitch = pitch || 0; return {h: heightAt(b, d.x, d.y, d.z), d: d.toArray()}; };
  T.face = (az, pitch) => { const b = P.body, d = P.pos.clone().normalize(), qi = b.q.clone().invert(), sB = SUN.clone().applyQuaternion(qi), s = sB.addScaledVector(d, -sB.dot(d)).normalize(), e = new V3().crossVectors(d, s).normalize();
    P.fwd.copy(s).multiplyScalar(Math.cos(az)).addScaledVector(e, Math.sin(az)).normalize(); P.pitch = pitch || 0; };
}

const B = {home: 0, moon: 1, rust: 2, frost: 3, ember: 4, pebble: 5};
const SHOTS = [];
const add = (name, set, fn, o = {}) => SHOTS.push({name, set, fn, ...o});
// ---- Home
add('home-01-high-orbit', 'home', p => p.evaluate(() => { YE.TESTS.centre(); __T.hero(0, 3.0, .75, .5); }));
add('home-02-high-orbit-b', 'home', p => p.evaluate(() => { __T.hero(0, 3.0, .7, 3.4); }));
add('home-03-far-12R', 'home', p => p.evaluate(() => { __T.hero(0, 12, .9, .3); }));
add('home-04-low-orbit-80km', 'home', p => p.evaluate(() => { __T.low(0, 80000, .6, .5, 1.6, .42); }));
add('home-05-low-orbit-sunward', 'home', p => p.evaluate(() => { __T.low(0, 80000, 1.25, .5, .15, .38); }));
add('home-06-250km-down', 'home', p => p.evaluate(() => { __T.low(0, 250000, .5, 2.2, 1.2, .95); }));
add('home-07-night-limb', 'home', p => p.evaluate(() => { __T.low(0, 120000, 1.95, .5, .0, .45); }));
add('home-10-site-east', 'home', p => p.evaluate(() => { __T.off(); YE.TESTS.centre(); setHour(10); G.noGrav = true; YE.placeAt(-20, 30, 60, 1.35, -.08); }), {foot: 1});
add('home-11-site-west-mountains', 'home', p => p.evaluate(() => { YE.placeAt(-150, 40, 60, -1.45, -.02); }), {foot: 1});
add('home-12-site-ground-horizon', 'home', p => p.evaluate(() => { YE.placeAt(260, 1, 200, 2.4, .02); }), {foot: 1});
add('home-13-coast-3km-up', 'home', p => p.evaluate(() => { YE.placeAt(1500, 2500, 0, -1.2, -.35); }), {foot: 1});
add('home-14-sunset-west', 'home', p => p.evaluate(() => { setHour(17.6); YE.placeAt(-150, 25, 60, -1.5, .05); }), {foot: 1});
add('home-15-peak', 'home', p => p.evaluate(() => { setHour(10); YE.lmWalk('peak', 60); G.noGrav = true; P.pos.multiplyScalar(1 + 8 / P.pos.length()); }), {foot: 1});
add('home-16-desert-or-far-land', 'home', p => p.evaluate(() => { const r = __T.stand(0, .7, 2.2, 1.4, -.05, 300); return r; }), {foot: 1});
// ---- satellites: disc, low orbit, surface (high sun), surface (low sun)
for (const [n, bi] of [['moon', 1], ['rust', 2], ['frost', 3], ['ember', 4], ['pebble', 5]]) {
  add(n + '-01-disc', 'sats', (p, bi) => p.evaluate(bi => { YE.TESTS.centre(); G.noGrav = true; __T.hero(bi, 3.0, .8, .4); }, bi), {bi});
  add(n + '-02-disc-b', 'sats', (p, bi) => p.evaluate(bi => { __T.hero(bi, 2.4, .5, 3.6); }, bi), {bi});
  add(n + '-03-low-orbit', 'sats', (p, bi) => p.evaluate(bi => { const b = BODIES[bi]; __T.low(bi, Math.max(b.R * .12, 2500), 1.0, .6, 1.5, .5); }, bi), {bi});
  add(n + '-04-low-orbit-lowsun', 'sats', (p, bi) => p.evaluate(bi => { const b = BODIES[bi]; __T.low(bi, Math.max(b.R * .05, 1200), 1.38, 2.1, 2.3, .38); }, bi), {bi});
  add(n + '-05-surface-highsun', 'sats', (p, bi) => p.evaluate(bi => __T.stand(bi, 1.0, .9, 1.9, -.02, 0), bi), {bi, foot: 1});
  add(n + '-06-surface-lowsun', 'sats', (p, bi) => p.evaluate(bi => __T.stand(bi, .2, 2.3, 2.2, 0, 0), bi), {bi, foot: 1});
  add(n + '-07-surface-lowsun-b', 'sats', (p, bi) => p.evaluate(bi => { __T.face(.9, -.12); }, bi), {bi, foot: 1, noBuild: 1});
  add(n + '-08-surface-50m-up', 'sats', (p, bi) => p.evaluate(bi => __T.stand(bi, .45, 4.1, 1.7, -.2, 60), bi), {bi, foot: 1});
}
// landmarks
add('rust-10-rover', 'sats', p => p.evaluate(() => { __T.off(); YE.lmWalk('rover', 30); G.noGrav = true; }), {foot: 1});
add('frost-10-geyser', 'sats', p => p.evaluate(() => { __T.off(); YE.lmWalk('geyser', 90); G.noGrav = true; }), {foot: 1});
add('ember-10-fire-rim', 'sats', p => p.evaluate(() => { __T.off(); YE.lmWalk('fire', 400); G.noGrav = true; }), {foot: 1});
add('ember-11-night-lava', 'sats', p => p.evaluate(() => { __T.low(4, 14000, 1.75, .6, 3.0, .5); }), {});
add('ember-12-fire-mountain-orbit', 'sats', p => p.evaluate(() => { __T.view = () => { const b = BODIES[4], f = EMBER.fm.clone().applyQuaternion(b.q), side = new V3().crossVectors(new V3(0, 1, 0), f).normalize(), O = b.c.clone().addScaledVector(f, b.R + 30000).addScaledVector(side, 60000); G.O.copy(O); cam.position.set(0, 0, 0); cam.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(O, b.c.clone().addScaledVector(f, b.R), f)); cam.updateMatrixWorld(); }; }), {});
// ---- far looks (long lens)
add('far-01-moon-from-home', 'far', p => p.evaluate(() => { YE.TESTS.centre(); G.noGrav = true; moonBake(1e9); __T.tele(0, 1, 3.2); }));
add('far-02-rust-from-home', 'far', p => p.evaluate(() => { __T.tele(0, 2, 1.0); }));
add('far-03-frost-from-home', 'far', p => p.evaluate(() => { __T.tele(0, 3, .4); }));
add('far-04-ember-from-home', 'far', p => p.evaluate(() => { __T.tele(0, 4, 1.3); }));
add('far-05-pebble-from-home', 'far', p => p.evaluate(() => { __T.tele(0, 5, .5); }));
add('far-06-home-from-moon', 'far', p => p.evaluate(() => { __T.tele(1, 0, 12); }));
add('far-07-moon-naked-eye-from-home-orbit', 'far', p => p.evaluate(() => { __T.tele(0, 1, 70); }));
add('far-08-moon-4000km', 'far', p => p.evaluate(() => { __T.hero(1, 21, .8, .4, 12); }));
add('far-09-moon-2500km-terrain', 'far', p => p.evaluate(() => { __T.hero(1, 12, .8, .4, 20); }));


// ---- extra set: far-plane clipping, earthrise, night side
add('x-01-ember-from-frost-tele', 'x', p => p.evaluate(() => { YE.TESTS.centre(); G.noGrav = true; __T.tele(3, 4, 1.2); return {distKm: Math.round(BODIES[3].c.distanceTo(BODIES[4].c) / 1000), FAR}; }));
add('x-02-home-from-frost-tele', 'x', p => p.evaluate(() => { __T.tele(3, 0, 4); return {distKm: Math.round(BODIES[3].c.distanceTo(BODIES[0].c) / 1000)}; }));
add('x-03-earthrise-moon', 'x', p => p.evaluate(() => { __T.off(); const b = MOON, qi = b.q.clone().invert(), toHome = b.c.clone().negate().normalize(), sunI = SUN.clone();
  // a spot where Home sits ~18 deg above the horizon and the sun is up: rotate the sub-Home point 72 deg toward the sun side
  const ax = new V3().crossVectors(toHome, sunI).normalize(), dI = toHome.clone().applyAxisAngle(ax, 1.25), d = dI.clone().applyQuaternion(qi);
  P.body = b; P.pos.copy(d).multiplyScalar(b.R + heightAt(b, d.x, d.y, d.z)); P.vel.set(0, 0, 0); const hB = toHome.clone().applyQuaternion(qi); P.fwd.copy(hB).addScaledVector(d, -hB.dot(d)).normalize(); P.pitch = .18;
  return {sunEl: +(Math.asin(dI.dot(sunI)) * 57.3).toFixed(1), homeEl: +(Math.asin(dI.dot(toHome)) * 57.3).toFixed(1)}; }), {foot: 1});
add('x-04-moon-night-side-surface', 'x', p => p.evaluate(() => { __T.off(); const b = MOON, qi = b.q.clone().invert(), dI = __T.dir(2.4, .7), d = dI.clone().applyQuaternion(qi); P.body = b; P.pos.copy(d).multiplyScalar(b.R + heightAt(b, d.x, d.y, d.z)); P.fwd.set(0, 1, 0).addScaledVector(d, -d.y).normalize(); P.pitch = 0; return {sunEl: +(Math.asin(dI.dot(SUN)) * 57.3).toFixed(1)}; }), {foot: 1});
add('x-05-home-low-orbit', 'x', p => p.evaluate(() => { __T.low(0, 80000, .6, .5, 1.6, .42); }));
add('x-06-home-disc', 'x', p => p.evaluate(() => { __T.hero(0, 3.0, .7, 3.4); }));
add('x-07-rust-surface', 'x', p => p.evaluate(() => __T.stand(2, .2, 2.3, 2.2, 0, 0)), {foot: 1});
add('x-08-rust-low-orbit', 'x', p => p.evaluate(() => { const b = BODIES[2]; __T.low(2, 16800, 1.0, .6, 1.5, .5); }));
(async () => {
  fs.mkdirSync(OUT, {recursive: true});
  const want = SHOTS.filter(s => SETN === 'all' || s.set === SETN || SETN.split(',').some(k => s.name.startsWith(k)));
  log('--- tour', SETN, GFX, W + 'x' + HH, 'shots', want.length, new Date().toISOString());
  const g = await H.open({root: ROOT, gfx: GFX, viewport: {width: W, height: HH}, query: QUERY});
  const p = g.page;
  try {
    const st = await H.start(p, {gfx: GFX}); log('start', st.ms, 'ms', st.parts);
    await p.evaluate(install);
    for (const s of want) {
      const t0 = Date.now();
      try {
        const r = await s.fn(p, s.bi);
        await p.evaluate(() => { TAA.gap = 1e9; TAA.reset = true; G.noGrav = true; });
        await H.tick(p, 2, {render: false});
        let bt = null; if (!s.noBuild) bt = await H.buildTerrain(p, s.foot ? 25000 : 15000);
        await H.tick(p, 2, {render: false});
        await H.settle(p);
        const sh = await H.shot(p, path.join(OUT, s.name + '.png'), {frames: GFX === 'low' ? 1 : 3});
        const info = await H.getInfo(p);
        const extra = await p.evaluate(() => ({alt: Math.round(Math.min(...BODIES.map(b => G.O.distanceTo(b.c) - b.R))), built: TERR.built, hour: +hourNow().toFixed(2), chunks: BODIES.map(b => { let n = 0; b.group.traverse(o => { if (o.isMesh && o.visible && o.geometry.attributes.bd && !o.geometry.attributes.wd) n++; }); return n; })}));
        log(s.name, {ms: Date.now() - t0, mean: sh.mean, max: sh.max, dark: sh.dark, terr: bt, calls: info.calls, tris: info.triangles, frameMs: info.frameMs, ...extra, r});
      } catch (e) { log(s.name, 'FAILED', String(e && e.message || e).slice(0, 400)); }
    }
    log('errors', g.errors.slice(0, 10), 'mem', H.memMB());
  } finally { await g.close(); }
})().catch(e => { console.error(e); process.exit(1); });
