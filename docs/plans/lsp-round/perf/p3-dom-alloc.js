// node p3-dom-alloc.js : per-frame DOM writes (MutationObserver), heap allocated per frame (gc exposed), top allocating functions (sampling heap profiler)
const fs = require('fs'), path = require('path');
const {H, ROOT} = require('./lib.js');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, {recursive: true});
(async () => {
  const g = await H.open({root: ROOT, gfx: 'low', viewport: {width: 1280, height: 720}, args: ['--js-flags=--expose-gc', '--enable-precise-memory-info']}); const p = g.page; const cdp = await p.context().newCDPSession(p); const res = {};
  const T0 = Date.now(), lap = s => console.error(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${s}`);
  const dom = n => { // n logic-only frames; count mutation records per target
    const r0 = render; render = function () {}; const by = new Map(); let recs = 0;
    const mo = new MutationObserver(() => {}); mo.observe(document.documentElement, {subtree: true, childList: true, attributes: true, characterData: true, attributeOldValue: true});
    // style writes that do not change the value still cost a little; count calls to the hot setters too
    let styleSets = 0, textSets = 0, clsOps = 0;
    const sd = Object.getOwnPropertyDescriptor(window.Node.prototype, 'textContent'), s0 = sd.set; Object.defineProperty(window.Node.prototype, 'textContent', {configurable: true, get: sd.get, set(v) { textSets++; return s0.call(this, v); }});
    const sp0 = CSSStyleDeclaration.prototype.setProperty; const tgl0 = DOMTokenList.prototype.toggle, add0 = DOMTokenList.prototype.add, rem0 = DOMTokenList.prototype.remove;
    DOMTokenList.prototype.toggle = function (...a) { clsOps++; return tgl0.apply(this, a); }; DOMTokenList.prototype.add = function (...a) { clsOps++; return add0.apply(this, a); }; DOMTokenList.prototype.remove = function (...a) { clsOps++; return rem0.apply(this, a); };
    try { for (let i = 0; i < n; i++) { __H.tick(1); for (const m of mo.takeRecords()) { recs++; const t = m.target.nodeType === 3 ? m.target.parentNode : m.target; const k = (t && (t.id ? '#' + t.id : t.tagName + (t.className && typeof t.className === 'string' ? '.' + t.className.split(' ')[0] : ''))) + ' ' + m.type + (m.attributeName ? ':' + m.attributeName : ''); by.set(k, (by.get(k) || 0) + 1); } } }
    finally { render = r0; mo.disconnect(); Object.defineProperty(window.Node.prototype, 'textContent', sd); DOMTokenList.prototype.toggle = tgl0; DOMTokenList.prototype.add = add0; DOMTokenList.prototype.remove = rem0; }
    return {frames: n, mutationsPerFrame: +(recs / n).toFixed(2), textContentSetsPerFrame: +(textSets / n).toFixed(1), classListOpsPerFrame: +(clsOps / n).toFixed(1), top: [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => k + ' x' + (v / n).toFixed(2))};
  };
  const alloc = ({n, stub}) => { const r0 = render; if (stub) render = function () {}; try { __H.tick(3); if (!stub) __H.sync(); gc(); gc(); const h0 = performance.memory.usedJSHeapSize; __H.tick(n); const h1 = performance.memory.usedJSHeapSize; if (!stub) __H.sync(); return {frames: n, kbPerFrame: +((h1 - h0) / 1024 / n).toFixed(1)}; } finally { render = r0; } };
  const heapProf = async (n, stub) => { await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.startSampling', {samplingInterval: 4096});
    await p.evaluate(({n, stub}) => { const r0 = render; if (stub) render = function () {}; try { __H.tick(n); if (!stub) __H.sync(); } finally { render = r0; } }, {n, stub});
    const {profile} = await cdp.send('HeapProfiler.stopSampling'); const agg = new Map(); let tot = 0;
    const walk = nd => { const cf = nd.callFrame, k = (cf.functionName || '(anon)') + ' ' + (cf.url || '').replace(/^.*\//, '').replace(/\?.*$/, '') + ':' + (cf.lineNumber + 1) + (/three/.test(cf.url) ? ':' + cf.columnNumber : ''); if (nd.selfSize) { agg.set(k, (agg.get(k) || 0) + nd.selfSize); tot += nd.selfSize; } for (const c of nd.children || []) walk(c); }; walk(profile.head);
    return {frames: n, kbPerFrame: +(tot / 1024 / n).toFixed(1), top: [...agg.entries()].sort((a, b) => b[1] - a[1]).slice(0, 22).map(([k, v]) => (v / 1024 / n).toFixed(2) + ' kB/frame  ' + k)}; };
  const scene = async name => { const o = {}; o.dom = await p.evaluate(dom, 120); o.allocLogic = await p.evaluate(alloc, {n: 120, stub: true}); o.allocFull = await p.evaluate(alloc, {n: 6, stub: false}); o.heapLogic = await heapProf(200, true); o.heapFull = await heapProf(6, false);
    res[name] = o; lap(name + ' dom ' + o.dom.mutationsPerFrame + '/frame, alloc logic ' + o.allocLogic.kbPerFrame + ' kB/frame, full ' + o.allocFull.kbPerFrame + ' kB/frame'); fs.writeFileSync(path.join(OUT, 'p3.json'), JSON.stringify(res, null, 1)); };
  try {
    const st = await H.start(p, {gfx: 'low'}); lap('start');
    await scene('site');
    await H.launch(p); for (let i = 0; i < 80; i++) { await H.sim(p, 2); const s = await H.state(p); if (s.alt > 2000 || s.st !== 'fly' && i > 10) break; }
    await p.evaluate(() => { C.view = 'out'; }); await H.tick(p, 2, {render: false}); await H.buildTerrain(p); await H.settle(p);
    await scene('fly2km');
    await H.jump(p, 'orbit'); await p.evaluate(() => { C.view = 'out'; }); await H.tick(p, 2, {render: false}); await H.buildTerrain(p); await H.settle(p);
    await scene('orbit');
    await p.evaluate(() => YE.mapToggle()); await H.tick(p, 2); await scene('map'); await p.evaluate(() => YE.mapToggle());
    await p.evaluate(() => YE.setPause(true)); await H.tick(p, 2); await scene('paused'); await p.evaluate(() => YE.setPause(false));
    res.errors = g.errors;
  } finally { await g.close(); }
  fs.writeFileSync(path.join(OUT, 'p3.json'), JSON.stringify(res, null, 1));
  console.log(JSON.stringify(res, null, 1));
})().catch(e => { console.error(e); process.exit(1); });
