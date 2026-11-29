// node p11-cpu.js <gfx> <scene> [what] : cost of each pass and of each ablation as CPU time of the GPU process (swiftshader = software rasteriser).
// CPU time, not wall time: another agent's browser shares the 4 cores, which inflates wall time by 30-100% but barely changes the CPU time a pass needs.
// Still a PROXY for a real GPU: it ranks shader work x pixels (plus vertex work), it does not predict milliseconds on a laptop.
const fs = require('fs'), path = require('path');
const {H, ROOT} = require('./lib.js'); const {pageSetup, ABL} = require('./abl.js');
const gfx = process.argv[2] || 'med', sceneName = process.argv[3] || 'site', what = (process.argv[4] || 'passes,abl').split(','), filter = process.argv[5] ? new RegExp(process.argv[5]) : null;
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, {recursive: true});
const stat = pid => { const s = fs.readFileSync(`/proc/${pid}/stat`, 'utf8'); const r = s.slice(s.lastIndexOf(')') + 2).split(' '); return {ppid: +r[1], ms: (+r[11] + +r[12]) * 10}; };
function gpuPid() { for (const d of fs.readdirSync('/proc')) { if (!/^\d+$/.test(d)) continue; let cmd = ''; try { cmd = fs.readFileSync(`/proc/${d}/cmdline`, 'utf8'); } catch (e) { continue; } if (!cmd.includes('--type=gpu-process')) continue;
    let p = +d, ok = false; for (let i = 0; i < 6 && p > 1; i++) { try { p = stat(p).ppid; } catch (e) { break; } if (p === process.pid) { ok = true; break; } } if (ok) return +d; } return 0; }

const EXTRA = [
  ['A atmo: no march when the view ray through the air is shorter than 60 m (walls, cabin, the rocket in close-up)', () => { __A.patchSM(atmoM, s => __A.rep(s, 'else if (t1 > t0) { vec3 ins = scatter', 'else if (t1 - t0 > 60.) { vec3 ins = scatter')); return __A.changed; }],
  ['G terrain: texture taps only for materials that have weight here (> 1%): the proposed tap diet, same picture', () => { __A.patchOBC([terrMat, ...SATS.map(b => b.mat)], s => {
      s = __A.rep(s, 'vec3 dt = tdet(tC0, aC0) * tW.x + tdet(tC1, aC1) * tW.y + tdet(tC2, aC2) * tW.z + tdet(tC3, aC3) * tW.w;', 'vec3 dt = vec3(0.); if (tW.x > .01) dt += tdet(tC0, aC0) * tW.x; if (tW.y > .01) dt += tdet(tC1, aC1) * tW.y; if (tW.z > .01) dt += tdet(tC2, aC2) * tW.z; if (tW.w > .01) dt += tdet(tC3, aC3) * tW.w;');
      return __A.rep(s, 'vec3 nm = (texture2D(tN0, vTu).xyz * 2. - 1.) * tW.x + (texture2D(tN1, vTu).xyz * 2. - 1.) * tW.y + (texture2D(tN2, vTu).xyz * 2. - 1.) * tW.z + (texture2D(tN3, vTu).xyz * 2. - 1.) * tW.w;', 'vec3 nm = vec3(0.); if (tW.x > .01) nm += (texture2D(tN0, vTu).xyz * 2. - 1.) * tW.x; if (tW.y > .01) nm += (texture2D(tN1, vTu).xyz * 2. - 1.) * tW.y; if (tW.z > .01) nm += (texture2D(tN2, vTu).xyz * 2. - 1.) * tW.z; if (tW.w > .01) nm += (texture2D(tN3, vTu).xyz * 2. - 1.) * tW.w;'); }); }],
  ['G terrain: normal-map taps off only (colour taps kept)', () => { __A.patchOBC([terrMat], s => __A.rep(s, 'if (hiQ > .5 && tFd > 0.)', 'if (false)')); }],
  ['G terrain: colour taps off only (normal maps kept)', () => { __A.patchOBC([terrMat], s => __A.rep(s, 'if (tFd > 0.) { vec3 dt', 'if (false) { vec3 dt')); }],
  ['G terrain: the 64 m second-scale colour tap dropped (4 taps fewer)', () => { __A.patchOBC([terrMat], s => __A.rep(s, 'vec3 c = texture2D(t, vTu).rgb * .65 + texture2D(t, vTu * .125).rgb * .35;', 'vec3 c = texture2D(t, vTu).rgb;')); }],
  ['F terrain: fragment shader cut to vertex colour (vertex shader, varyings, triangles and log depth all kept): the pure per-pixel share', () => { __A.patchOBC([terrMat, ...SATS.map(b => b.mat)], s => { const k = s.lastIndexOf('void main() {'); return k < 0 ? s : s.slice(0, k) + 'void main() { gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5; gl_FragColor = vec4(vColor.rgb, 1.); return;' + s.slice(k + 13); }); }],
  ['F water: fragment shader cut to a constant (the rest kept)', () => { __A.patchOBC([waterMat], s => { const k = s.lastIndexOf('void main() {'); return k < 0 ? s : s.slice(0, k) + 'void main() { gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5; gl_FragColor = vec4(.01, .03, .05, 1.); return;' + s.slice(k + 13); }); }],
  ['F flora: basic material (triangles kept): how much of the trees is shading, how much is triangle throughput', () => { const bm = new THREE.MeshBasicMaterial({vertexColors: true}), l = []; WLD.gFl.traverse(o => { if (o.isMesh) l.push([o, o.material]); }); for (const [o] of l) o.material = bm; __A.undo.push(() => { for (const [o, m] of l) o.material = m; bm.dispose(); }); return l.length; }],
  ['F everything lit -> one cheap unlit material per mesh (triangles kept): the whole per-pixel + per-vertex shading share of the main pass', () => { const bm = new THREE.MeshBasicMaterial({vertexColors: false, color: 0x808080}), l = []; scene.traverse(o => { if (o.isMesh && o.material && !Array.isArray(o.material) && (o.material.isMeshStandardMaterial || o.material.isMeshPhongMaterial || o.material.isMeshLambertMaterial) && !o.material.transparent) l.push([o, o.material]); }); for (const [o] of l) o.material = bm; __A.undo.push(() => { for (const [o, m] of l) o.material = m; bm.dispose(); }); return l.length; }],
  ['W sea floor under deep water hidden (chunks whose highest point is below -10 m)', () => { const l = []; const walk = n => { if (n.mesh && n.mesh.visible) { const hs = n.mesh.geometry.attributes.hs.array; let hi = -1e9; for (let i = 0; i < 1089; i++) if (hs[i * 2] > hi) hi = hs[i * 2]; if (hi < -10) l.push(n.mesh); } if (n.kids) for (const k of n.kids) walk(k); }; for (const r of PLANET.roots) walk(r);
    const bm = new THREE.MeshBasicMaterial({colorWrite: false, depthWrite: false, depthTest: false}); bm.visible = false; for (const m of l) { m.userData._m = m.material; m.material = bm; } __A.undo.push(() => { for (const m of l) m.material = m.userData._m; }); return l.length; }],
  ['S flat terrain chunks out of the shadow map (height range under 5% of the chunk size, or under water)', () => { const l = []; const walk = n => { if (n.mesh && n.mesh.castShadow) { const hs = n.mesh.geometry.attributes.hs.array; let hi = -1e9, lo = 1e9; for (let i = 0; i < 1089; i++) { const v = hs[i * 2]; if (v > hi) hi = v; if (v < lo) lo = v; } if ((hi - lo) / (n.size / 1.15) < .05 || hi < -1.5) l.push(n.mesh); } if (n.kids) for (const k of n.kids) walk(k); }; for (const r of PLANET.roots) walk(r);
    for (const m of l) m.castShadow = false; __A.undo.push(() => { for (const m of l) m.castShadow = true; }); return l.length; }],
  ['L unused lights really removed (sunL2 when it casts nothing, lights with intensity 0): fewer light loops in every lit shader', () => { const l = []; scene.traverse(o => { if (o.isLight && o.visible && (o.intensity === 0) && !(o === sunL2 && sunL2.castShadow)) l.push(o); }); for (const o of l) o.visible = false; __A.undo.push(() => { for (const o of l) o.visible = true; }); return l.map(o => o.type).join(','); }],
  ['M skirts one-sided (index count 15360 -> 13824 per chunk; here: drawRange cut as a stand-in, drops the last skirt edge and a half)', () => { const l = []; for (const b of BODIES) b.group.traverse(o => { if (o.isMesh && o.geometry.index && o.geometry.index.count === 15360) l.push(o.geometry); }); for (const g of l) g.setDrawRange(0, 13824); __A.undo.push(() => { for (const g of l) g.setDrawRange(0, Infinity); }); return l.length; }],
  ['M terrain chunks: every other one hidden (what halving the chunk count is worth)', () => { const l = []; let i = 0; PLANET.group.traverse(o => { if (o.isMesh && o.material === terrMat && o.visible && (i++ & 1)) l.push(o); }); for (const o of l) o.visible = false; __A.undo.push(() => { for (const o of l) o.visible = true; }); return l.length; }],
  ['Q anisotropy 8 -> 1 on the ground textures', () => { const l = []; for (const k in TX) { l.push([TX[k], TX[k].anisotropy]); TX[k].anisotropy = 1; TX[k].needsUpdate = true; } __A.undo.push(() => { for (const [t, a] of l) { t.anisotropy = a; t.needsUpdate = true; } }); return l.length; }],
  ['Q shadow filter PCFSoft -> PCF (recompiles)', () => { const t = RND.shadowMap.type; RND.shadowMap.type = THREE.PCFShadowMap; scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; }); __A.undo.push(() => { RND.shadowMap.type = t; scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; }); }); return t; }],
  ['Q no sky reflections (scene.environment off; recompiles)', () => { const e = scene.environment; scene.environment = null; __A.undo.push(() => { scene.environment = e; }); return !!e; }],
];

(async () => {
  const g = await H.open({root: ROOT, gfx}); const p = g.page; const res = {gfx, scene: sceneName, rows: []};
  const T0 = Date.now(), lap = s => console.error(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${s}`);
  const save = () => fs.writeFileSync(path.join(OUT, `p11-${gfx}-${sceneName}.json`), JSON.stringify(res, null, 1));
  try {
    const pid = gpuPid(); if (!pid) throw new Error('gpu process not found'); lap('gpu pid ' + pid);
    // CPU ms of the GPU process per repetition of fn (a string of page code); returns {cpu, wall}
    const cost = async (code, reps) => { await p.evaluate(() => __H.sync()); const c0 = stat(pid).ms, t0 = Date.now(); await p.evaluate(({code, reps}) => { const f = (0, eval)('(function(){' + code + '})'); for (let i = 0; i < reps; i++) f(); __H.sync(); }, {code, reps}); return {cpu: (stat(pid).ms - c0) / reps, wall: (Date.now() - t0) / reps}; };
    const med = async (code, reps, n = 3) => { const a = []; for (let i = 0; i < n; i++) a.push(await cost(code, reps)); a.sort((x, y) => x.cpu - y.cpu); return {cpu: Math.round(a[n >> 1].cpu), min: Math.round(a[0].cpu), max: Math.round(a[n - 1].cpu), wall: Math.round(a[n >> 1].wall)}; };
    await H.start(p, {gfx});
    if (sceneName === 'hangar') { await p.evaluate(() => { YE.placeAt(0, .1, 20, 0, .05); }); }
    if (sceneName === 'fly2km') { await H.launch(p); for (let i = 0; i < 80; i++) { await H.sim(p, 2); const s = await H.state(p); if (s.alt > 2000 || s.st !== 'fly' && i > 10) break; } await p.evaluate(() => { C.view = 'out'; G.paused = true; }); }
    if (sceneName === 'orbit') { await H.jump(p, 'orbit'); await p.evaluate(() => { C.view = 'out'; }); }
    if (sceneName === 'moon') await H.jump(p, 'moonWalk');
    if (sceneName === 'cabin') { await p.evaluate(() => { YE.TESTS.pad(); }); }
    if (sceneName === 'cloudy') { await p.evaluate(() => { CL.cov.value = .85; YE.placeAt(0, .1, 60, 0, .9); }); }
    await H.tick(p, 2, {render: false}); await H.buildTerrain(p); await H.settle(p); await H.tick(p, 2);
    res.setup = await p.evaluate(pageSetup); res.px = await p.evaluate(() => ({w: POST.main.width, h: POST.main.height, cl: POST.cl.width + 'x' + POST.cl.height, sh: sunL.shadow.mapSize.x, atmoSteps: atmoM.uniforms.steps.value, cloudSteps: cloudM.uniforms.steps.value, clOn: atmoM.uniforms.clOn.value, lite: LITE(), taa: !!TAA.on()}));
    lap('setup ' + JSON.stringify(res.setup) + ' ' + JSON.stringify(res.px));
    const MAIN = 'RND.shadowMap.autoUpdate = false; RND.shadowMap.needsUpdate = false; sunL2.shadow.needsUpdate = false; RND.setRenderTarget(POST.main); RND.render(scene, cam);';
    const MAINSH = 'RND.shadowMap.autoUpdate = false; RND.shadowMap.needsUpdate = true; RND.setRenderTarget(POST.main); RND.render(scene, cam);';
    const FRAME = 'G.shadowEvery = true; render(.016); G.shadowEvery = false;';
    if (what.includes('passes')) {
      const P = {};
      P.frame = await med(FRAME, 2); lap('frame ' + JSON.stringify(P.frame));
      P.main = await med(MAIN, 2); P.mainPlusShadow = await med(MAINSH, 2); lap('main ' + JSON.stringify(P.main) + ' +shadow ' + JSON.stringify(P.mainPlusShadow));
      const fsq = async (name, code, reps = 12) => { P[name] = await med(code, reps); lap(name + ' ' + JSON.stringify(P[name])); };
      await p.evaluate(() => { render(.016); __H.sync(); });
      await fsq('atmo', 'pass(atmoM, POST.sky);');
      if (await p.evaluate(() => HI())) { await fsq('cloud', 'pass(cloudM, POST.cl2);'); await fsq('cloudBlur x2', 'pass(cloudBlurM(), POST.cl2); pass(cloudBlurM(), POST.cl2);'); await fsq('taa', 'pass(taaM, POST.hz);'); await fsq('sharp', 'pass(sharpM, POST.ldr);'); await fsq('ssao', 'pass(ssaoM, POST.ao);'); await fsq('rays (+4 blurs not counted)', 'pass(raysM, POST.r);'); }
      else await fsq('fxaa', 'pass(fxaaM, POST.hB);');
      await fsq('comp', 'pass(compM, POST.ldr);'); await fsq('bloom chain (bright, 6 blurs, down)', 'pass(brightM, POST.a); pass(blurM, POST.b); pass(blurM, POST.a); pass(downM, POST.c); pass(blurM, POST.d); pass(blurM, POST.c); pass(blurM, POST.d); pass(blurM, POST.c);', 20); await fsq('lum+avg', 'pass(lumM, POST.lum); pass(avgM, POST.ad1);', 40);
      await fsq('copy (reference: 1 texture tap per pixel, full res)', 'pass(blurM, POST.hz);', 12);
      res.passes = P; save();
    }
    if (what.includes('abl')) {
      // A-B-A: the same measurement before and after each ablation (the other agent's load drifts), the ablation is compared with the mean of its two neighbours, in CPU ms and in wall ms
      const CODE = {main: [MAIN, 2], mainSh: [MAINSH, 2], atmo: ['pass(atmoM, POST.sky);', 8], cloud: ['pass(cloudM, POST.cl2);', 8], comp: ['pass(compM, POST.ldr);', 8], frame: [FRAME, 2]};
      const m2 = async q => { const a = []; for (let i = 0; i < 2; i++) a.push(await cost(CODE[q][0], CODE[q][1])); return {cpu: Math.round(Math.min(a[0].cpu, a[1].cpu)), wall: Math.round(Math.min(a[0].wall, a[1].wall)), cpuHi: Math.round(Math.max(a[0].cpu, a[1].cpu))}; };
      await p.evaluate(() => { render(.016); __H.sync(); }); let prevQ = null, prev = null;
      for (const [name, fn] of [...ABL, ...EXTRA]) { if (filter && !filter.test(name)) continue;
        const k = name[0], q = k === 'A' ? 'atmo' : k === 'C' ? 'cloud' : k === 'P' ? (/comp/.test(name) ? 'comp' : 'frame') : k === 'S' ? 'mainSh' : 'main';
        const b0 = prevQ === q ? prev : await m2(q);
        let ret; try { ret = await p.evaluate(fn); } catch (e) { lap('SKIP ' + name + ': ' + String(e).slice(0, 160)); await p.evaluate(() => __A.revert()); prevQ = null; continue; }
        await p.evaluate(() => { render(.016); __H.sync(); render(.016); __H.sync(); });
        const hits = await p.evaluate(() => __A.hits ? __A.hits() : null);
        const m = await m2(q);
        await p.evaluate(() => { __A.revert(); __A.hits = null; render(.016); __H.sync(); render(.016); __H.sync(); });
        const b1 = await m2(q); prevQ = q; prev = b1;
        const bc = (b0.cpu + b1.cpu) / 2, bw = (b0.wall + b1.wall) / 2;
        const row = {name, ret, hits, pass: q, base: [b0, b1], abl: m, cpuChange: +((m.cpu / bc - 1) * 100).toFixed(1), wallChange: +((m.wall / bw - 1) * 100).toFixed(1), cpuDelta: Math.round(m.cpu - bc), baseDrift: +((b1.cpu / b0.cpu - 1) * 100).toFixed(1)};
        res.rows.push(row); lap(`${name} [ret ${JSON.stringify(ret)} hits ${hits}] ${q}: base cpu ${b0.cpu}/${b1.cpu} wall ${b0.wall}/${b1.wall} -> abl cpu ${m.cpu} wall ${m.wall} => cpu ${row.cpuChange}% wall ${row.wallChange}% (drift ${row.baseDrift}%)`); save(); }
    }
    res.errors = g.errors;
  } finally { await g.close(); }
  save(); console.log('errors', JSON.stringify(res.errors));
})().catch(e => { console.error(e); process.exit(1); });
