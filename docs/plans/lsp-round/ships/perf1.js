// How much of an orbit frame is the rocket, and how much of that is the cabin interior? (Low, 800x450)
const H = require('../harness.js');
(async () => {
  const g = await H.open({root: '/home/user/jjfanwars.github.io'});
  const p = g.page;
  try {
    await H.start(p, {sky: false});
    await H.jump(p, 'orbit');
    await p.evaluate(() => { C.view = 'out'; });
    await H.tick(p, 2, {render: false}); await H.settle(p);
    const a = await H.getInfo(p);
    const cut = await p.evaluate(() => { const cap = R.sg[R.sg.length - 1]; let n = 0, tot = cap.children.length; cap.children.forEach((o, i) => { if (i >= 13 && o !== cap.userData.chute) { o.visible = false; n++; } }); return {hidden: n, tot}; });
    const b = await H.getInfo(p);
    await p.evaluate(() => { R.g.visible = false; });
    const c = await H.getInfo(p);
    console.log('orbit chase view, Low:', JSON.stringify({all: [a.calls, a.triangles], noCabinInterior: [b.calls, b.triangles], noRocket: [c.calls, c.triangles], cut}));
    console.log('errors', JSON.stringify(g.errors));
  } finally { await g.close(); }
})().catch(e => { console.error(e); process.exit(1); });
