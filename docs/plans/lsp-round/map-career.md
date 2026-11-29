# Lucas Space Program: gameplay loop + career mode map

Written 29 Nov 2026 from the repo at `/home/user/jjfanwars.github.io` (read-only pass, nothing in the repo was changed). Line numbers are for that state. Everything marked **[measured]** was run in headless Chromium through the harness in this folder; everything marked **[proto]** was proven with a throwaway prototype injected at runtime into the unmodified game (`career-inpage.js`, `career-proto.js`, `career-proto2.js` here; logs in `out/career/`).

Contents
1. What exists today (one paragraph)
2. Scripts, load order, and what can be wrapped
3. Starting a game: boot, menu, every way in
4. A flight from start to end (states, liftoff, landing, crash, recover, revert, saves)
5. Missions: data shape, state, flags, polling, completion, UI
6. Builder: catalogue, stats, validation, every way a rocket reaches the pad
7. Parts, modules, presets (with proposed prices)
8. localStorage keys
9. Where UI can show funds and science
10. Walk-in places and interaction hooks
11. Multiplayer facts that matter
12. Measured numbers (what rockets really do, what worlds really cost)
13. DESIGN: career mode
14. Hook list for `space/career.js` (what wraps what)
15. Minimal edits to existing files
16. Gotchas
17. Bugs and oddities found on the way
18. How to test (scripts in this folder)
19. Not verified

---

## 1. What exists today

Sandbox with 34 missions (`MISD`), a per-flight flag log (`FLOG`), a flight report card, revert / recover / end flight, one flight save, a builder with stats, a station save, a tiny "science" counter from the station lab. No money, no unlocks, no reason to pick one rocket over another, and nothing that pays out when you come home. All 35 parts are free from the first second, and the default rocket (Lucas I) can already fly to the Moon and back.

## 2. Scripts, load order, wrapping rules

`space/index.html:319-334` loads classic scripts that share one global scope:

`../three-r170.js` → `game.js` → `flight.js` → `mission.js` → `extras.js` → `build.js` → `world.js` → `nav.js` → `station.js` → `places.js` → `ui.js` → `net.js` → `inside.js` → `flow.js` → `models.js` → `polish.js` (its last line calls `boot()`, `polish.js:86`).

Each tag has a cache tag (`?v=`); bump it when a file changes. A new `career.js` goes **after `models.js`, before `polish.js`** (it needs `flow.js`, `net.js`, `inside.js`, `station.js`; `polish.js` must stay last because it calls `boot()`).

How the files extend each other (the pattern career.js must follow):

- Top-level `function f() {}` is a global property: any later file may do `{ const f0 = f; f = function (...a) { ...; return f0.apply(this, a); }; }`. Callers resolve the name at call time, so the wrapper is used everywhere, including DOM handlers written as `() => f()`.
- Top-level `const` / `let` live in the shared lexical scope: readable from every file. `const` cannot be reassigned **[measured: `misSave = ...`, `partOk = ...`, `SAVE_K = ...` all throw TypeError]**. `let` can (`LAUNCH = x` works from another file).
- Not wrappable (arrow `const`): `misSave` (`mission.js:229`), `partOk`, `cloneParts` (`flight.js:166-167`), `overlayOpen` (`mission.js:348`), `canBoss`, `ownShip` (`flow.js:10-11`), `online`, `isAuth`, `clockMine`, `myId` (`net.js:53-58`), `pilot` (`flight.js:1004`), `dropFull` (`flight.js:354`), `fmtD`, `fmtS` (`flight.js:739,754`), `setTxt` (`flight.js:755`), `shipsSaved` (`build.js:8`), `markGfx`, `saveSet` (`game.js:21,1358`).
- Mutable in place although `const`: `MIS`, `FLOG`, `SHIP`, `STAGES` (array, refilled by `shipApply`), `MISD` (array: `push`/`splice` work), `DV_NEED` (array of `[name, m/s]`), `PARTS`, `RADIAL`, `MODULES`, `SHIP_PRESETS`, `SIDE_PRESETS`, `TESTS`, `WLD.acts`, `VES.list`, `SCI`.
- The frame hooks are properties of `FLIGHT` (`flight.js:1088-1093`): `step`, `camera`, `visuals`, `hud`, `hideHud`. Every file chains onto them (`grep "FLIGHT\.\(step\|visuals\|hud\|hideHud\) = "`). `frame()` is `game.js:1281-1306`: `FLIGHT.step` → camera → `FLIGHT.visuals` → terrain → light → `FLIGHT.hud` (in the rocket) or `FLIGHT.hideHud(); updateHud(dt)` (on foot) → `render`.
- `boot` is wrapped by flight (`flight.js:1095`), mission (`mission.js:357`), extras (`extras.js:115`), places (`places.js:100`), flow (`flow.js:79`). Anything that must see `polish.js` functions (`repShow`, `repHide`, `REP`, `warpGuard`) has to be wrapped **inside a boot wrapper**, because `polish.js` declares them after career.js has loaded (a later `function` declaration replaces the global). `flow.js` does exactly this (`flowRep()` at `flow.js:55-60`, called from its boot wrapper).
- `Net.on(type, fn)` keeps **one** handler per type (`net.js:15`: `this.handlers[t] = f`). To add to `wel` or `_join`, wrap: `const w0 = Net.handlers.wel; Net.on('wel', (m, from) => { w0(m, from); ... })`.
- Lines are long one-liners. Never add `//` mid-line (it once disabled half of `updateLight`, notes line 156).

## 3. Starting a game

- `boot()` (`game.js:1342-1357`): builds bodies and the site, prebuilds terrain, hides `#load`, shows `#menu`, wires the graphics buttons and **assigns `$('play').onclick`** (`game.js:1352`): saves the name, hides the menu, `G.on = true`, shows `#hud` and `#cross`, `lockPointer()`, first hint. Then `requestAnimationFrame(frame)`.
- There is no `startGame()` function. **Every way into the game ends in `$('play').click()`**:
  - Play button (`#play`, `index.html:316`).
  - Continue (`#cont`): `flow.js:77` → `$('play').click(); flightLoad(flightSaved() || d)`. `menuRefresh()` (`flow.js:75-78`) makes Continue the big red button when a save younger than 14 days exists and relabels Play to "Play from the Space Centre".
  - Rocket builder from the menu (`#menuBld`, `build.js:308`): `bldOpen()`; its Launch does `if (!G.on) $('play').click()` (`build.js:295`).
  - Test mode (`#testPlay`): `flight.js:1095` → `$('play').click(); setTimeout(() => testMenu(true), 50)`.
  - Host / join a room: `net.js:280,284` (`startOnline`), menu box built at `net.js:288-296` (inserted before `.card .more`).
- To run code at game start: after boot, `const p0 = $('play').onclick; $('play').onclick = e => { before(); p0(e); after(); }`.
- Back to the menu: `toMenu()` (`flow.js:30-33`): saves the flight, leaves the room, puts the player on foot, `G.on = false`, hides HUD pieces, `menuRefresh()`, shows `#menu`. The page is not reloaded, so the same session can start again.
- Menu DOM (`index.html:310-318`): `#name`, `#gfx` segment, `#misSum` (one summary line, text set in the mission.js boot wrapper, `mission.js:357`), `#play`, `.more` with `#cont`, `#menuBld`, `#testPlay`. `net.js` adds `#netBox`.
- World clock `G.t` starts at 0 on every page load (`game.js:53`). Only Continue restores it (`extras.js:17`). Stations use `t0` and Kepler, so they are fine with that. There is no persistent calendar.
- Test mode: any `TESTS` jump except sky ones sets `FLOG.test = true` and clears `LAUNCH` (`flow.js:72`). `flyFrom` sets `R.test` (`flight.js:1053`). `newFlight()` copies `R.test` into `FLOG.test` (`mission.js:231`), so a real launch after a jump clears it. While `FLOG.test`: missions do not complete (`mission.js:258`), flights are not saved (`extras.js:9`), no launch snapshot (`flow.js:13`).

## 4. A flight from start to end

Rocket state `R` (`flight.js:313`): `st` is `'pad' | 'fly' | 'landed' | 'dead'` plus `'docked'` (station.js); `on` = the local player is aboard; `body`, body-fixed `lp`/`lq` when latched; `bot` = index of the lowest stage still attached; `fuel[]`, `lit`, `thr`, `chute` (0/1 armed/2 open), `t0` (lift-off time, 0 on the pad), `landV` (touchdown speed), `why` (crash reason), `test`. Crew state `C` (`flight.js:968`): `in`, `seat` (0 = Pilot), `view`.

| Step | Where | Notes |
|---|---|---|
| New rocket on pad 1 | `resetRocket()` `flight.js:323-328` | Rebuilds meshes from `STAGES`, full fuel, `st = 'pad'`, `t0 = 0`, `test = false`. Wrapped by `net.js:130`. 17 call sites: builder launch (`build.js:296`), hangar stand (`world.js:404`), Backspace when not flying (`flight.js:692`), `respawn` (`flight.js:534`), `onFoot` if flying/dead (`flight.js:1052`), `flyFrom`, test jumps, `flightLoad` (`extras.js:19`), revert / recover / end / toMenu / backToPad (`flow.js:21-34`), net mirror (`net.js:112,176`), boot. **It is not a safe place to charge money.** |
| Board | `board()` `flight.js:670`, `toPilot()` `flight.js:1051` (wrapped `net.js:156`) | F at the pad (`canBoard`, `flight.js:668`), or scripted. |
| Ignition | `stage()` `flight.js:347-352` (wrapped `extras.js:64`) | **Every way to light an engine on the pad goes through `stage()`**: Space (`stageKey`, `flight.js:355`), R (`engineToggle` calls `stage()` on the pad, `flight.js:701`), scripts. So a wrapper on `stage` that returns early when `R.st === 'pad' && !R.lit` is a complete launch gate **[proto]**. |
| Lift-off | `rocketStep` `flight.js:388`: thrust/weight > 1.02 → `st = 'fly'`, `R.t0 = t` | `flowStep()` (`flow.js:13`) sees `'pad' → 'fly'` with `R.on && !R.test` and calls `flowSnap()` (`flow.js:12`): `LAUNCH = {t, ves, ship}`. This runs exactly once per real flight, for the player aboard. `misPoll` sees `R.t0 !== FLOG.t0` and calls `newFlight()` (`mission.js:236`). |
| In flight | `FLIGHT.visuals` chain | `misPoll` every 0.2 s (`mission.js:234-260`), `repTrack` every frame (`polish.js:40-42`: `FLOG.topAlt/topV/topG/topQ/wentMoon`), `saveStep` every 4 s (`extras.js:26`). |
| Touchdown | `flight.js:443-448` | `R.landV = sp`, `st = 'landed'`, latched. Over 12 m/s or tipped: `explode()`. `misPoll` turns the `'fly' → 'landed'` edge into flags (`mission.js:250-253`), `repStep` shows the report (`polish.js:59`). |
| Crash | `explode(why)` `flight.js:524-533` | `st = 'dead'`, `deadT = 4`, debris. Wrappers: `extras.js:47` (burning wreck, **`flightClear()`**; calls the inner one with no arguments, the reason travels in `R.why`), `world.js:400` (`ye-boom`), `net.js:129` (guests ignore unless applying a snapshot), `polish.js:38` (`REP.why`). After 4 s `respawn()` (`flight.js:500,534`): `resetRocket()`, player back at the Space Centre. A fresh rocket is free today. |
| Get out | hatch → `getOut()` `flight.js:672-676` | Not while flying. On Home after a landing this ends the saved flight (`extras.js:26` clears the save when `!R.on && st === 'landed' && body === PLANET`). |
| Recover | `recoverVessel()` `flow.js:25-27`, allowed when `recoverOk()` (`flow.js:24`: landed on Home) and `canBoss()` | Resets rocket, `newFlight()`, `FLOG.recovered = true`, player to the Space Centre, clears save and `LAUNCH`, toast with distance and time. |
| End flight | `endFlight()` `flow.js:28-29` | Ship lost (or left where it is), back at the Space Centre. |
| Revert | `revertLaunch(toBld)` `flow.js:19-23` | Needs `LAUNCH` and `canBoss()`. Rewinds `G.t`, restores stations (`vesUnpack` + `vesSave`) and the design, fresh rocket, `newFlight()`, `flightClear()`. `toBld` opens the builder. Own ships (`ownShip()`) do not rewind the clock. |
| Quit | `toMenu()` `flow.js:30-33` | Saves first. |
| Test flights | `backToPad()` `flow.js:34` | |

The pause card's Flight section (`#pFlow`, built by `flowPause()` `flow.js:39-50` each time the card opens) and the buttons under the flight report (`flowRep`, `flow.js:55-60`) call these functions **by the name's value at the time the card is built**, so a wrapper installed before the first pause is picked up.

Flight report (`repShow(kind)`, `polish.js:43-57`): card `#rep` with outcome, touchdown speed and stars, distance from the pad on Home, and rows Flight time, Highest / Farthest out, Top speed, Peak g, Max Q, Fuel left, then "Missions done" from `FLOG.misNow` (`polish.js:39`). Auto-hides after 11 s (7 s on a crash; `flowRep` stretches that to 14 / 9 s). Structure to append to: `.rh` header, `b.rt` title, `.rs` sub, `.rg` grid of `div > span + b`, `.rm` missions line, `.rf` footer, `.rb` button row (flow.js).

Saves (`extras.js:6-28`, key `ye-flight`): `flightSave()` writes `{v, at, t, st, body, bot, fuel, lit, thr, chute, chA, sas, legs, t0, pos, vel, q, w, lp, lq, seat, view, flog: FLOG, ship, where}`; station.js adds `cargoM`, `cargoOut` (`station.js:289`); flow.js adds `launch: LAUNCH` and `dock` (`flow.js:63-66`). Because **the whole `FLOG` and the whole `LAUNCH` object are saved**, anything career.js puts in `FLOG.*` or on `LAUNCH.car` survives Continue for free **[proto: `LAUNCH.car` restored funds on revert]**. `flightLoad(d)` (`extras.js:16-24`, wrapped at `station.js:290`, `flow.js:67`) rebuilds the rocket with `resetRocket()` + `dropStage()`.

## 5. Missions

### Data shape

`MISD` (`mission.js:193-227`) is an array of

```js
{id: 'orbit', name: 'Orbit', d: 'one-line description', bonus: true /* optional */,
 steps: [[textOrFn, F => bool], ...],   // text may be F => string (live progress, see 'lap' and 'st5')
 done: F => bool}
```

Every check receives `FLOG` and may also read globals (`R`, `STAGES`, `VES`, `NODE`, `NAVT`, `SHIP`).

34 missions at run time **[measured]**, in list order: `hop, space, home, orbit, lap, down, flyby, moonorbit, moonland, moonwalk, back, mystery, rust, frost, high*, polar*, splash*, bull*, st1, st2, st3, st4, st5*, peak*, pebble, ember, fire, rover, geyser, in1, in2, in3*, in4*, in5*` (`*` = bonus). Sources: `mission.js:193-227` (15), `extras.js:102` (`mystery`, spliced after `back`), `station.js:293-302` (`st1-5`), `places.js:84-97` (6), `inside.js:239-244` (`in1-5`). PRODUCT.md says "23+", the notes say 15 in one place.

### State

- `MIS` (`mission.js:228`, saved whole to `ye-mis` by `misSave`, `mission.js:229`): `{done: {id: true}, cur: 'hop', mini: false, best: {id: stepsReached}}`.
- `FLOG` (`mission.js:230`): per-flight log. `newFlight()` (`mission.js:231`, wrapped `flow.js:73` to drop test stations) empties it and sets `{t0: R.t0, test: !!R.test, launched: false, maxAlt: 0, sweep: 0, lastT: G.t}`.
- `STEPS` (`mission.js:269`): `{id, done[], just[]}` for the card's tick animation.
- File-level `prevSt` (`mission.js:233`): the landing edge detector. `flightLoad` sets it (`extras.js:23`).

### Every FLOG flag and where it is set

| Flag | Set in | Meaning |
|---|---|---|
| `launched` | `mission.js:236,240` | has been in `'fly'` |
| `maxAlt` | `mission.js:240` | highest altitude over Home only (m) |
| `space` | `mission.js:240` | above `PLANET.atmo` (22 km) |
| `staged` | `mission.js:241` | `R.bot > 0` |
| `ap70`, `nearAp` | `mission.js:242` | Ap > 70 km; within 40 s of Ap above the air |
| `orbit`, `sweep`, `polar` | `mission.js:243` | Pe above the air and closed; angle swept in orbit (rad); inclination 70-110° |
| `highAp`, `deorbit` | `mission.js:244` | Ap > 3,000 km; was in orbit and Pe < 10 km |
| `tli`, `encounter` | `mission.js:245` | Ap > 4,000 km or an encounter predicted; `PRED.enc` |
| `goHome` | `mission.js:246,248` | return path with Home Pe < 20 km |
| `moonSOI`, `nearMPe`, `moonOrbit`, `moonLow`, `moonVeryLow`, `leftMoonGround` | `mission.js:247-248` | Moon only |
| `<world>SOI` (lower-case name: `moon`, `rust`, `frost`, `ember`, `pebble`) | `mission.js:255` | inside that world's pull |
| `<world>Landed` | `mission.js:250` | set down on it (also `moonLanded`, `rustLanded`, `frostLanded` by name) |
| `<world>Walk` | `mission.js:255` | on foot there after landing (also `moonWalk`, `mission.js:254`) |
| `landSpace`, `landOrbit`, `backHome` | `mission.js:251` | landed on Home after space / after orbit / after a Moon landing |
| `splash`, `bull` | `mission.js:252-253` | sea landing after 5 km; within 2 km of the pad after 10 km |
| `mysLand`, `mystery` | `extras.js:110,101` | landed within 2 km of the old probe; walked within 9 m |
| `peak`, `rover`, `geyser`, `fire` and `<id>Near`, `<id>Land` | `places.js:63-64` | on foot inside the landmark radius; within 1.5 km on foot; landed within 3 km (6 km for `fire`) |
| `released` (count), `dockedMod`, `newStation` | `station.js:146,150,152` | cargo let go; module joined a station; new station born |
| `dockShip`, `refuel` | `station.js:186-187`, `inside.js:161` | docked; tanks filled at a depot |
| `siIn`, `harvest`, `sci`, `sciNew`, `slept`, `tele`, `cupola` | `inside.js:116,160,169,173,178,184` | station interior actions |
| `recovered` | `flow.js:26` | set on the fresh log right after a recovery |
| `test` | `flow.js:72`, `mission.js:231` | nothing counts |
| `misNow[]` | `polish.js:39` | names of missions finished on this flight |
| `topAlt`, `topV`, `topG`, `topQ`, `wentMoon` | `polish.js:40-42` | report stats. `topAlt` is distance from Home's surface anywhere (unlike `maxAlt`) |

Flags reset on every new flight. Three are derived from the **local player on foot** (`<world>Walk`, landmark flags, `mystery`), the rest from the rocket.

### Polling and completion

- `misPoll(dt)` (`mission.js:234-260`; wrapped at `extras.js:110`) runs from `FLIGHT.visuals` (`mission.js:354`). It returns early while `!G.on`, restarts the log on a new flight, then throttles itself to 0.2 s. After the flags: `if (!F.test) for (const m of MISD) if (!MIS.done[m.id] && m.done(F)) misComplete(m);` then `misCard()`.
- `misComplete(m)` (`mission.js:261-263`): marks done, moves `MIS.cur` to the first undone mission if the finished one was current, saves, toast, `chime()`. Wrapper chain, outermost first: `polish.js:39` (pushes `FLOG.misNow`) → `flow.js:87` (queued toast `flowToast`) → original. A career wrapper installed in career.js sits between flow and polish.
- The landing flags need `misPoll` to **see** the `'fly' → 'landed'` edge. In the prototype a loop that stopped the frame at touchdown missed `landSpace`; with 12 more frames `home` completed. Real play is unaffected, scripts must tick after landing.
- `misCard()` (`mission.js:270-277`): card `#mis` (top right), shows the current mission, header `n/MISD.length · J`, a test-mode line, "best so far", current and next step only (CSS). `misList(show)` (`mission.js:278-281`): overlay `#misL` with one button per mission (sets `MIS.cur`) and a hide-steps toggle. J toggles it (`mission.js:104`), Esc / P close it first (`mission.js:103`). Both are plain function declarations (wrappable).
- `flowToast(head, sub)` (`flow.js:83`): queued toast, reusable for any payout message.
- `GUIDE.head` is set from `MIS.cur === 'polar'` every poll (`mission.js:257`).

## 6. Builder

- State `BLD` (`build.js:6`). `bldOpen()` (`build.js:280-285`) sets `G.paused = true`, hides the pause card, builds the catalogue, copies `SHIP` into `BLD.parts` / `BLD.paint`. `bldClose()` (`build.js:286-287`). While open a capture-phase key handler swallows all keys (`build.js:311-323`) and the world render is skipped (`build.js:325`). **This is the pattern for any full-screen career panel.**
- Opens from: B when not flying (`build.js:312`), `#menuBld`, pause card `#pBld` (`build.js:309`), hangar console and part pedestals (`world.js:134,152`), guests on the ground while the crew ship flies (`net.js:171-172`).
- Catalogue: `bldCatalog()` (`build.js:112-129`; wrapped by `station.js:279-280` to add the cargo module list). One button per part: `[data-add=key]` (35), `[data-rad=key]` (4), `[data-side=key]` (6 ready-made booster sets), `[data-sn]` booster count, `[data-cargo=key]` (8 modules) **[measured counts]**. The small line under each name comes from **`partStat(p)`** (`build.js:107-108`, a wrappable function): wrapping it puts a price on every catalogue line and stack row with one line of code **[proto, see `out/career/proto-2-builder.jpg`]**. The hangar pedestal labels also call it, but once, at boot (`world.js:128`).
- Ways a part enters a design: `bldHold` → `bldPlace` (pick up and click a green dot; `build.js:196,244`), `bldAdd(k)` (double click and hangar pedestals; `build.js:177-182`, wrapped `station.js:286`), `bldRadial(k)` (`build.js:183`), `bldSide(k)` (`build.js:187`), `bldCargo(k)` (`station.js:283`), `bldSet(parts, name, paint)` (load a preset or a saved design; `build.js:277`, used by `#bldLoad` at `build.js:303` and `#bldNew`). Part limit 40.
- Panels: `bldPanels()` (`build.js:130-165`; wrapped by `station.js:281`, `net.js:171`) fills `#bldStack`, `#bldNum` (mass, height, Δv, lift-off TWR, per-stage table, the `DV_NEED` chips, warnings) and sets `$('bldGo').disabled` (`build.js:163`). A wrapper can append a cost row and re-decide `disabled`.
- Stats: `shipStats(shipLayout(parts))` (`build.js:95-104`) → `{rows: [{S, i, m0, dv, dvS, twr, twrM, burn}], tot, totS, mass, h}`. `tot` is vacuum Δv; the chips compare `tot` with `DV_NEED` (`build.js:9,150`; also drawn on the hangar status board, `world.js:237`).
- Validation today: `partOk(d)` (`flight.js:166`: known part, known cargo, side parts known) for anything loaded or received, and in `bldLaunch` only "bottom stage has engine and fuel" (`build.js:292`).
- Launch: `bldLaunch()` (`build.js:289-299`): refuses while flying; `shipApply(BLD.parts, nm, BLD.paint)`; `bldSaveCur()` (writes `ye-ship`, `build.js:288`); `flightClear()`; starts the game if opened from the menu; `resetRocket()`; `board(); toPilot()`. Wrapped by `net.js:162-168` (crew ship vs own ship). `Enter` and `#bldGo` both call it by name.
- **Other ways a rocket reaches the pad without the builder:** hangar stand "Fly <name>" (`world.js:402-405`), Backspace (`flight.js:692`), respawn after a crash, revert, Continue, test jumps. All use the current `SHIP`. So locks belong on *what can become `SHIP`* (builder launch) and money belongs on *lift-off*, not on roll-out.
- `shipApply(parts, name, paint)` (`flight.js:211`) refills `STAGES`; `world.js:399` wraps it to rebuild the rocket on the hangar stand. Always follow it with `resetRocket()` before flying (meshes and `R.fuel` are stale until then).
- Designs: current design `SHIP = {name, parts, paint}` (`flight.js:164`), loaded from `ye-ship` at script load (`flight.js:213`). Saved designs: `ye-ships` map `{name: {parts, paint}}` (`build.js:8,302-304`). Presets `SHIP_PRESETS` (`flight.js:151-160` plus two in `station.js:284-285`): Lucas I, Hopper, Lander, Heavy, Sparrow (solids), Atlas Pro, Deep Space (nuclear), Mega Lifter, Station Hauler, Depot Hauler. The load menu is rebuilt by `bldShips()` (`build.js:166-169`, wrappable).
- A design part is `{k, fins?, bigfins?, legs?, rcs?, top?, cargo?, side?: {n: 2-4, pre?, dy?, a?, parts: [...]}}`. After layout each stage `S` in `STAGES` has `parts` (items `{k, p, d, i, y0, y1, ...}`; `d` is the design part, `k: 'adapt'` items are automatic adapters), `side` (`{n, items, ...}` for booster stages), `cap` (capsule stage, last), `dry`, `fuel`, `thrust`, `legs`, `cargoM`.

## 7. Parts, modules, presets

35 parts in `PARTS` (`flight.js:89-130`): 13 tanks, 11 engines, 4 solid boosters, 6 structure, 1 cargo bay. 4 `RADIAL` (`flight.js:144-145`). 8 `MODULES` (`flight.js:132-141`). `CAPSULE` 2.2 t with parachute, always on top (`flight.js:146`). Tank dry mass = 8% of fuel (ball 10%), solid dry = 16% (`flight.js:143`).

Proposed price rule (so parts added later get a price without a table entry), rounded to 10:

- tank: `0.04 × fuel kg + 30`
- engine: `1.2 × thrust kN + 6 × max(0, vacuum Isp − 280) (× 0.5 if nuke) + 100`
- solid: `0.03 × fuel kg + 0.3 × thrust kN + 40`
- structure: `dry kg + 40`; cargo bay 900; module `0.3 × mass kg`
- radial: fins 80, big fins 150, legs 200, RCS 150; capsule 800

Resulting prices **[measured with the rule above]**:

| Tanks | ƒ | Engines | ƒ | Solids / structure | ƒ |
|---|---|---|---|---|---|
| sS Mini tank 0.7 t | 60 | ant 25 kN 240/330 | 430 | flea 190 kN, 2.8 t | 180 |
| sL Mini tank L 1.5 t | 90 | cricket 60 kN 265/320 | 410 | hammer 310 kN, 6 t | 310 |
| sXL Mini tank XL 3 t | 150 | swift 80 kN 210/345 | 590 | thumper 950 kN, 24 t | 1,050 |
| ball 1.3 t | 80 | hopper 160 kN 250/320 | 530 | kraken 2,700 kN, 76 t | 3,130 |
| tS 2.5 t | 130 | spike 200 kN 295/335 | 670 | dec Decoupler | 160 |
| tM 5 t | 230 | twin 330 kN 262/300 | 620 | cone / coneL / coneH | 100 / 190 / 340 |
| tL 10 t | 430 | mule 520 kN 270/300 | 840 | wheel Gyro ring | 340 |
| tXL 20 t | 830 | vector 900 kN 290/315 | 1,390 | dock Docking port | 160 |
| hS 9 t | 390 | atom 65 kN 190/850 | 1,890 | bay Cargo bay | 900 + module |
| hM 18 t | 750 | titan 1,250 kN 275/305 | 1,750 | | |
| hL 36 t | 1,470 | mammoth 3,800 kN 282/310 | 4,840 | | |
| xM 40 t | 1,630 | | | | |
| xL 80 t | 3,230 | | | | |

Modules: hub 1,500, hab 2,700, lab 2,400, solar 960, depot 2,100, green 1,650, cupola 570, tele 1,260.

Presets with these prices **[measured: `shipStats` + the rule]**:

| Preset | Mass t | Builder Δv m/s | Lift-off TWR | Cost ƒ |
|---|---|---|---|---|
| Hopper | 13.7 | 3,853 | 3.48 | 2,150 |
| Lucas I | 35.9 | 6,925 | 1.33 | 3,990 |
| Lander | 46.8 | 7,152 | 1.02 | 4,360 |
| Sparrow (solids) | 55.6 | 7,662 | 1.87 | 4,940 |
| Heavy | 78.7 | 8,767 | 1.46 | 6,460 |
| Station Hauler (hub) | 115.8 | 5,898 | 2.22 | 9,870 |
| Atlas Pro | 176.7 | 9,420 | 2.44 | 10,680 |
| Depot Hauler | 179.7 | 6,363 | 2.40 | 13,310 |
| Deep Space (nuclear) | 240.6 | 16,730 | 1.53 | 18,560 |
| Mega Lifter | 419.8 | 12,287 | 2.01 | 23,320 |

## 8. localStorage keys

| Key | Owner | Content | Read at |
|---|---|---|---|
| `ye-set` | `game.js:20-21` | `SET`: `gfx, name, pick, scale, aa, sens, invY, taa` (career would add `mode`) | script load |
| `ye-mis` | `mission.js:228-229` | `MIS` | script load |
| `ye-ship` | `flight.js:213`, `build.js:288` | current design | script load |
| `ye-ships` | `build.js:7-8,302-304` | saved designs | on demand |
| `ye-flight` | `extras.js:7` (`SAVE_K`), also `flow.js:66`, `station.js:289` | the one flight save | on demand |
| `ye-world` | `station.js:100,102`, **`net.js:248`** | stations `{v, nameI, list}` | script load (`vesLoad()`, `station.js:306`) |
| `ye-sci` | `inside.js:9,169` | `SCI = {n, done: {key: count}}` from the station lab | script load |
| `ye-boom` | `world.js:210,400` | time of the last explosion | on demand |

No key is versioned per mode, and four are read at script load into `const` objects. See 13.2 for how career keeps its own copies without touching these.

## 9. Where UI can show funds and science

- `#hud` (`index.html:244`, top left, `#hLoc` + `#hInfo`): visible on foot ("Space Centre · Local time") **and in flight** ("Flying · Local time · Time ×4"), hidden in the map. A third line appended with `$('hud').appendChild(...)` is the cheapest always-on chip. `updateHud` (`game.js:1271-1276`) only writes the two existing children.
- Flight report `#rep`: the natural payday card (see 4).
- Pause card `#pause .tcard` (`index.html:287-300`): `flow.js:51` and `net.js:296` both insert a block after `.pb`; do the same for a Career block (funds, science, buttons).
- Builder: top bar `.btop` (`index.html:302-303`, there is a `.sp` spacer before Close / Launch), `#bldNum` through a `bldPanels` wrapper, catalogue lines through `partStat`.
- Main menu: `#misSum` line, and room in `.card` above `#play`.
- Mission card `#mis` and list `#misL`: reward text per mission through `misCard` / `misList` wrappers.
- In the world: hangar status board canvas (`boardDraw`, `world.js:218-240`, redrawn on `shipApply`), "days since the last explosion" board (`WLD.boomDraw`, `world.js:209-212`), mission-control live screens (`SCR` / `screenMat(name, k)` / `updateScreens`, `flight.js:899-962`; a new screen name is a new canvas drawn every 0.35 s when someone is near).
- Style rules from the UI redesign: light plates (`--plate`, `--ink`, one red `--red`), 1 px rules, Archivo, `.key` caps, no emoji glyphs. `ƒ` renders in Archivo (seen in the prototype screenshot). Inject CSS the way `flow.js:90-97` does.
- 800 px wide is the narrow layout; check at 1280×720.

## 10. Walk-in places and interaction hooks

- Site frame: x east, y up, z south; `siteToBody` / `bodyToSite` (`game.js:1167-1168`); helpers on `site.H` (`game.js:1163`); collision boxes `site.boxes`. Player spawn `(0, 1, 46)` in front of the hangar door (`game.js:1172`). Pads at `(260, 3.4, 40)` and `(260, 3.4, -70)` **[measured]**.
- **Hangar** (centre `(0, 0)`, 46 × 52 m, `game.js:991`): interactions are `WLD.acts` entries `{x, z, r, t (string or function), fn}` (`world.js:7`). 17 today **[measured]**: the stand `(0, -2.2)` "Fly <ship>" (`world.js:402`), the build console `(14, 18.6)` (`world.js:152`), 15 part pedestals along x ≈ ±15 (`world.js:134`, each opens the builder and calls `bldAdd(k)` or `bldRadial`). Pedestals exist for only 15 of the 39 parts (ant, swift, hopper, mule, titan, dec, fins, legs, hL, hM, tL, tM, tS, sL, sS).
- The near-check lives in the `FLIGHT.hideHud` wrapper (`world.js:407-410`): on foot on Home, **only within ±30 m of the hangar centre and below y 3**, nearest act within its radius → `WLD.near`, prompt in `#act`. F is handled at `world.js:411` (`WLD.near.fn()`).
- **Mission control** (x −97..−67, z 59..81, door at the south-east x −73.5..−71; `game.js:1011-1100`): no interactions today. Lobby reception desk at `(-69.6, 75.5)` with a live monitor (`game.js:1067`), model rocket plinth `(-70.5, 64)`, three tiers of consoles, front screens, stairs on the west wall, glass deck upstairs (floor y ≈ 6) with observation desk, telescope `(-68.6, 60.2)`, meeting table `(-84, 67)`. `TESTS.mc()` puts you at `(-72.25, 0.1, 79)`.
- A desk **outside** the hangar box works with a second `hideHud` wrapper that sets `WLD.near` itself; the existing F handler then fires it **[proto: prompt "F · Contracts desk" at the reception desk, F fired; `out/career/proto-3-desk.jpg`]**:

```js
{ const h0 = FLIGHT.hideHud, v = new V3(); FLIGHT.hideHud = function () { h0.call(this);
    if (WLD.near || !G.on || G.paused || R.on || P.body !== PLANET || !site.p) return; const s = bodyToSite(P.pos, v);
    for (const a of CAR_ACTS) if (Math.abs(s.y - (a.y || 0)) < 3 && Math.hypot(s.x - a.x, s.z - a.z) < a.r) { WLD.near = a; const el = $('act'); el.classList.remove('hidden'); el.textContent = typeof a.t === 'function' ? a.t() : a.t; } }; }
```

- Other candidates: the hangar mezzanine planning office (y 7, `world.js:153-170`; needs its own y), the rocket garden lawn `(70, 92)`, the tracking station, the control tower.
- In the capsule the same `#act` prompt is driven by `cabinNear()` / `cabinAct()` (`flight.js:995-1003`).

## 11. Multiplayer facts that matter

- Relay room: one host, up to 4 guests (`net.js:11-52`). Host → everyone: `Net.send(o)`. Guest → host only: `Net.send(o)`; the host's handler gets `m.from`. The host re-broadcasts a guest message only if its type is in `Net.relayT` (`po, rs, ch, ship, ves, nd, em, od, os, ox`). Host → one guest: `Net.send1(id, o)`. So new host-authoritative messages need **no** relay entry.
- On join the host sends `wel` (`net.js:260-262`: ship, stations, rocket snapshot, clock, authority, colour); the guest applies it (`net.js:254-259`).
- One crew ship; whoever sits in the Pilot seat simulates it (`NET.auth`, `isAuth()`), others mirror snapshots (`applySnap`, `net.js:111-122`): `R.st`, `R.bot`, `R.lp`, fuel, `G.t` all follow. So **every client sees the same `'pad' → 'fly' → 'landed'` edges and runs its own `misPoll`**: missions complete separately on every client and each client writes its own `ye-mis`. The on-foot flags (walks, landmarks) are per player.
- A guest may fly an own ship (`NET.own`, `net.js:162-168`): simulated locally, shown to others as a ghost.
- Only the host (or the owner of an own ship) may revert / recover / end (`canBoss()`, `flow.js:10`).
- `Net.on('ves')` on a guest writes the host's stations into the guest's own `ye-world` (`net.js:248`), and the guest's own `vesSave` calls do too. Joining a friend replaces your saved stations.
- When the host leaves, guests drop to solo (`_hostgone`, `net.js:264`).
- Pausing sets local `dt` to 0 (`game.js:1284`); if the authority pauses, the shared rocket stops.

## 12. Measured numbers

All flown with the game's own physics (`FLIGHT.step`, 50 ms steps), hands-free: straight up with SAS Up, or the ascent guide (5), which stages, cuts at Ap 80 km and circularises. Costs use the price rule in 7.

### What "to orbit" really costs

| Rocket | Builder Δv | TWR | Result on the guide | Δv spent to orbit |
|---|---|---|---|---|
| Lucas I | 6,925 | 1.33 | 80 × 79 km, 6,604 kg left (3,551 m/s) | 3,374 |
| tM + Swift / dec / tL + Mule | 5,433 | 2.44 | 82 × 69 km, 1,983 m/s left | 3,450 |
| Mini XL + Cricket / dec / Hammer | 3,678 | 2.16 | 70 × 25 km, 115 m/s left | 3,563 |
| tM + Hopper / dec / Hammer | 4,130 | 1.83 | 80 × 80 km, 514 m/s left | 3,616 |
| tS + Cricket / dec / tM + Hopper + 2 Fleas | 4,532 | 2.59 | 80 × 80 km, 938 m/s left | 3,594 |
| Hopper preset (tL + Mule) | 3,853 | 3.48 | 81 × 78 km, 142 m/s left | 3,711 |
| Mini XL + Cricket / dec / tM + Hopper | 3,991 | 1.07 | 80 × 74 km, empty | 3,991 |
| tM + tS + Hopper (one stage) | 3,626 | 1.16 | fell back, Ap 36 km | n/a |
| tS + Hopper / dec / Hammer | 3,396 | 2.22 | fell back, Ap 41 km | n/a |
| tM + Hopper (one stage) | 2,924 | 1.54 | fell back, Ap 68 km | n/a |

**Orbit needs about 3.4 to 3.7 km/s of builder Δv with a lift-off TWR over 1.3, not the 2.9 the builder shows.** `DV_NEED` (`build.js:9`) is `Orbit 2900, Moon flyby 3800, Moon orbit 4100, Moon landing 4800, There and back 6500`. A tM + Hopper (2,924) lights the "Orbit" chip green and cannot reach orbit. From the Lucas I flight plus vis-viva: flyby ≈ 4,230, Moon orbit ≈ 4,540, Moon landing ≈ 5,180, there and back ≈ 6,130 before margin. The last row is honest; the first four are 0.4 to 0.6 km/s short. With money on the line this matters. Suggested: `Orbit 3500, Moon flyby 4300, Moon orbit 4600, Moon landing 5300, There and back 6500`.

### Straight up (first career flights)

| Rocket | Cost ƒ | Top | Lands | From the pad |
|---|---|---|---|---|
| Capsule on a Flea (fins) | 1,060 | 45 km | chute, 5.6 m/s, 9.7 min of game time | 3.6 km |
| Capsule on a Hammer | 1,190 | 209 km | chute | 32 km |
| Mini tank L + Cricket | 1,380 | 15.6 km (TWR 1.17) | chute | 0.6 km |
| Mini tank XL + Cricket | 1,440 | does not lift (TWR 0.85) | | |
| tS + Hopper | 1,540 | 25.7 km | chute | 1.3 km |
| tM + Hopper | 1,640 | 201 km | chute | 30 km |
| Flea / dec / Hammer | 1,530 | 517 km | chute | 111 km |
| Mini XL + Cricket / dec / Hammer | 1,910 | 755 km | chute | 189 km |

A capsule on a single Flea already passes 22 km, so **First hop, Touch space and Safe return all complete on the first flight [proto]**.

### What each world costs (vis-viva from an 80 km orbit, ascent taken as 3,400)

| World | Transfer burn | Capture to low orbit | Land | Fly by | Orbit | Land | Land and return | Coast | 
|---|---|---|---|---|---|---|---|---|
| Pebble (4,000 km) | 701 | 406 | 39 | 4,100 | 4,510 | 4,550 | 4,990 | 1.7 h |
| Moon (12,000 km) | 856 | 311 | 641 | 4,260 | 4,570 | 5,210 | 6,160 | 7.4 h |
| Ember (20,000 km) | 891 | 243 | 443 | 4,290 | 4,530 | 4,980 | 5,660 | 15 h |
| Rust (30,000 km) | 908 | 223 | 440 | 4,310 | 4,530 | 4,970 | 5,630 | 28 h |
| Frost (52,000 km) | 923 | 161 | 261 | 4,320 | 4,490 | 4,750 | 5,170 | 63 h |

**Every world costs about the same Δv; the Moon is the most expensive round trip.** Distance only adds coast time (warp goes to ×100,000) and aiming difficulty. Progression cannot be gated by "a bigger rocket reaches a farther world". It has to come from part unlocks, payload (station modules weigh 2 to 9 t) and what pays.

## 13. DESIGN: career mode

### 13.1 The loop

1. **Pick a goal.** The mission card always shows one: the next First, or a contract you took. Three contract offers wait at the desk.
2. **Build inside a budget.** The builder shows cost against funds and locks what is not researched.
3. **Fly.** Unchanged.
4. **Payday.** The flight report lists what the flight earned: discoveries, Firsts, contracts, parts recovered, net.
5. **Spend.** Research one node; the new parts are marked New in the builder. The next goal is already on the card.

Two currencies, nothing else: **funds (ƒ)** buy rockets, **science** buys parts. No reputation, no deadlines, no upkeep. Discoveries are banked the moment they happen, so even a crash leaves something.

### 13.2 Mode and saves (Sandbox untouched)

- Main menu gets a two-button segment "Career | Sandbox" above Play (same `.seg` look as Graphics). It remembers the last choice in `SET.mode` (`ye-set`). First visit: Career if `ye-mis` has no done missions, else Sandbox stays selected, so nothing changes for existing players until they choose. Under it one line: "Career · ƒ4,140 · 21 science · 3 of 34 firsts", and "New career" (two clicks).
- **Storage remap (zero edits to existing files) [proto]:** career.js wraps `Storage.prototype.getItem / setItem / removeItem`; while career is on, the keys `ye-mis`, `ye-ship`, `ye-flight`, `ye-world`, `ye-sci` are read and written as `yc-mis` ... `yc-sci`. All existing code keeps using its literal keys. Prototype run: after a career flight the store held `yc-mis` (hop, space, home done), `yc-ship` (Flea Hopper), `yc-flight`, `yc-world`, and `ye-mis` / `ye-ship` were byte-for-byte what sandbox wrote before. `ye-set`, `ye-ships` (designs are shared blueprints), `ye-boom` are not remapped. A guest in someone else's career uses a third prefix `yg-` (scratch, wiped on join), so a guest's own saves are never written.
- Career's own state lives in `ye-career` (not remapped), see 13.9.
- **Switching mode in memory** (menu only, `G.on` false): flip the flag, then reload the four objects that were read at script load:
  - `MIS`: `for (k in MIS) delete MIS[k]; Object.assign(MIS, {done: {}, cur: 'hop', mini: false}, parsed)`.
  - `SHIP`: repeat `flight.js:213`; **when the key is missing fall back to the default** (sandbox: `SHIP_PRESETS['Lucas I']`, career: the starter design), then `shipApply` + `resetRocket()`. The prototype forgot the fallback and kept the career ship in sandbox.
  - Stations: `vesUnpack([])` (`net.js:185`, removes meshes and empties the list) then `vesLoad()` **[measured: works]**.
  - `SCI`: `SCI.n = 0; SCI.done = {}; Object.assign(SCI, parsed)`.
  - then `menuRefresh()` (Continue now reads the right flight save) and the `#misSum` text.
- Alternative if the remap is disliked: five small edits (see 15, option B).

### 13.3 Money

- Start: **ƒ3,000**. Starter design "Flea Hopper" = capsule + Flea + fins, ƒ1,060.
- Prices: the rule and table in 7. A per-part override table is optional.
- **Charged at lift-off**, not at roll-out. Gate: wrapper on `stage()` refuses ignition on the pad when the rocket costs more than the funds ("Lucas I costs ƒ3,990. You have ƒ2,400") **[proto]**. Charge: on the `'pad' → 'fly'` edge of a real flight (`!R.test && !FLOG.test`) **[proto]**.
- **Recovery:** at the first safe touchdown on Home after a paid lift-off, refund everything still attached (capsule ƒ800 plus any stage you kept) × `(1 − 0.4 × min(1, distance from the pad / 1,000 km))`. Automatic, shown on the report ("Recovered 3.6 km from the pad +ƒ800"). Dropped stages are gone. Landing a whole stage on legs pays back that stage: a reason to build reusable landers. Lift off and set straight down again = net zero, so no exploit. **[proto: Flea flight 3,000 − 1,060 + 300 + 500 + 600 + 800 = 4,140]**
- Crash: nothing back. **[proto: 4,140 → 3,080]**
- **Revert to launch stays and gives the money back** (the career state is snapshotted on `LAUNCH.car`, which flow.js already stores in the flight save) **[proto: 2,480 → 3,540 after revert]**. This keeps the tone calm: losing money is something you accept, not something a slip does to you.
- Safety net: back at the Space Centre with less than ƒ1,500 and no flight open, the funds are topped up to ƒ1,500 once per launch, with a dry line ("The minister signs another cheque. He does not look up."). A Flea flight is always affordable and always profitable, so a career can never dead-end.

### 13.4 Science and the tech tree

Science comes from three places:

1. **Discoveries** (first time only, banked at once, toast "+5 science · first time above the air"): a key per place and situation. Home: flying 2, above 10 km 3, space 5, orbit 8, Ap over 3,000 km 6, splashdown 3, each land biome landed in 3 (grass, sand, rock, snow from `colorAt`'s `_wt` weights, `game.js:149-151`). Each other world with base value B (Pebble 6, Moon 8, Ember 10, Rust 12, Frost 14; default for a new world: `6 + 2 × log2(orbit / 4,000 km)`): in its pull B, low orbit 1.5 B, landed 2 B, walked B, second biome B (Moon mare vs highland from `mareAt`, `game.js:110`; Ember Fire Mountain from `emberFM`, `game.js:97`). About 330 in total. If the planets work adds real biomes, career should call one function `biomeOf(body, dir)` with these as fallbacks.
2. **Firsts** (the 34 existing missions) pay funds and science, table in 13.5. About 365 science in total.
3. **Station lab**: `inside.js:168` already gives +10 per new world / orbit band and +1 per repeat into `SCI.n`. Career adds the change in `SCI.n` to its science each poll. Up to 120.

Tree: 11 nodes to buy, 554 science in total (about two thirds of what exists, so nobody has to do everything). One screen of tiles, no dragging.

| Node | Cost | Needs | Unlocks |
|---|---|---|---|
| Start | 0 | | Capsule, Flea, Mini tank, Mini tank L, Cricket, Nose cone, Fins |
| Staging | 8 | Start | Decoupler, Hammer, Mini tank XL |
| Rocketry | 18 | Staging | Tank S, Tank M, Hopper, Nose cone L |
| Strap-ons | 18 | Staging | side boosters (the feature), Twin, Gyro ring |
| Upper stages | 30 | Rocketry | Swift, Tank L, Mule |
| Landers | 40 | Upper stages | Landing legs, Ant, Ball tank, RCS |
| Heavy lift | 50 | Upper stages | Tank XL, Heavy tank S, Heavy tank, Vector, Spike, Thumper, Big fins, Nose cone XL |
| Stations I | 50 | Upper stages | Docking port, Cargo bay, modules Core hub, Solar wings, Cupola |
| Stations II | 60 | Stations I | modules Habitat, Science lab, Fuel depot, Greenhouse, Space telescope |
| Super heavy | 80 | Heavy lift | Heavy tank L, Mega tank, Titan, Kraken |
| Nuclear | 90 | Landers + Heavy lift | Atom |
| Mega | 110 | Super heavy | Mega tank L, Mammoth |

Default node for a part nobody listed: tanks by fuel (≤ 1.5 t Start, ≤ 3 t Staging, ≤ 5 t Rocketry, ≤ 10 t Upper stages, ≤ 20 t Heavy lift, ≤ 40 t Super heavy, else Mega); engines by thrust (≤ 60 kN Landers, ≤ 160 Rocketry, ≤ 520 Upper stages, ≤ 1,000 Heavy lift, ≤ 1,500 Super heavy, else Mega; vacuum Isp over 500 → Nuclear); solids by fuel (≤ 2.8 t Start, ≤ 6 t Staging, ≤ 24 t Heavy lift, else Super heavy); structure Staging; cargo and modules Stations I.

What the first three nodes do, with measured rockets:

- **Start** (Flea): 45 km and back. Firsts 1 to 3 in one flight, 21 science.
- **Staging** (8): Flea / dec / Hammer goes to 517 km. Mini XL + Cricket / dec / Hammer (ƒ1,910) reaches a 70 × 25 km orbit with 115 m/s to spare on the autopilot: orbit is possible here for a careful pilot.
- **Rocketry** (18): tM + Hopper / dec / Hammer (ƒ2,110) reaches 80 × 80 km with 514 m/s left: orbit is comfortable.
- **Upper stages** (30): tM + Swift / dec / tL + Mule (ƒ3,130) is in orbit with 1,983 m/s: Moon flyby (856) and Moon orbit (+311). Lucas I without legs (ƒ3,790) has the Δv for the Moon round trip (setting down on the engine bell was not tested); with Landers (40) it is the full Lucas I (ƒ3,990).

Locks apply to the builder only: locked parts are greyed in the catalogue with "Research: Rocketry (18)", `bldAdd` / `bldHold` / `bldRadial` / `bldSide` / `bldCargo` refuse them, loading a design with locked parts is allowed (you can look) but Launch is disabled and lists what is missing.

### 13.5 Firsts: rewards for the existing missions

The first six, in order:

| # | First | Pays | Science | Rocket that does it |
|---|---|---|---|---|
| 1 | First hop (2 km) | ƒ300 | 2 | Flea, ƒ1,060 |
| 2 | Touch space (22 km) | ƒ500 | 3 | same flight |
| 3 | Safe return | ƒ600 | 3 | same flight |
| 4 | Orbit | ƒ2,000 | 8 | ƒ1,910 (Staging) or ƒ2,110 (Rocketry) |
| 5 | Around the world | ƒ800 | 4 | same flight |
| 6 | Come home | ƒ1,500 | 6 | same flight |

The rest (funds / science): flyby 2,500 / 10, moonorbit 3,000 / 12, moonland 5,000 / 20, moonwalk 1,500 / 8, back 6,000 / 25, mystery 3,000 / 15, pebble 4,000 / 15, ember 5,000 / 20, fire 4,000 / 15, rust 6,000 / 25, rover 4,000 / 15, frost 8,000 / 30, geyser 5,000 / 15, st1 4,000 / 10, st2 4,000 / 10, st3 2,000 / 8, st4 4,000 / 10, st5 10,000 / 20, in1 1,000 / 5, in2 2,000 / 10, in3-5 800 / 5 each; bonus: high 1,000 / 5, polar 1,500 / 8, splash 400 / 3, bull 600 / 4, peak 300 / 6. Total about ƒ96,000 and 365 science. Default for a mission nobody listed: ƒ1,000 and 3 science per step, halved for bonus.

Two new Firsts that career.js appends to `MISD` as the end of the road: **Outpost** (a station around another world: `VES.list.some(V => V.b !== 0)`, ƒ25,000 / 40) and **Grand tour** (landed on all five worlds, tracked in the career save, ƒ20,000 / 40).

Money check for the opening (from the measured flights): start 3,000 → flight 1 on a Flea: −1,060 + 1,400 + 800 = **4,140** and 21 science (buy Staging, 13 left) → flight 2, Flea / dec / Hammer out to sea: −1,530 + 400 (splash) + 3 + 3 science + about 770 back = **3,780**, 19 science (buy Rocketry) → flight 3, orbit on ƒ2,110: +2,000 + 800 + 1,500 + about 600 back = **6,570**, about 30 more science (buy Upper stages). The tight spot: one crash on the orbit rocket without reverting leaves ƒ1,670, and one tourist hop (cost 1,060, back 800, pays 700: net +ƒ440) is exactly what the next attempt needs. If playtests show this pinches, start with ƒ4,000 instead; nothing else in the table moves.

### 13.6 Contracts (the reason to fly again)

Three offers at a time, two may be active. Declining rerolls that slot. No deadlines. Offers come from templates whose prerequisites are met; the random seed and the offers are saved so a reload does not reroll. A contract object is the same shape as a mission (`id, name, d, steps, done`) so the card, step ticks and toasts work unchanged; only `{tpl, params, pay, sci}` is saved and the functions are rebuilt on load.

| Template | Condition (existing data) | Pays | From |
|---|---|---|---|
| Space tourist | `F.landSpace` | ƒ700 | start |
| Orbit tourist | `F.landOrbit` | ƒ2,500 | after Orbit |
| Altitude record | `F.topAlt` above the next rung of 100 / 250 / 500 / 1,000 / 3,000 / 10,000 km | ƒ400 to 4,000 | start |
| Precision landing | landed on Home within 5 / 2 / 1 km of the pad after space (career stores the distance at touchdown) | ƒ800 to 2,000 | after Safe return |
| Fly-by photo | `F[world + 'SOI']` and a pass under 50 km | ƒ2,500 to 6,000 | after Orbit |
| Sample return | `F[world + 'Landed']` then a Home landing on the same flight | ƒ6,000 to 12,000 | after Moon landing |
| Satellite | a module released into a given orbit band (wrap `vesNew`, `station.js:105`, and read `orbitEl`) | ƒ5,000 to 9,000 | Stations I |
| Resupply | dock with a named station (`F.dockShip` and `DK.V.id`) | ƒ3,000 | after Visit the station |

Active contracts are polled in a `misPoll` wrapper with its own 0.5 s throttle. To show one on the card, push it into `MISD` while active and remove it when paid (the header count `n/MISD.length` then includes it; replace the header through the `misCard` wrapper if that bothers).

### 13.7 Screens

- One overlay, "Program", with three tabs: **Contracts**, **Research**, **Firsts**. J opens it in career (it replaces the mission list there), the pause card has a button, and two places in the world open it with F: the reception desk in mission control (Contracts) and a bench in the hangar (Research). Built like the builder: `G.paused = true`, capture-phase keys, Esc closes (see 16, pointer lock).
- HUD chip: third line in `#hud`: `ƒ4,140 · 21 science`.
- Builder: cost and funds in the top bar, price on every catalogue line, locks, Launch disabled with the reason.
- Flight report: a payday block and the net result.
- Test menu in career is labelled "Simulator: free practice, nothing counts" (it already sets `FLOG.test`, which blocks charging, discoveries, rewards and saves).

### 13.8 Multiplayer

**The career belongs to the host.** It is the host's save; guests play in it and take nothing home.

- Host picks Career, then hosts. Right after `wel` the host sends `{t: 'car', s: <career state>}` to the joiner, and to everyone whenever the state changes (at most twice a second).
- A guest who receives `car` switches to a guest view: career rules on, state from the host, storage remapped to `yg-*` so the guest's own career and sandbox are untouched. Leaving the room returns the guest to their own mode. If the host drops, the guest keeps flying solo on the last state; nothing is saved.
- **Only the host changes the books.** The host runs the same edge detection on the mirrored crew ship (lift-off, landing, crash, mission flags all mirror), so charging, recovery and rocket-based Firsts need no messages. Guests ask for the rest with `{t: 'carq', k, ...}` (guest → host, not relayed): `flag` (an on-foot flag such as `moonWalk` or a landmark, whitelisted), `disc` (an on-foot discovery), `buy` (research a node), `con` (take / drop a contract), and for a guest's **own ship** `fly` (cost), `rec` (refund), `end`. The host applies and broadcasts. Friends only: no validation beyond a whitelist.
- Everyone may research and take contracts (it is one shared pot; chat exists). Revert stays host-only as today (`canBoss`), and restores the career snapshot.
- Guests still see mission toasts from their own `misPoll`; rewards are granted once, on the host. Their `MIS.done` is overwritten from the host state so cards agree.

### 13.9 Career save

`ye-career`: `{v: 1, funds, sci, tech: {staging: 1, ...}, seen: {'Home:space': 1, ...}, worlds: {moon: 1, ...}, con: {seed, offers: [...], active: [...], rec: {alt: 0}}, flight: {cost, t0, open} | null, sciN, stats: {flights, crashes, spent, earned}, at}`. Written on every change (rare) and on `pagehide`. `flight` must be in the save so a recovery after Continue still refunds. "New career" removes `ye-career` and the five `yc-*` keys.

### 13.10 From first hop to a station at another world

| Stage | Research | Rocket (cost) | What you do | Typical funds after |
|---|---|---|---|---|
| 1 Hops | Start | Flea (1,060) | 45 km and back; hop, space, safe return | 4,100 |
| 2 Far and wet | Staging | Flea / Hammer (1,530) | 500 km, splashdown, bullseye, first tourist | 4,500 |
| 3 Orbit | Rocketry | tM + Hopper / Hammer (2,110) | orbit, a lap, come home | 6,500 |
| 4 Moon and back | Upper stages, Landers | Lucas I (3,990) | flyby, orbit, landing, walk, return, the old probe | 20,000 + |
| 5 Other worlds | Strap-ons, Heavy lift | Heavy class (6,500) | Pebble, Ember, Rust, Frost, landmarks, sample returns | 40,000 + |
| 6 Stations | Stations I, II | Station Hauler (9,900 per module) | hub, second module, dock, lab science, depot | sinks 10,000 per launch; satellite and resupply contracts keep it level |
| 7 Outpost | Super heavy or Nuclear | Atlas Pro class with a bay (11,000 +) | carry a hub to another world's orbit and release it | end screen; sandbox-style play continues |

Stations are the money sink the mid game needs; from stage 4 on, funds only limit how big and how often.

## 14. Hook list for `space/career.js`

`CAR.on` guards every wrapper, so sandbox runs the original code path.

| Wrap | Where it is | Career does |
|---|---|---|
| `Storage.prototype.getItem / setItem / removeItem` | browser | key remap (13.2) |
| `boot` | chain ends at `flow.js:79` | after `b0()`: build menu segment, HUD chip, overlay, CSS; wrap `repShow` and `$('play').onclick`; apply the saved mode |
| `$('play').onclick` | `game.js:1352` | enter the chosen mode before the game starts |
| `toMenu` | `flow.js:30` | save; refresh the menu line |
| `stage` | `flight.js:347` (wrapped `extras.js:64`) | pad gate: funds, and no locked parts |
| `FLIGHT.visuals` | | 2 Hz poll: lift-off edge (charge, open flight), Home landing edge (refund), discoveries, `SCI.n` delta, safety net, chip text |
| `flowSnap` | `flow.js:12` | add `LAUNCH.car` (career state before the charge) |
| `revertLaunch` | `flow.js:19` | restore `LAUNCH.car` |
| `explode` | `flight.js:524` (4 wrappers) | close the flight, count the crash |
| `endFlight`, `recoverVessel` | `flow.js:25-29` | close the flight (refund already paid at touchdown) |
| `flightLoad` | `extras.js:16` (wrapped twice) | nothing needed if `flight` is in `ye-career`; set a "loading" flag if any `resetRocket` logic is added |
| `misComplete` | `mission.js:261` (2 wrappers) | pay the First; in a room: host only |
| `misPoll` | `mission.js:234` (wrapped `extras.js:110`) | poll active contracts; career-only flags (`F.carPadD`, `F.carBack_<w>`) |
| `misCard`, `misList` | `mission.js:270,278` | reward line; J opens the Program overlay |
| `partStat` | `build.js:107` | price prefix |
| `bldCatalog` | `build.js:112` (wrapped `station.js:279`) | lock and New marks on `[data-add]`, `[data-rad]`, `[data-side]`, `[data-cargo]` |
| `bldPanels` | `build.js:130` (wrapped twice) | cost row; Launch enabled only if affordable and unlocked |
| `bldAdd`, `bldHold`, `bldRadial`, `bldSide`, `bldCargo` | `build.js:177,196,183,187`, `station.js:283` | refuse locked parts with a hint |
| `bldLaunch` | `build.js:289` (wrapped `net.js:162`) | refuse locked designs |
| `bldShips` | `build.js:166` | mark presets you cannot build yet |
| `repShow` (inside boot) | `polish.js:43`, wrapped by `flow.js:55` | payday block |
| `FLIGHT.hideHud` | `world.js:407` | desks outside the hangar (10) |
| `vesNew` | `station.js:105` | satellite contracts; Outpost |
| `Net.handlers.wel`, `Net.handlers._join` | `net.js:254,260` | send / receive `car`; new `Net.on('car')`, `Net.on('carq')` |
| `TESTS` labels | `flight.js:1058` | nothing to wrap: `FLOG.test` already blocks everything |

Size: about 350 to 450 dense lines for all of it, in the house style (station.js is 307).

## 15. Minimal edits to existing files

Option A (recommended, remap in career.js):

1. `space/index.html`: one line, `<script src="career.js?v=1"></script>` between `models.js` and `polish.js` (`index.html:333-334`).
2. `space/build.js:9`: `DV_NEED` numbers (12), or let career.js write `DV_NEED[i][1]`. Better in the file: sandbox players get honest chips too.
3. `space/world.js:399`: pass `paint` through (bug 17.1). Needed so a reverted or continued career ship keeps its colours.
4. `docs/notes/yeship.md`, `space/PRODUCT.md`: document the mode (repo rule).

Option B (explicit keys instead of the remap), five more one-word edits: `mission.js:229` key from a variable; `extras.js:7` `let SAVE_K`; `station.js:100,102` and `net.js:248` key from a variable; `inside.js:9,169` the same; and still an in-memory reload on mode switch. More honest to read, more files touched, and it does not protect keys other engineers add this round.

Nothing else needs to change. Menu controls, overlay, HUD chip and CSS are created by career.js, the way flow.js, net.js and inside.js do.

## 16. Gotchas

- **Pointer lock and overlays.** Leaving pointer lock pauses the game unless `overlayOpen()` is true, and that only knows `#misL` and `#test` (`mission.js:348-349`; it is a `const`). A career overlay must either pause on purpose like the builder (`build.js:281-287`) or it will get the pause card on top.
- **Harness: never let the page take pointer lock** (HARNESS.md, pitfall 1).
- `resetRocket()` has 17 call sites; `$('play').click()` has 7 (Play, Enter in the name box, Continue twice, builder launch, test mode, host, join); `shipApply` must be followed by `resetRocket()`.
- `misPoll` returns before anything when `!G.on`; `flowSnap` needs `R.on` (the host on foot while a guest pilots gets no `LAUNCH`): the career lift-off detector must be its own edge check on `R.st`, not `flowSnap`.
- `explode` wrappers disagree on arguments (`extras.js:47` drops them); read `R.why` / `REP.why`.
- Toasts and hints run on real-time timers; `flowToast` queues, `showHint` overwrites.
- `FLOG` is emptied by `newFlight()` on recover, revert, end, and on the first poll of the next flight: copy what the report needs before calling the original.
- Hangar pedestal labels are painted once at boot (`world.js:128-130`): prices or locks will not appear there without a redraw.
- `MIS.best`, `STEPS` and `prevSt` are session state tied to `MIS`; reset `STEPS.id = ''` on a mode switch.
- Guests' `MISD`-based toasts fire locally; pay on the host only.
- A career poll at 2 Hz with no allocations costs nothing; do not add per-frame DOM writes (the lag passes removed those).

## 17. Bugs and oddities found on the way

1. **Paint never reaches the rocket [measured].** `world.js:399` wraps `shipApply` as `function (parts, name) { a0(parts, name); hangarRocket(); }` and drops the third argument. `shipApply(SHIP.parts, 'X', {base: '#c9302c'})` leaves `SHIP.paint.base` at `#f1f0ec`; choosing a paint in the builder and pressing Launch leaves `SHIP.paint` and the saved `ye-ship` unchanged. Fix: `function (...a) { a0(...a); hangarRocket(); }`. This belongs to "more customisable ships".
2. **`DV_NEED` is 0.4 to 0.6 km/s optimistic for orbit, flyby, Moon orbit and Moon landing** (12).
3. Joining a friend's room overwrites the guest's saved stations (`net.js:248`).
4. The hangar sign still reads "YE SHIP" (`out/career/proto-3-desk.jpg`).
5. `PRODUCT.md` says "30 rocket parts, 23+ missions"; the game has 35 and 34.
6. `inside.js` (station interiors, `ye-sci`) is missing from the notes.
7. Only 15 of 39 parts have a hangar pedestal.

## 18. How to test

Scripts in this folder (each closes its browser; one at a time):

- `node career-probe.js <root> all`: parts, prices, presets, 22 candidate rockets through straight-up and ascent-guide flights (about 60 s). Logs: `out/career/probe2.log`, `out/career/base.json`.
- `node career-proto.js <root>`: injects `career-inpage.js` (prices, storage remap, pad gate, charge, Firsts, discoveries, refund, revert, builder prices) and flies a real Flea flight (about 70 s). Log `out/career/proto1.log`.
- `node career-proto2.js`: Safe return credit, crash, a desk in mission control, switching back to sandbox. Log `out/career/proto2.log`.
- `node paint-check.js`: the paint bug and the const / let facts.

For the real career.js: reuse the flight loop in `career-proto.js` (`__H.tick(1, 50)` with `render` stubbed, warp ×4, strip to the capsule at the top), tick at least 12 frames after touchdown, then assert funds, science, `MIS.done`, and that `ye-mis` / `ye-ship` / `ye-world` did not change. `H.launch()` is a real flight; `H.jump()` is a test flight and must earn nothing.

## 19. Not verified

- Multiplayer: read from code only. No two-client run (two real pages exhaust memory headless; the notes' scripted-peer mock was not rebuilt).
- Human flying: all orbit numbers are from the autopilot. A 13 to 16 year old by hand will need more margin than 115 m/s; Staging-tier orbit may be out of reach for most.
- The economy past the first three flights is arithmetic from measured costs and proposed rewards, not played.
- Contract templates other than the two tourist ones use flags that exist, but none was executed.
- Free floor space in the hangar for a research bench was not checked with a screenshot.
- Real-laptop frame cost of an extra overlay: not measurable here; the design adds no per-frame work.
