// ablation helpers shared by p4 and p11 (run in the page)
// everything below runs in the page
function pageSetup() {
  const A = window.__A = {undo: []};
  const terrMats = [terrMat, ...SATS.map(b => b.mat)];
  A.isTerr = o => o.isMesh && terrMats.includes(o.material); A.isWater = o => o.isMesh && o.material === waterMat;
  A.each = fn => { for (const b of BODIES) b.group.traverse(o => fn(o)); };
  A.hide = pred => { const list = []; A.each(o => { if (pred(o) && o.visible) list.push(o); }); for (const o of list) o.visible = false; A.undo.push(() => { for (const o of list) o.visible = true; }); return list.length; };
  // patch the fragment shader of a material with onBeforeCompile (terrain, water) and recompile
  let seq = 0;
  A.patchOBC = (mats, fn) => { let hits = 0; for (const m of mats) { const o0 = m.onBeforeCompile, k0 = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? m.customProgramCacheKey : null, id = 'abl' + (++seq);
      m.onBeforeCompile = function (sh, r) { o0.call(this, sh, r); const a = sh.fragmentShader, b = fn(a); if (b !== a) hits++; sh.fragmentShader = b; }; m.customProgramCacheKey = () => id; m.needsUpdate = true;
      A.undo.push(() => { m.onBeforeCompile = o0; if (k0) m.customProgramCacheKey = k0; else delete m.customProgramCacheKey; m.needsUpdate = true; }); } A.hits = () => hits; };
  A.patchSM = (m, fn) => { const f0 = m.fragmentShader, f1 = fn(f0); A.changed = f1 !== f0; m.fragmentShader = f1; m.needsUpdate = true; A.undo.push(() => { m.fragmentShader = f0; m.needsUpdate = true; }); };
  A.revert = () => { while (A.undo.length) A.undo.pop()(); };
  A.rep = (s, a, b) => { if (typeof a === 'string') { if (!s.includes(a)) return s; return s.split(a).join(b); } return s.replace(a, b); };
  A.LIGHT4 = 'for (int j = 0; j < 4; j++) { vec3 q = p + sunDir * lt * (float(j) + .5); float h2 = max(0., length(q) - R); lR += exp(-h2 / hR) * lt; lM += exp(-h2 / hM) * lt; lO += ozone(h2) * lt; }';
  return {terrChunks: (() => { let n = 0, v = 0, w = 0, wv = 0; A.each(o => { if (A.isTerr(o)) { n++; if (o.visible) v++; } if (A.isWater(o)) { w++; if (o.visible && o.parent.visible) wv++; } }); return {n, v, w, wv}; })()};
}
const ABL = [
  ['M hide terrain (and its water)', () => __A.hide(__A.isTerr)],
  ['M hide water only', () => __A.hide(__A.isWater)],
  ['M terrain flat shader (geometry cost kept)', () => { const bm = new THREE.MeshBasicMaterial({vertexColors: true}); const list = []; __A.each(o => { if (__A.isTerr(o)) list.push([o, o.material]); }); for (const [o] of list) o.material = bm; __A.undo.push(() => { for (const [o, m] of list) o.material = m; bm.dispose(); }); return list.length; }],
  ['M hide site (buildings, grounds, town, trees)', () => { const v = site.g.visible; site.g.visible = false; __A.undo.push(() => { site.g.visible = v; }); }],
  ['M hide hangar inside (gIn)', () => { const v = WLD.gIn.visible; WLD.gIn.visible = false; __A.undo.push(() => { WLD.gIn.visible = v; }); return v; }],
  ['M hide trees+flora (gFl)', () => { const v = WLD.gFl.visible; WLD.gFl.visible = false; __A.undo.push(() => { WLD.gFl.visible = v; }); return v; }],
  ['M hide town (gTown)', () => { const v = WLD.gTown.visible; WLD.gTown.visible = false; __A.undo.push(() => { WLD.gTown.visible = v; }); return v; }],
  ['M hide rocket', () => { const v = R.g.visible; R.g.visible = false; __A.undo.push(() => { R.g.visible = v; }); }],
  ['M hide shell clouds (Low)', () => { const l = (PLANET.cloudMeshes || []).filter(m => m.visible); for (const m of l) m.visible = false; __A.undo.push(() => { for (const m of l) m.visible = true; }); return l.length; }],
  ['M no star background', () => { const b = scene.background; scene.background = null; __A.undo.push(() => { scene.background = b; }); }],
  ['M other worlds hidden (Moon, Rust, Frost, Ember, Pebble)', () => { const l = SATS.map(b => b.group).filter(g => g.visible); for (const g of l) g.visible = false; __A.undo.push(() => { for (const g of l) g.visible = true; }); return l.length; }],
  ['T terrain+water: sunTrans() 6-step march -> constant (LUT upper bound)', () => { __A.patchOBC([terrMat, waterMat], s => __A.rep(s, 'gSunT = sunTrans() / max(camT, vec3(.002));', 'gSunT = vec3(1.) / max(camT, vec3(.002));')); }],
  ['T terrain+water: cloud shadow lookup off', () => { __A.patchOBC([terrMat, waterMat], s => __A.rep(s, 'diffuseColor.rgb *= cshadow(length(vViewPosition));', '')); }],
  ['T terrain: per-pixel relief (tDetail + bump) off', () => { __A.patchOBC([terrMat], s => __A.rep(s, 'if (tOct > .5)', 'if (false)')); }],
  ['T terrain: far field noise (2 x vn) off', () => { __A.patchOBC([terrMat], s => __A.rep(s, 'float mv = vn(bdn * 9000.) * .6 + vn(bdn * 2600.) * .4;', 'float mv = .5;')); }],
  ['T terrain: near textures (8 colour + 4 normal taps) off', () => { __A.patchOBC([terrMat], s => __A.rep(__A.rep(s, 'if (hiQ > .5 && tFd > 0.)', 'if (false)'), 'if (tFd > 0.)', 'if (false)')); }],
  ['S terrain out of the shadow maps', () => { const list = []; __A.each(o => { if (__A.isTerr(o) && o.castShadow) list.push(o); }); for (const o of list) o.castShadow = false; __A.undo.push(() => { for (const o of list) o.castShadow = true; }); return list.length; }],
  ['S site out of the shadow maps', () => { const list = []; site.g.traverse(o => { if (o.castShadow) list.push(o); }); for (const o of list) o.castShadow = false; __A.undo.push(() => { for (const o of list) o.castShadow = true; }); return list.length; }],
  ['A atmo: sun-ward march 4 steps -> 1 step (about what one LUT tap would cost instead)', () => { __A.patchSM(atmoM, s => __A.rep(s, 'for (int j = 0; j < 4; j++) { vec3 q = p + sunDir * lt', 'for (int j = 0; j < 1; j++) { vec3 q = p + sunDir * lt')); return __A.changed; }],
  ['A atmo: steps halved', () => { const u = atmoM.uniforms.steps, v = u.value; u.value = Math.max(2, v >> 1); __A.undo.push(() => { u.value = v; }); return v + '->' + u.value; }],
  ['C cloud: steps halved', () => { const u = cloudM.uniforms.steps, v = u.value; u.value = v >> 1; __A.undo.push(() => { u.value = v; }); return v + '->' + u.value; }],
  ['C cloud: light march 5 -> 2 steps', () => { __A.patchSM(cloudM, s => __A.rep(s, 'for (int j = 0; j < 5; j++) { lp += sunDir * ls;', 'for (int j = 0; j < 2; j++) { lp += sunDir * ls;')); return __A.changed; }],
  ['C cloud: 8-step sun transmittance -> constant', () => { __A.patchSM(cloudM, s => __A.rep(s, 'for (int j = 0; j < 8; j++) { float hh = max(0., length(pm + sunDir * lt * (float(j) + .5)) - R); oR += exp(-hh / hR) * lt; oM += exp(-hh / hM) * lt; oO += ozone(hh) * lt; }', '')); return __A.changed; }],
  ['C cloud cover 0 (clear sky: what an empty march costs)', () => { const v = CL.cov.value; CL.cov.value = -2; __A.undo.push(() => { CL.cov.value = v; }); }],
  ['L skip lights whose colour is zero (branch around RE_Direct; recompiles lit materials)', () => { const k = 'lights_fragment_begin', c0 = THREE.ShaderChunk[k], call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
    const n = c0.split(call).length - 1; THREE.ShaderChunk[k] = c0.split(call).join('if (dot(directLight.color, vec3(1.)) > 0.) { ' + call + ' }');
    const mats = new Set(); scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) if (m.isMeshStandardMaterial || m.isMeshPhongMaterial || m.isMeshLambertMaterial) mats.add(m); });
    for (const m of mats) { const own = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey'), f0 = m.customProgramCacheKey; m.customProgramCacheKey = function () { return f0.call(this) + '|sk'; }; m.needsUpdate = true; __A.undo.push(() => { if (own) m.customProgramCacheKey = f0; else delete m.customProgramCacheKey; m.needsUpdate = true; }); }
    __A.undo.push(() => { THREE.ShaderChunk[k] = c0; }); return n + ' call sites, ' + mats.size + ' materials'; }],
  ['A atmo: steps doubled (calibration: does cost follow steps when nothing marches?)', () => { const u = atmoM.uniforms.steps, v = u.value; u.value = Math.min(24, v * 2); __A.undo.push(() => { u.value = v; }); return v + '->' + u.value; }],
  ['P comp: sun-visibility 25 depth taps per pixel -> 1', () => { __A.patchSM(compM, s => __A.rep(s, 'for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) vis += step(.99999, texture2D(tDep, sunUV + vec2(x, y) * .0035 * vec2(1. / aspect, 1.)).x); vis /= 25.;', 'vis = step(.99999, texture2D(tDep, sunUV).x);')); return __A.changed; }],
  ['P no TAA (FXAA path instead)', () => { const a = SET.aa; SET.aa = 'fxaa'; __A.undo.push(() => { SET.aa = a; TAA.reset = true; }); }],
  ['L sun shadows off entirely (receive + cast; recompiles)', () => { const a = sunL.castShadow, b = sunL2.castShadow; sunL.castShadow = false; sunL2.castShadow = false; __A.undo.push(() => { sunL.castShadow = a; sunL2.castShadow = b; }); return a; }],
];


module.exports = {pageSetup, ABL};
