const H = require(__dirname + '/harness.js');
(async () => {
  const g = await H.open({root: '/home/user/jjfanwars.github.io'}); const p = g.page;
  try { await H.start(p, {sky: false});
    const r = await p.evaluate(() => { const out = {}; out.len = shipApply.length; out.src = String(shipApply).slice(0, 90);
      out.before = SHIP.paint.base; shipApply(SHIP.parts, 'X', {base: '#c9302c'}); out.afterDirect = SHIP.paint.base;
      bldOpen(); BLD.paint.base = '#2f6fd6'; bldLaunch(); out.afterBuilderLaunch = SHIP.paint.base; out.saved = JSON.parse(localStorage.getItem('ye-ship')).paint.base;
      // in-memory mode switch pieces: stations reload
      const n0 = VES.list.length; vesUnpack([]); vesLoad(); out.ves = [n0, VES.list.length];
      out.overlay = typeof overlayOpen, out.misSaveT = typeof misSave; let w = 'ok'; try { misSave = () => {}; } catch (e) { w = e.constructor.name; } out.misSaveAssign = w; w = 'ok'; try { partOk = () => true; } catch (e) { w = e.constructor.name; } out.partOkAssign = w;
      w = 'ok'; try { const k = SAVE_K; SAVE_K = 'x'; SAVE_K = k; } catch (e) { w = e.constructor.name; } out.saveKAssign = w; w = 'ok'; try { const L0 = LAUNCH; LAUNCH = L0; } catch (e) { w = e.constructor.name; } out.launchAssign = w;
      out.handlers = Object.keys(Net.handlers).join(','); out.relayT = Object.keys(Net.relayT).join(',');
      return out; });
    console.log(JSON.stringify(r, null, 1)); console.log('errors', JSON.stringify(g.errors));
  } finally { await g.close(); }
})().catch(e => { console.error(e); process.exit(1); });
