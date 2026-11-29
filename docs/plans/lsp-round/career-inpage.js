// In-page helpers + a throwaway career prototype, injected at runtime by career-proto.js (nothing in the repo is touched).
// Proves the hook points: storage remap, launch gate, charge at liftoff, milestone rewards, discoveries, recovery refund, revert.
(() => {
  // ---- prices (defaults by formula, so new parts get a price without a table entry)
  window.PRICE = d => { const p = PARTS[d.k] || d; let c;
    if (p.cat === 'tank') c = p.fuel * .04 + 30; else if (p.cat === 'engine') c = p.thrust / 1000 * 1.2 + Math.max(0, p.ispV - 280) * 6 * (p.nuke ? .5 : 1) + 100;
    else if (p.cat === 'srb') c = p.fuel * .03 + p.thrust / 1000 * .3 + 40; else if (p.cat === 'cargo') c = 900; else c = (p.dry || 0) + 40; return Math.round(c / 10) * 10; };
  window.RADP = {fins: 80, bigfins: 150, legs: 200, rcs: 150}; window.CAPP = 800;
  const one = d => { let c = PRICE(d); for (const k in RADP) if (d[k]) c += RADP[k]; if (d.cargo) c += Math.round(MODULES[d.cargo].m * .3 / 10) * 10; return c; };
  window.COST = parts => { let c = CAPP; for (const d of parts) { c += one(d); if (d.side) c += d.side.parts.reduce((a, q) => a + one(q), 0) * (d.side.n || 2); } return c; };
  // what is still bolted on (stages R.bot and up): the capsule + every design part of those stages
  window.ATTACHED = () => { let c = 0; for (let i = R.bot; i < STAGES.length; i++) { const S = STAGES[i]; if (S.cap) { c += CAPP; for (const it of S.parts) if (it.d) c += one(it.d); continue; }
      if (S.side) { for (const it of S.side.items) if (it.d && it.k !== 'adapt') c += one(it.d) * S.side.n; continue; } for (const it of S.parts) if (it.d && it.k !== 'adapt') { const d = Object.assign({}, it.d); delete d.side; c += one(d); } } return c; };
  window.STAT = parts => { const st = shipLayout(parts), s = shipStats(st); return {mass: Math.round(s.mass), dv: Math.round(s.tot), twr: +(s.rows[0] ? s.rows[0].twr : 0).toFixed(2), cost: COST(parts)}; };
  window.STEP = dt => { G.dt = dt; G.t += dt * G.warp; for (const b of BODIES) bodyState(b, G.t); FLIGHT.step(dt); };
  window.BEGIN = (parts, name, sas) => { onFoot(); setWarp(0); shipApply(cloneParts(parts), name); clearDebris(); resetRocket(); newFlight(); FLOG.test = false; board(); toPilot(); setSas(sas); R.thr = 1; stage(); };
  window.FLYG = (parts, name) => { BEGIN(parts, name, 'guide'); let t = 0, out = 'timeout', o = null, maxAlt = 0, n = 0; const dt = .05, T0 = G.t;
    while (t < 4000 && n++ < 400000) { STEP(dt); t = G.t - T0; if (R.st === 'dead') { out = 'crash: ' + (REP.why || ''); break; } if (R.st === 'landed') { out = 'landed'; break; } if (R.st !== 'fly') { if (t > 20) { out = 'never left the pad'; break; } continue; }
      const alt = R.pos.length() - PLANET.R; maxAlt = Math.max(maxAlt, alt); o = orbitOf(PLANET); if (o.pe > PLANET.atmo + 2000 && (!NODE || actS().thrust === 0)) { out = 'orbit'; break; }
      if (actS().thrust === 0 && alt < 15000 && t > 30 && vertSpeed() < -20) { out = 'fell back'; break; } }
    return {name, out, t: Math.round(t), ap: o ? Math.round(o.ap) : null, pe: o ? Math.round(o.pe) : null, maxAlt: Math.round(maxAlt), bot: R.bot, fuel: R.fuel.map(f => Math.round(f)), dvLeft: Math.round(stageDv())}; };

  // ---- the prototype
  const CAR = window.CARP = {on: false, funds: 3000, sci: 0, seen: {}, log: [], flight: null};
  const MAP = /^ye-(mis|ship|flight|world|sci)$/;
  for (const f of ['getItem', 'setItem', 'removeItem']) { const o = Storage.prototype[f]; Storage.prototype[f] = function (k, ...a) { return o.call(this, CAR.on && MAP.test(k) ? 'yc-' + k.slice(3) : k, ...a); }; }
  const say = s => CAR.log.push(s);
  // gate on the pad: every way of lighting the engine on the pad goes through stage()
  { const s0 = stage; stage = function () { if (CAR.on && R.st === 'pad' && !R.lit && !R.test && !FLOG.test && COST(SHIP.parts) > CAR.funds) { say('refused: cost ' + COST(SHIP.parts) + ' > funds ' + CAR.funds); showHint('Not enough funds', 2000); return; } return s0.apply(this, arguments); }; }
  // charge at liftoff: flowSnap runs once, when a real flight leaves the pad
  { const f0 = flowSnap; flowSnap = function () { const before = JSON.stringify({funds: CAR.funds, sci: CAR.sci, seen: CAR.seen}); f0(); if (!CAR.on) return; const c = COST(SHIP.parts); CAR.funds -= c; CAR.flight = {cost: c, t0: R.t0, open: true}; LAUNCH.car = before; say('liftoff: -' + c + ' -> ' + CAR.funds); }; }
  // revert: put the books back
  { const r0 = revertLaunch; revertLaunch = function (b) { const snap = LAUNCH && LAUNCH.car; r0(b); if (CAR.on && snap) { Object.assign(CAR, JSON.parse(snap)); CAR.flight = null; say('revert -> ' + CAR.funds); } }; }
  // milestones pay
  const RW = {hop: [300, 2], space: [500, 3], home: [600, 3], orbit: [2000, 8]};
  { const m0 = misComplete; misComplete = function (m) { m0(m); if (!CAR.on) return; const r = RW[m.id] || [m.bonus ? 500 : 1000, 5]; CAR.funds += r[0]; CAR.sci += r[1]; say('milestone ' + m.id + ': +' + r[0] + ' funds, +' + r[1] + ' sci'); }; }
  // discoveries: first time in a situation
  const disc = (k, n) => { if (CAR.seen[k]) return; CAR.seen[k] = 1; CAR.sci += n; say('discovery ' + k + ': +' + n + ' sci'); };
  { const v0 = FLIGHT.visuals; let t = 0; FLIGHT.visuals = function (dt) { v0.call(this, dt); if (!CAR.on || FLOG.test || (t -= dt) > 0) return; t = .5;
      if (R.st === 'fly' && R.on) { const b = domBody(R.pos), alt = altAbove(); if (b === PLANET) { disc('Home:fly', 2); if (alt > 10000) disc('Home:high', 3); if (alt > PLANET.atmo) disc('Home:space', 5); } }
      if (R.st === 'landed' && R.body === PLANET && FLOG.launched) { const d = R.lp.clone().normalize(), h = heightAt(PLANET, d.x, d.y, d.z); if (h < -.5) disc('Home:sea', 3); else { colorAt(PLANET, d.x, d.y, d.z, h, 0); const w = _wt, i = w.indexOf(Math.max(...w)); disc('Home:' + ['grass', 'sand', 'rock', 'snow'][i], 3); } } }; }
  // recovery: refund what came home, less for far away
  { const r0 = recoverVessel; recoverVessel = function () { if (!recoverOk() || !canBoss()) return; if (CAR.on && CAR.flight && CAR.flight.open) { const d = R.lp.distanceTo(site.p), k = 1 - .4 * Math.min(1, d / 1e6), v = Math.round(ATTACHED() * k / 10) * 10; CAR.funds += v; CAR.flight.open = false; say('recovered ' + Math.round(d) + ' m from the pad: +' + v + ' -> ' + CAR.funds); } r0(); }; }
  // builder: price on every catalogue line
  { const p0 = partStat; partStat = function (p) { const s = p0(p); return CAR.on ? 'ƒ' + PRICE(p) + ' · ' + s : s; }; }
})();
