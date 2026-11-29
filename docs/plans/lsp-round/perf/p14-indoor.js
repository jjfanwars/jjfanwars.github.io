// node p14-indoor.js : indoors, how much of the screen is terrain that is shaded (rasterised) vs terrain that can actually be seen (nearest surface)? Exact counts.
const fs = require('fs'), path = require('path');
const {H, ROOT} = require('./lib.js');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, {recursive: true});
function count() {
  const terrMats = new Set([terrMat, ...SATS.map(b => b.mat)]);
  RND.shadowMap.needsUpdate = false; RND.setRenderTarget(POST.main); RND.render(scene, cam);
  const w = POST.main.width, h = POST.main.height, rt = new THREE.WebGLRenderTarget(w, h, {type: THREE.FloatType, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType)});
  const add = test => new THREE.MeshBasicMaterial({color: new THREE.Color(1, 0, 0), opacity: 0, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, depthTest: test, depthWrite: test, toneMapped: false});
  const black = new THREE.MeshBasicMaterial({color: 0x000000}), run = (test) => { const saved = [], T = add(test); let nT = 0, nF = 0;
    scene.traverse(o => { if (!o.isMesh || !o.material || Array.isArray(o.material)) return; const m = o.material; saved.push([o, m, o.renderOrder, o.visible]);
      if (terrMats.has(m)) { o.material = T; o.renderOrder = 0; nT++; } else if (o.parent && WLD.gFl && (() => { for (let p = o; p; p = p.parent) if (p === WLD.gFl) return true; return false; })()) { const F = add(test); F.color.setRGB(0, 0, 1); o.material = F; o.renderOrder = 0; nF++; }
      else if (m === waterMat || m.transparent || m.depthWrite === false || m.blending !== THREE.NormalBlending) { if (test) o.visible = false; else o.visible = false; } // see-through things do not hide terrain
      else { const bk = black.clone(); bk.side = m.side; o.material = bk; o.renderOrder = -1e6; if (!test) o.visible = false; } });
    const bg = scene.background; scene.background = null; const cc = RND.getClearColor(new THREE.Color()), ca = RND.getClearAlpha(); RND.setClearColor(0x000000, 0); RND.setRenderTarget(rt); RND.clear(); RND.render(scene, cam);
    const buf = new Float32Array(w * h * 4); RND.readRenderTargetPixels(rt, 0, 0, w, h, buf); RND.setClearColor(cc, ca); scene.background = bg; for (const [o, m, ro, v] of saved) { o.material = m; o.renderOrder = ro; o.visible = v; }
    let sT = 0, cT = 0, sF = 0, cF = 0; for (let p = 0; p < w * h; p++) { const r = buf[p * 4], b = buf[p * 4 + 2]; sT += r; if (r > .5) cT++; sF += b; if (b > .5) cF++; } const n = w * h; return {terrainFragPerPx: +(sT / n).toFixed(3), terrainPx: +(cT / n).toFixed(3), floraFragPerPx: +(sF / n).toFixed(3), floraPx: +(cF / n).toFixed(3), nT, nF}; };
  let a, b; try { a = run(false); b = run(true); } finally { rt.depthTexture.dispose(); rt.dispose(); RND.setRenderTarget(null); }
  return {shadedToday: a, behindOpaqueOccluders: b};
}
(async () => {
  const g = await H.open({root: ROOT, gfx: 'med'}); const p = g.page; const res = {};
  const T0 = Date.now(), lap = s => console.error(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${s}`);
  try {
    await H.start(p, {gfx: 'med'});
    const scenes = {
      'on foot, spawn view': () => {}, 'inside the hangar, facing the stand': () => { YE.placeAt(0, .1, 20, 0, .05); }, 'inside the hangar, facing the other way': () => { YE.placeAt(0, .1, 0, Math.PI, .05); },
      'mission control, ground floor': () => { YE.TESTS.mc(); }, 'pilot seat on the pad (cabin view)': () => { YE.TESTS.pad(); }, 'cabin, standing (walk view)': () => { YE.TESTS.cabin(); }, 'pad, chase view': () => { YE.TESTS.pad(); C.view = 'out'; },
    };
    for (const name of Object.keys(scenes)) { await p.evaluate(scenes[name]); await H.tick(p, 2, {render: false}); await H.buildTerrain(p); await H.settle(p); await H.tick(p, 1);
      res[name] = await p.evaluate(count); lap(name + ' ' + JSON.stringify(res[name])); fs.writeFileSync(path.join(OUT, 'p14.json'), JSON.stringify(res, null, 1)); }
    res.errors = g.errors;
  } finally { await g.close(); }
  fs.writeFileSync(path.join(OUT, 'p14.json'), JSON.stringify(res, null, 1)); console.log('errors', JSON.stringify(res.errors));
})().catch(e => { console.error(e); process.exit(1); });
