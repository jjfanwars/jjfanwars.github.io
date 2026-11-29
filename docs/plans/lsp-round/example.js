// Copy-paste example for harness.js:  node example.js <repoRoot> [outDir]
// A real (non-test) launch flown hands-free to orbit without rendering, then pictures. ~45 s here.
const path = require('path');
const H = require('/tmp/claude-0/-home-user-jjfanwars-github-io/ffe53e6e-4e07-5d19-b54f-9ed2a8d6e2fa/scratchpad/lsp/harness.js');
const ROOT = path.resolve(process.argv[2] || process.cwd());            // your worktree root (the folder that holds space/)
const OUT = path.resolve(process.argv[3] || path.join(ROOT, '..', 'lsp-out-' + path.basename(ROOT)));

(async () => {
  const bad = H.syntaxCheck(ROOT).filter(r => !r.ok);                    // node --check space/*.js
  if (bad.length) { console.log('SYNTAX', bad); process.exit(1); }
  const g = await H.open({root: ROOT});                                  // serves ROOT, boots ?noprops on Low, rAF under test control
  const p = g.page;
  try {
    await H.start(p);                                                    // menu -> on foot at the space centre (first frame compiles shaders: ~10 s)
    console.log('site', await H.shot(p, path.join(OUT, 'site.png')));    // canvas only; mean < 2 = blank frame

    await H.launch(p);                                                   // real flight: pad 1, Pilot seat, SAS guide (ascent autopilot), engine lit
    let st;
    for (let i = 0; i < 60; i++) {                                       // 5 s of frames per call, at x4 while the engine burns
      await p.evaluate(() => { if (G.wi < 2 && !R.warpTo) YE.setWarp(2); });
      await H.sim(p, 5);                                                 // whole frame loop, no GPU: missions, saves, autopilot all run
      st = await H.state(p);
      if (st.st !== 'fly' || st.pe > 70000) break;
    }
    console.log('orbit', st.st, 'ap', st.ap, 'pe', st.pe, 'game t', st.t, 'missions done', st.done);

    await p.evaluate(() => { YE.setWarp(0); C.view = 'out'; });          // chase camera
    await H.tick(p, 2, {render: false}); await H.buildTerrain(p); await H.settle(p);  // camera, terrain for the new place, exposure
    console.log('orbit shot', await H.shotPage(p, path.join(OUT, 'orbit-hud.png')));  // canvas + HUD
    console.log('info', await H.getInfo(p));                             // draw calls / triangles of one whole frame

    await H.jump(p, 'moonWalk');                                         // any YE.TESTS key (sets FLOG.test: missions stop counting)
    console.log('moon', await H.shot(p, path.join(OUT, 'moon.png')));
    console.log('tests:', await p.evaluate(() => Object.keys(YE.TESTS).join(' ')));
    console.log('errors:', g.errors);                                    // console.error, pageerror, failed requests, HTTP >= 400
  } finally { await g.close(); }                                         // always: closes the browser and the server
})().catch(e => { console.error(e); process.exit(1); });
