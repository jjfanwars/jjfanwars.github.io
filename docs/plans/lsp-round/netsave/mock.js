// Mock relay for one real page (Playwright routeWebSocket): Node plays the relay AND the other players.
// page as guest: M.toGuest(obj) sends a host message; M.fromGuest() = parsed messages the page sent.
// page as host:  M.asGuest(id, obj) sends a guest frame; M.fromHost() = [{to, m}] the page sent ('' = broadcast).
async function mockRelay(page) {
  const M = {conns: [], cur: null, texts: []};
  await page.routeWebSocket(/\/room\//, ws => {
    const url = ws.url(), role = /role=host/.test(url) ? 'host' : 'guest', id = (/[?&]id=([^&]+)/.exec(url) || [])[1] || '';
    const c = {ws, role, id, url, in: [], closed: false}; M.conns.push(c); M.cur = c;
    ws.onMessage(msg => { if (typeof msg === 'string') { M.texts.push(msg); return; }
      const b = Buffer.from(msg);
      if (role === 'guest') { try { c.in.push(JSON.parse(b.toString('utf8'))); } catch (e) { c.in.push({bad: b.length}); } }
      else { const n = b[0], to = b.subarray(1, 1 + n).toString('utf8'); try { c.in.push({to, m: JSON.parse(b.subarray(1 + n).toString('utf8')), bytes: b.length - 1 - n}); } catch (e) { c.in.push({to, bad: b.length}); } } });
    ws.onClose(() => { c.closed = true; });
    if (role === 'guest') ws.send(JSON.stringify({c: 'host', up: true}));
  });
  M.toGuest = o => M.cur.ws.send(Buffer.from(JSON.stringify(o), 'utf8'));
  M.text = s => M.cur.ws.send(s);
  M.asGuest = (id, o) => { const ib = Buffer.from(id, 'utf8'), pb = Buffer.from(JSON.stringify(o), 'utf8'); M.cur.ws.send(Buffer.concat([Buffer.from([ib.length]), ib, pb])); };
  M.take = () => { const a = M.cur ? M.cur.in.splice(0) : []; return a; };
  return M;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
module.exports = {mockRelay, sleep};
