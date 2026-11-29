# Lucas Space Program: the gameplay loop as a new player meets it (playtest + map)

Written 29 Nov 2026 from `/home/user/jjfanwars.github.io` (read-only pass; nothing in the repo was changed). Line numbers are for that state.
Everything marked **[played]** was driven through the real game in headless Chromium (Low, 1280x720, `?noprops`) with real key events and real DOM clicks; physics was fast-forwarded through the game's own frame loop (`__H.tick`, 50 ms frames, world render skipped). Everything marked **[code]** is from reading the source only.

Companion files in this folder: `map-career.md` (missions, saves, builder, career design: read its sections 2-8 for the wrapping rules and the FLOG table; they are not repeated here), `HARNESS.md`.

- Screenshots: `shots-loop/*.jpg` (list in section 12).
- Scripts and raw logs: `loop/loop1.js … loop6.js`, `loop/bugs.js`, `loop/moon.js`, `loop/b2.js`, `loop/fastwarp.js`, helper `loop/lib.js`, logs `loop/*.log`.

Contents
1. The verdict in ten lines
2. The loop as it is (step by step, with the dead ends)
3. Measured timeline of the first session
4. Where a first-time 13-16 year old is lost, bored or frustrated
5. Rewards: what exists, what is missing
6. What works (keep it)
7. Bugs found, with repro and cause
8. Fixes ranked by impact (what, where, size, risk)
9. Extension points and data shapes the fixes need
10. Gotchas
11. How to re-run the playtest
12. Screenshot index
13. Not verified

---

## 1. The verdict in ten lines

1. The first 90 seconds are good: Space, lift-off, "First hop complete" at T+0:31, "Touch space complete" at T+1:27 **[played]**.
2. Then the game goes quiet. "Safe return" takes **14:00** of real time if you never touch time warp, and 12 of those minutes are passive (coast, then **5:51 under the parachute**). Nothing on screen says "press `.`".
3. There are three traps in the first flight: the upper stage burnt straight up **escapes Home for good** (no warning, no way back, only Esc → Revert); the card says "east" with no compass while a rocket stands straight ahead in the hangar; and stepping out after a sea landing leaves you standing on water 31 km from anything.
4. Nothing is earned. A mission pays a toast, a chime and a tick. Touchdown stars are not stored. No records, no unlocks, no money. All parts, 10 presets and a "Test mode" teleport menu are free from second 0.
5. After a flight the only pull is the mission card flipping to the next name. The report card hides itself after 14 s and its buttons cannot be clicked while the mouse is grabbed.
6. Every orbital flight repeats the same 5:36 ascent (76 s at the ×4 cap). The cap is not needed for the autopilot: **at ×10 the guide reaches the identical orbit with the identical fuel** **[played]**.
7. Past orbit the game is in decent shape: Home orbit → Moon orbit is 5 clicks and about 80 s with Transfer / Auto-burn / Next pull / Circularise **[played]**.
8. Mission steps read the per-flight log, and the card changes mission mid-flight, so it regularly shows nonsense (an orbit instruction while you float in the sea; "best so far 3 of 4" for a mission never tried).
9. Only the Pilot seat does anything. Two friends in the cabin have a map and a chat line.
10. Three real physics / control bugs turned up (section 7): a warp-bar click that throws the capsule out of the universe, a runaway engine when a node is deleted mid-burn, and a rocket that "lifts off" without moving and then hovers.

---

## 2. The loop as it is

```
MENU ──Play──▶ ON FOOT at the hangar door ──(a) walk 10 s into the hangar, F at the stand──▶ PILOT SEAT, pad 1
                   │                        (b) run 27 s east to the pad, F, W, F ─────────▶ PILOT SEAT, pad 1
                   │                        (c) B anywhere ─▶ BUILDER ─Launch────────────────▶ PILOT SEAT, pad 1
                   ▼
              (nothing else to do on foot: mission control has no interactions)

PILOT SEAT ──Space──▶ ASCENT ──▶ coast ──▶ (orbit ▶ map ▶ nodes ▶ other worlds)
                         │                         │
                         ▼                         ▼
                     CRASH (4 s) ──▶ on foot at the hangar door again          LANDED ──▶ report card (14 s)
                                                                                  │
                    ┌─────────────────────────────────────────────────────────────┤
                    ▼                         ▼                                   ▼
        Backspace (in the seat):     F, walk to hatch, F:                 Esc ▶ Recover vessel:
        new rocket, still seated     on foot where you landed             on foot at the hangar door
        on pad 1 (fastest, hidden)   (dead end unless you know B / Esc)   (toast: distance, flight time)
```

### 2.1 Main menu (`index.html:310-318`; `shots-loop/01-menu.jpg`)

What is on it **[played]**: name box, Graphics Low / Medium / High, one line of help ("New here? Follow the mission card (top right). J shows all missions."), big red **Play**, "Play with friends" (Host a room / Join a room, added by `net.js:288-296`), **Rocket builder**, **Test mode**. With a saved flight, a red "Continue flight · where · when" appears and Play reads "Play from the Space Centre" (`flow.js:75-78`).

- The obvious button is Play. Good.
- "Test mode" is a developer teleport menu shown to every player (`flight.js:1095`). It jumps to Moon orbit, a Moon walk, every other world. Missions do not count there (`flow.js:72`), but for a 14 year old it is the "see everything in two minutes" button, and it removes the reason to earn the trip.
- No mode choice, no progress beyond "Missions done: N of 34" (set once at boot, `mission.js:357`; stale after `toMenu()`, see bug 9).

### 2.2 On foot (`game.js:1352-1354`, `spawnPlayer` `game.js:1172`; `02-onfoot-spawn.jpg`)

You stand at site `(0, 1, 46)` facing north, straight into the open hangar, with your rocket on the assembly stand 48 m ahead. On screen: location plate top left ("Space Centre · Local time 8:43 · Alt 21 m"), the **time-warp bar top centre** with a red "max ×1,000 · on foot", the mission card top right, a hint at the bottom for 7 s: "WASD walk · Shift run · Space jump · click to look · the rocket is on the pad to the east".

- The card's step 1 is "Walk to the rocket on the pad (east of you) and press F" (`mission.js:195`). There is **no compass and no marker**. The pad rocket's label (`#rTag`, `flight.js:633-635`) only draws when the rocket is inside the view; it is 90° to the right. The rocket you can see is the hangar one.
- Walking forward (what a player does) reaches the stand prompt "F · Fly Lucas I (rolls out to pad 1)" in **10.5 s at walking speed** (`world.js:402-405`). F puts you in the Pilot seat on pad 1. This is the best route and the card does not mention it.
- The route the card describes: 262 m east, **27 s running / 54 s walking** (4.5 and 9 m/s, `game.js:1187`). At boarding range (20 m from the base, `canBoard` `flight.js:668`) the label "F · Get in" sits just above the nose of a 26 m rocket (`flight.js:633`), so it is **off the top of the screen** unless you look up (`05-at-pad.jpg`). There is no `#act` prompt at the pad.
- Turn round and the only marker in the world is "Summit cairn · 8472 m" (`#lmTag`, `places.js:56-61`): a bonus-mission landmark 8.5 km away, shown because no mission landmark is set (`05b-at-pad-lookup.jpg`).
- The warp bar is the largest widget on screen and has no use on foot for a new player.
- Nothing else to do on foot: mission control (x −97..−67, z 59..81) is walkable decor with no interactions (`map-career.md` section 10).

### 2.3 Getting seated (`board` `flight.js:670`, `cabinNear`/`cabinAct` `flight.js:995-1003`; `06-cabin-standing.jpg`)

From the pad: F puts you **standing** in the capsule at `(0, 22, 0.3)`. No prompt shows there (`cabinNear()` is null: the Pilot seat is 1.1 m ahead and the radius is 0.85 m). You must walk forward about 0.3 m, then F. On the way the prompt reads "F · Sit: Navigator" for a few centimetres before it reads "F · Sit: Pilot (fly)" (the side seats' circles overlap the approach line; **[played]**: z 0.08 Navigator, z −0.02 Pilot). Pressing F on the first prompt seats you as Navigator, where **Space does nothing and says nothing** (`flight.js:686`: the "sit in the Pilot seat" hint fires for digits, T, Z, X, R but not Space), while the flight panel still shows "Space · Launch".

The hangar stand and the builder's Launch both seat you as Pilot directly (`toPilot` `flight.js:1051`).

### 2.4 Mission card and list (`misCard` `mission.js:270-277`, `misList` `mission.js:278-281`; `03-mission-list.jpg`)

- Card: mission name, "n/34 · J", and only the current step (large) and the next one (small). Good restraint.
- J: a 2-column list of 34 missions + a "Hide mission steps" toggle; click one to follow it. No order, no grouping beyond a "Bonus" tag, no time estimate, no reward, no lock: a new player can pick "Ice world" as the first mission.
- Steps are checks on the per-flight log `FLOG`, re-evaluated 5 times a second, and the card follows `MIS.cur`, which `misComplete` moves on **in mid-flight** (`mission.js:261`). Results **[played]**:
  - After splashdown the card reads "ORBIT · At Ap: press 2 (prograde), Z for full throttle, burn until Pe is above 22 km" (steps 1-3 of Orbit are already "done" by this flight's `launched`, `ap70`, `nearAp` flags). `13-landed-report.jpg`.
  - After the first orbital return it reads "MOON FLYBY · Open the map (M)…" while the capsule floats in the sea. `25-report-after-orbit.jpg`.
  - After Recover it reads "ORBIT · Steps start over each flight · best so far 3 of 4" although Orbit was never attempted (`MIS.best` is raised for whatever mission is current, `mission.js:273`). `16-after-recover.jpg`.
  - The red step number is always "1" unless a step just ticked: done steps are `display:none` and hidden list items do not advance a CSS counter (`index.html:114-119`).

### 2.5 Builder (`build.js`, B / hangar console / menu; `17-builder.jpg`)

Full-screen drafting board: catalogue left (97 buttons in 9 groups: parts, stick-on parts, side boosters, cargo modules, paint), 3D preview, stack and numbers right (mass, height, Δv, lift-off TWR, per-stage table, five "≈ km/s" goal chips), three lines of mouse instructions, Save / Load a design (10 presets) / New / Close / **Launch**.

- Everything is unlocked. "Mega Lifter" and "Deep Space (nuclear)" are one dropdown away on the first visit. There is no reason to build anything: the default Lucas I already does the Moon round trip.
- The goal chips are wrong by 0.4-0.6 km/s for the first four (`build.js:9`; measured in `map-career.md` section 12): a rocket that lights "Orbit ≈ 2.9" green cannot reach orbit.
- A rocket that cannot lift (TWR < 1) shows a red warning in the numbers but **Launch is not blocked** (`build.js:292` only checks for an engine and fuel). See bug 3.
- B works from anywhere on foot, including 31 km out at sea: it is the unadvertised way home.

### 2.6 Launch (`07b-pilot-seat-from-hangar.jpg`)

In the seat: a dark chip "Space · Launch", the stage plate (ENGINE OFF / BOOSTER), an 8-cell data grid, the stage elevation drawing with THR and FUEL bars, the attitude dial, the SAS grid (1 Hold … 5 Guide, 6 Node, T Off, R Engine). The seat hint lists six groups of keys in one line for 8 s (`flight.js:1002`).

What teaches what **[played]**:
- Staging: yes. "Out of fuel. Space: next stage" (`flight.js:385`), the Space chip, and the two-press guard "Booster still has 23% fuel. Press Space again to drop it" (`flight.js:354-357`).
- Throttle: no. It starts at 100% and nothing mentions Z / X / Shift / C until the Orbit card says "Cut the engine (X)".
- SAS: only inside mission text ("Press 4 to keep pointing straight up" in Touch space; "press 5" in Orbit). Default is Hold, which is fine.
- Guide: named for the first time in mission 4. Its own hint when pressed is good: "Ascent guide: steers to orbit, stages when a stage runs dry, cuts the engine at 80 km Ap and plans the circularise burn. You launch (Space)" (`flight.js:703`).
- Time warp: **never**, until "Around the world" (mission 5) says "Speed up time with the . key".

### 2.7 Ascent with the guide (`18-ascent-guide-chase.jpg`, `19-ascent-cabin.jpg`)

Card step: "Launch, then press 5". After that the player does nothing until orbit: the guide stages, cuts at Ap 80 km, plans the circularise node, turns Auto-burn on, warps itself to the burn and stops on target. Hints narrate it well (`nav.js:210-217`). Result: 80.1 × 79.1 km at T+5:36, 6,604 kg left **[played]**. Wall time: 4:45 if you touch nothing (the guide warps only the coast), **76 s** if you hold ×4.

The card meanwhile says "Watch Ap. Cut the engine (X) when Ap reaches about 80 km" and "Press N to warp up to Ap": instructions for a manual flight the guide is already doing. A player who obeys the card (X at 80 km, then N) fights the autopilot.

### 2.8 Orbit, map, burn nodes (`20-in-orbit-chase.jpg`, `21-map-orbit.jpg`, `22-map-transfer-node.jpg`, `31-…`, `32-…`)

- "Orbit complete · Next: Around the world". The lap is 31 min at ×1; with `.` to ×100 it took 19 s **[played]**.
- M opens the map: info panel (orbit, lap, tilt, target, "Burn to the Moon ≈ 902 m/s · about 1:41 at full throttle · or press Transfer"), a Plan row (Circularise at Ap / at Pe, Transfer to target, Meet station) and a Warp row (Ap, Pe, Next pull), plus the node panel with prograde / normal / radial steppers and Auto-burn / Warp to / Delete. It reads well.
- From the test orbit, buttons only **[played]**: Transfer (node 850 m/s, "Meets Moon · passes 52 km") → Auto-burn (46 s of wall time: 5 min wait warped, 2:07 burn at ×4) → Warp "Next pull" (5 s) → Circularise at Pe → Auto-burn (26 s). Moon orbit 1,004 × 1,258 km. Five clicks, about 80 s. The long low-thrust burn missed the planned 52 km pass by about 1,000 km, so the "orbit" is too high to land from without another burn the game does not suggest.
- Landing on another world is manual (retrograde + "BURN NOW" readout from `landCalc`, `flight.js:512`). Not playtested by hand.
- The Navigator seat's promise ("a Navigator can plan burns for the Pilot", `net.js:5`) works because node editing is not gated on `pilot()` (**[code]**: no `pilot()` in `nav.js`).

### 2.9 Coming home (`23-pause-in-flight.jpg`, `24-reentry.jpg`, `12-chute-descent.jpg`)

Card: "Press 3 (retrograde) and burn until Pe is under 10 km" (8 s burn), "Drop the upper stage (Space), then arm the parachute (Space)" (the two-press guard objects to the 64% of fuel left), "Touch down". The warp guard slows time before the air ("Time slowed to ×50: entering the air in 0:29", `polish.js:64-74`). Drogue at 9.2 km, main canopy 1 km above the ground, 5.6 m/s. From the deorbit burn to the water: **18 min of game time; 6:05 of it under the parachute**. At the ×4 cap the parachute phase alone is 91 s of watching.

A capsule that goes straight up comes down **31 km west** of the pad, in deep sea (the planet turns under it); from orbit, 1,190 km away. Landing "home" is an advanced skill (the Bullseye bonus).

### 2.10 Flight report (`polish.js:43-60`, `flow.js:55-60`; `25-report-after-orbit.jpg`, `09-crash-report.jpg`)

A 300 px card on the right: "Splashdown · 5.6 m/s · firm touchdown · 1.19 Mm from the pad", stars, six stats (flight time, highest, top speed, peak g, max Q, fuel left), "Missions done: …", "F: get up · Esc for all choices", and three buttons: **Recover · Revert to launch · Builder**. On a crash: "Vehicle lost · Hit the ground at 682 m/s (safe is under 12)" with Revert to launch / Builder.

- It hides itself after 14 s (9 s on a crash).
- **The buttons cannot be clicked while the mouse is grabbed**, which it is during flight. You must press Alt (frees the mouse, `nav.js:254`, mentioned only at the bottom of the pause card) or Esc (pause card, same choices). The card does not say so.
- It overlaps the mission card when the mission step is long (`25-report-after-orbit.jpg`).
- "Revert to launch" on a successful landing reads like "fly again" but **rewinds the clock** and the stations to lift-off (`flow.js:19-23`); for a new player the difference from Recover is unclear.
- Nothing is stored: stars, best altitude, fastest time and flight count vanish with the card.

### 2.11 Then what? (the dead ends)

After a landing the hint says "F: get up · Backspace: new rocket".
- **Backspace in the seat** (`flight.js:692`): a new rocket on pad 1 with you still in the Pilot seat. One key, 0 s. It is the quick relaunch the game needs and nobody will find it: the word "Backspace" appears in a 6 s hint and in the pause card's key list. Side effects **[played]**: the old report card stays up, time warp stays at ×4.
- **F, walk to the hatch, F** (what "F: get up" invites): you are on foot where you landed. After a sea landing that is on the water, "HOME · Alt 0 m", 31 km out, with "F at the rocket to get back in" and a "Summit cairn · 23.5 km" marker (`14-outside-after-landing.jpg`). Backspace now does nothing and says nothing (it needs `pilot()`). Running back takes 57 minutes. The ways out are B (builder → Launch) or Esc → Recover vessel. Neither is on screen.
- **Esc → Recover vessel** (`flow.js:25-27`): toast "Vessel recovered · Fished out of the sea 30.9 km from the pad · flight time 14:01", and you are on foot at the hangar door, 10 s from the stand. `15-pause-after-landing.jpg`, `16-after-recover.jpg`.
- **Crash**: "Kaboom! … Back to the space centre...", 4 s, then on foot at the hangar door (`respawn` `flight.js:534`). The crash report's Revert button is the fast way back to the pad, behind the same mouse problem.

What pulls you into the next flight: the toast "Next: Orbit" for 5 s and the card. No reward to spend, no new part to try, no number to beat, no reason to open the builder.

---

## 3. Measured timeline of the first session **[played]**

Default rocket Lucas I, SAS Hold, straight up. T = game time since lift-off; "wall" = real time at the stated warp.

| Event | T | Note |
|---|---|---|
| Space | 0:00 | lift-off 0.5 s later (spool) |
| First hop complete (2 km) | 0:31 | toast + chime, card → Touch space |
| Touch space complete (22 km) | 1:27 | card → Safe return: "Press Space until only the capsule is left" while the booster still burns |
| Booster empty | 1:53 | 45.7 km, 1,202 m/s, Ap 143 km. "Out of fuel. Space: next stage" |
| **A. do nothing** → apoapsis | 4:44 | 143 km. No hint between 1:53 and the crash |
| A. crash | 8:11 | 682 m/s into the sea. "Vehicle lost". On foot at the hangar 4 s later |
| **B. follow the card** (Space, Space×2, Space at burnout) → apoapsis | 4:44 | capsule alone, chute armed |
| B. drogue opens | 8:09 | 8.6 km, 279 m/s |
| B. splashdown | **14:00** | 5.6 m/s, 30.9 km west of the pad. Safe return + Splashdown (bonus) complete |
| B with `.` (×4 in the air, ×100 above it) | 14:00 | **2:05 of wall time** |
| **C. light the upper stage and let it burn** (Space once at burnout) → empty | 8:56 | 798 km up, 3,783 m/s, **"APOAPSIS escape"**. Never comes back. "High flyer complete" on the way out |

Orbital flight (guide):

| Phase | Game time | Wall, no warp | Wall, best warp |
|---|---|---|---|
| Pad → 80 × 79 km orbit | 5:36 | 4:45 (the guide warps its own coast) | 76 s (×4 cap) · **34 s if ×10 were allowed** · 12 s at ×50 (orbit 87 × 80, sloppier) |
| One lap | 31:05 | 31 min | 19 s (×100) |
| Deorbit burn → air | 10:28 | 10.5 min | 8 s |
| Air → drogue | 1:39 | 1.6 min | 25 s (×4 cap) |
| Drogue → splashdown | 6:05 | 6 min | 91 s (×4 cap) · 22 s at ×10 · 4.5 s at ×50 (same 5.6 m/s) |
| Whole "Come home" flight | 24:11 | about 24 min | about 3.5 min |

Getting to the seat: stand route 10.5 s (walking); pad route 27 s (running) + F, W, F.

Guide ascent at higher physics warp (`loop/fastwarp.js`, warp cap lifted in the page, 20 ms substeps unchanged):

| Rocket | ×10 result | ×50 result |
|---|---|---|
| Lucas I | 80.1 × 79.2 km, 6,604 kg left (identical to ×1 and ×4) | 87.5 × 80.2 km, 6,583 kg |
| Hopper (single stage) | 83.1 × 80.5 km, 175 kg left | 225.7 × 99.8 km, empty |
| Heavy | 81.7 × 80.9 km | not run |
| Sparrow (solids) | 81.1 × 80.8 km | not run |
| Atlas Pro | 127 × 124 km (no ×4 baseline taken) | 144 × 130 km |

Frame cost in the harness with the world render off: 4-6.5 ms per whole frame at ×10 and ×50 (hooks, HUD, prediction included), worst frame 98-130 ms at ×50.

---

## 4. Where a first-timer is lost, bored or frustrated

Lost
1. "East" with no compass; the visible rocket is the other one (2.2).
2. At the pad the F prompt is above the screen (2.2).
3. Standing in the capsule with no prompt; Navigator prompt first; Space silent in the wrong seat (2.3).
4. The upper stage escape (timeline C): the hint tells you to press Space, the stage lights at full throttle, and 7 minutes later you are gone. The HUD says "APOAPSIS escape" and nothing else.
5. The card contradicting the autopilot during a guided ascent (2.7), and showing the next mission's late steps after a landing (2.4).
6. Out of the hatch at sea (2.11). No on-screen way home.
7. Report buttons that do not respond to the mouse (2.10).
8. Recover vs Revert vs End flight vs Backspace vs B: five ways to "go again", none named "Fly again".

Bored
9. 12 passive minutes in the first complete flight; 6 under the parachute, every Home landing, forever (×4 cap "in the air", `warpCap` `flight.js:706-708`).
10. The same ascent every orbital flight: 76 s at best, 4:45 untouched.
11. Nothing to do on foot. The space centre is scenery between the door and the stand.
12. "Around the world" is 31 minutes of nothing unless you read the card's `.` hint.

Frustrated
13. Mashing Space at launch: Space, Space (warning), Space drops the full booster at 10 m; the upper stage (TWR 0.37) falls: "Kaboom! Hit the ground at 15 m/s" **[played]**. The guard helps a careful player, not a 13 year old.
14. A crash throws you out of the seat to the hangar door; the one-click Revert is behind Alt / Esc.
15. Safe return teaches "throw the rocket away" (drop a 100% full upper stage, twice confirmed) and then makes you wait 12 minutes for it.
16. Reading: the seat hint is six groups of keys in one line; the pause card lists about 25 key bindings; Moon flyby's step 2 is 25 words. The card format (one current step) is right; several steps are paragraphs.
17. Hidden keys that matter: `.` `,` (warp), N, Backspace, B, Alt, V. None is shown where it applies except Space.

No reward
18. See section 5.

Co-op
19. Seats 2 and 3 have a screen each and no job. The friend who is not flying watches.
20. Missions tick separately on every client (`map-career.md` section 11); a guest's "Orbit complete" came from sitting there.

---

## 5. Rewards: what exists, what is missing

Exists today
- Mission complete: toast (5 s), four-note chime, tick in the J list, "n/34" on the card, "Missions done: n of 34" on the menu (`ye-mis`).
- Step ticked: two-note blip and a green flash (`stepTick`, `mission.js:267`).
- Flight report: stars for touchdown speed and six stats, shown once, not stored.
- "Best so far n of m" per mission (`MIS.best`), buggy (2.4).
- Hangar boards: status board for the current design (`boardDraw` `world.js:218`), "days since the last explosion" (`ye-boom`, `world.js:209`).
- World persistence: stations only (`ye-world`). A science counter exists for station lab experiments only (`ye-sci`, `inside.js:168-170`).
- Saved designs and paint (`ye-ships`, `ye-ship`): the only personal collection.
- One saved flight to continue (`ye-flight`).
- Wonder: the views. This is the real reward today and it is a strong one.

Missing
- Anything to spend: money, science, parts to unlock (career; design in `map-career.md` 13).
- Records: highest, farthest, fastest to orbit, softest landing, closest to the pad, flights, crashes. None stored.
- Stars per mission (the report computes them and throws them away).
- A collection: patches, stamps, a trophy wall (the mission-control lobby already has decorative mission patches, `game.js:1011-1100`).
- Cosmetic unlocks (paint patterns, capsule colours, flag design).
- Persistent consequences: flags, landers left behind, wrecks, rovers. `End flight` on the Moon deletes the ship (`flow.js:28-29`).
- A calendar: `G.t` restarts at 0 on every page load (`game.js:53`); only Continue restores it.
- Crew: no names, no roles with duties, no experience.
- Co-op credit: who flew, who planned, shared firsts.
- Short-session goals: nothing sized for 5-10 minutes after mission 3; nothing repeatable.

---

## 6. What works (keep it)

- The mission card's shape: one step large, one small.
- The guide autopilot and its narration; auto-burn; the Plan and Warp rows in the map; "Warp to" menu; the warp guard's explanations.
- The two-press staging guard and the next-action chip ("Space ×2 · Drop booster").
- Crash reasons in plain words with the numbers.
- The hangar stand ("F · Fly Lucas I") and builder Launch: both seat you as Pilot at once.
- Revert / Recover / End flight logic and the launch snapshot (`flow.js`).
- Backspace relaunch (as a mechanism).
- Clean boot: zero console errors through every script here.

---

## 7. Bugs found

Severity: A = loses a flight or breaks physics, B = misleads, C = cosmetic.

1. **A. One click on the warp bar can destroy the flight.** Repro **[played]** (`loop/moon.js`, "BUG C"): be on a path that enters the air (Pe 9.7 km), chute armed, about 40 s before the air (the guard is holding ×100). Click the last step of the warp bar (`#warpW i[data-i="8"]`, `nav.js:248` → `setWarp(8)`). After one 16.7 ms frame: altitude 5.8e43 m, speed 4.4e40 m/s. Cause: `setWarp` (`flight.js:709`) only applies `warpCap`, which allows the maximum while coasting above the air; `flightStep` (`flight.js:484-498`) decides `coast` once per frame and then integrates the whole frame (1,670 s at ×100,000) with coast-sized steps (2.4 s here) straight through the atmosphere and the parachute opening; `warpGuard` (`polish.js:64`) runs after the step, one frame too late. Same hole for any jump of several warp levels in one frame (a click on a far step, or a script). The `.` key climbs one level per press and the guard pulls it back each frame, so keyboard players are safe. Fix: clamp inside `flightStep`: stop the coast loop when the rocket leaves coast conditions (`R.p > 0`, altitude < 15 km, or `PRED.air`/`PRED.imp` time reached) and give the unused time back (`G.t -= rest`); and run the guard's limit inside `setWarp`.
2. **A. Deleting or replacing a node during a burn leaves the engine running.** Repro **[played]** (`loop/bugs.js` "BUG B"): in orbit add a node, Auto-burn, wait for "Burning", click Delete in the node panel. 10 s later: throttle 100%, thrust 80 kN, no node, SAS Hold, Ap 80 → 155 km and rising. Also happens when "Circularise" or "Transfer to target" is clicked during the guide's circularise burn (it replaced the burning node; the flight in `loop4.log` escaped Home this way). Cause: `nodeDel` / `nodeKill` (`nav.js:42-43`) and `nodeMake` (`nav.js:38-39`, used by `circAt` and `transferTo`) drop the node without touching `R.thr`; `autoStep` (`nav.js:71-83`) then returns early. `nodeAdd` has the guard ("Finish the burn first", `nav.js:41`); the quick plans and Delete do not. Fix: if the first node is `burning` (or `auto` with `R.F > 0`), set `R.thr = 0` before removing it, or refuse.
3. **B. A rocket that cannot lift says "Liftoff!" and then hovers.** Repro **[played]** (`loop/bugs.js` "BUG A", `30-bug-hover-on-pad.jpg`): launch a design with lift-off TWR 0.17 (Tank M + Swift / decoupler / Tank XL + Swift). Space: hint "Liftoff!" (`flight.js:349` shows it at ignition), the rocket stays on the pad burning fuel, no explanation. Space twice more: the booster drops and the upper stage stays latched **15 m above the pad** (state `pad`, altitude 40 m) with its engine running, for as long as the fuel lasts. Cause: `dropStage` on a latched rocket moves `R.lp` to keep the remaining parts where they were (`flight.js:372`) and `rocketStep` keeps a `pad` rocket latched until thrust/weight > 1.02 (`flight.js:386-388`). Fixes: say "Liftoff!" on the `pad → fly` edge; after 2 s of full thrust without lift-off hint "Too heavy: thrust-to-weight 0.17 (needs over 1). B opens the builder"; when a stage is dropped on the pad, set the rest down on the pad (recompute `R.lp` from `lowY(R.bot)` as `resetRocket` does, `flight.js:326`). The builder already knows (`build.js:145`); Launch could ask for a second click.
4. **B. The mission card shows steps of the next mission judged against the finished flight** (2.4). Cause: `misCard` (`mission.js:271`) evaluates `m.steps` on the live `FLOG` for whatever `MIS.cur` is; `misComplete` (`mission.js:261`) changes `MIS.cur` mid-flight. Fix in 8.8.
5. **B. "Best so far" counts flights that never tried the mission.** `mission.js:273`. Same root as 4.
6. **B. Space in a non-Pilot seat is silent** while the panel shows "Space · Launch". `flight.js:686`: add `Space` to the regex.
7. **B. Test-menu jumps assume a three-stage rocket.** `flyFrom(drop)` (`flight.js:1053`) drops a fixed number of stages. With Atlas Pro as the current design, "Parachute landing" (`TESTS.chute`, `flight.js:1065`) leaves the chute unarmed and crashes at 48 m/s at every warp **[played]** (`loop/fastwarp.log`). Fix: drop until `STAGES[R.bot].cap` (or until one stage above the capsule).
8. **C. Mission step numbers.** Hidden `li.ok` items do not advance the CSS counter (`index.html:114-119`), so the current step is numbered 1 until a tick animation shows. Fix: write the number into the markup in `misCard` (`mission.js:274`) or use `visibility`/height 0 for done steps.
9. **C. Menu progress line is stale.** `#misSum` is written once in the boot wrapper (`mission.js:357`); `menuRefresh` (`flow.js:75`) does not update it. After a session with two more missions it still read "4 of 34" **[played]**.
10. **C. The hangar is empty for up to 0.25 s after you come back.** `worldCull` runs every 0.25 s (`world.js:414`) and hid the hangar interior while you were away; after Recover / respawn / Quit to menu the first frames show a bare box (`16-after-recover.jpg`, `27-menu-returning.jpg`; `WLD.gIn.visible` false one frame after respawn, true 20 frames later **[played]**). Fix: call `worldCull()` at the end of `spawnPlayer` callers (or set `WLD.c = 0`).
11. **C. Report card over the mission card** at 1280x720 when the step text is long (`25-report-after-orbit.jpg`): `#rep` is `top:50%` on the right (`index.html:147`), `#mis` grows down from the top right.
12. **C. Backspace relaunch keeps old state.** Time warp stays at ×4 on the pad and the previous report card stays visible (`resetRocket` `flight.js:323-328` does not reset `G.wi` or call `repHide`) **[played]**. Probably also leaves the old `ye-flight` save in place until the next lift-off (**[code]**, `extras.js:26`: on the pad nothing is saved or cleared).
13. **C. The Navigator prompt appears before the Pilot prompt** on the straight walk from the hatch (2.3). `cabinNear` `flight.js:997`: test the Pilot seat with a larger radius, or seat a solo player as Pilot on boarding.
14. **Note, not a bug in play:** quick-plan buttons use `PRED`, which is refreshed in `misPoll` only while the map is closed (`mission.js:238`) and in `mapRender` while it is open. Any test that skips `render` with the map open sees stale predictions.

---

## 8. Fixes ranked by impact

Sizes: S = under half a day, M = one to two days, L = more. Each is written so it helps Sandbox as well as Career.

### 8.1 Stop losing the new player in the first ten minutes (S each, low risk; do all)

a. **Start the first session in the Pilot seat.** If `MIS.done` is empty, Play ends with `resetRocket(); board(); toPilot();` and the hint "Space: launch" (wrap `$('play').onclick` after boot, see `map-career.md` section 3; do not set `FLOG.test`). Returning players still start on foot. Walking is then something you discover after your first landing, with a reason.
b. **Point at the hangar, not "east".** `mission.js:195` step 1 → "Walk into the hangar and press F at your rocket" (check stays `R.on || F.launched`). Add a pad / hangar marker that clamps to the screen edge (a second tag like `#lmTag`, `places.js:50-61`, or make `#rTag` clamp, `flight.js:633-635`), and put "F · Get in" in `#act` when `canBoard()`.
c. **Seat a solo player as Pilot on boarding** (`board()` `flight.js:670`: if `!online()` call `toPilot()`), or at least add `Space` to the non-pilot hint (`flight.js:686`).
d. **Escape guard for beginners.** In `rocketStep`'s caller or `misPoll`: while `!MIS.done.orbit && R.F > 0 && orbitEl(PLANET).ap` is above about 2,000 km or infinite, hint once "You are heading out for good. X cuts the engine" and, with SAS Hold straight up, cut the throttle at Ap 300 km ("Engine cut at 300 km: high enough"). Also change Safe return step 2 (`mission.js:199-200`) to "X: engine off. Then Space until only the capsule is left".
e. **Teach time warp when it is needed.** A coach in `FLIGHT.visuals`: if `G.wi === 0`, the rocket is flying with `R.F === 0`, nothing has changed for 8 s and the next event (`PRED.air`, Ap, landing) is more than 30 s away, show "`.` speeds up time · `N` skips to the next event" until the player has used warp three times (`SET.warpN`). Fill the empty "NEXT" cell (`#fTl`/`#fTt`, `index.html:252`) with "Lands in 5:40" under a canopy.
f. **Lift the ×4 cap where the computer is flying or nothing can go wrong.** `warpCap` (`flight.js:706-708`): allow index 3 (×10) while `R.sas === 'guide'` or `NODE && NODE.auto` (identical orbit, measured); allow index 4 (×50) under an open main canopy (`R.chute === 2 && R.chA > .9`; identical 5.6 m/s landing, measured). Hand flying keeps ×4. For ×50 under the guide, call `guideAuto()` per substep instead of per frame (`nav.js:218`), otherwise the Ap cut overshoots (87 km instead of 80).
g. **Never strand the player.** Sea landing: `cabinAct` hatch (`flight.js:1003`) → hint "Open water. Esc: recover the capsule" instead of `getOut()` when the ground under `R.lp` is below −0.5 m (same test as `flight.js:447`). On foot more than 2 km from the site on Home with a landed capsule: show `#act` "R · Recover and go back to the Space Centre".
h. **Mash guard.** `stageKey` (`flight.js:355`): for the first 3 s after ignition ignore Space ("Hold on: lift-off first"), and never drop a stage while `R.st === 'pad'`.

### 8.2 A debrief that answers "what next" (M, low risk)

Replace the 14 s side card with a debrief the player closes. Build it in the `repShow` wrapper (`flow.js:55-60` shows the pattern; it must be installed in a boot wrapper because `polish.js` loads last).
- Free the mouse (`document.exitPointerLock()` with `NAV.free = true` so it does not pause, `nav.js:254-257`) or give every action a key. Do both.
- Rows: outcome and stars; what this flight earned (missions, records broken, career payout); the six stats.
- **Next:** one suggested mission with its first step and a time badge ("Orbit · about 6 min · the guide flies it: press 5"), chosen as the first undone non-bonus mission the current rocket can do.
- Buttons with keys: **Fly again** (Enter: `recoverVessel()` or `endFlight()`, then `resetRocket(); board(); toPilot()`: same design, pad, seat), **Next mission** (sets `MIS.cur`, then Fly again), **Builder** (B), **Space Centre** (Esc: on foot / hub). Keep "Revert to launch" under Esc only and rename it "Undo this flight".
- After a crash show the same card instead of the 4 s eject (`explode` sets `deadT = 4`, `flight.js:526`; `respawn` `flight.js:534`): hold the wreck camera until the player picks.
- Store the result (8.4) before showing it.

### 8.3 Skip the ascent you have already proven (M, medium risk)

Offer "Launch to orbit" on the pad once `MIS.done.orbit` (Sandbox) or once this exact design has reached orbit under the guide (Career: remember a hash of `SHIP.parts`).
- **Honest version:** run the real ascent with the guide at high speed and show it. Loop `G.t += dt·warp; bodyState; FLIGHT.step(dt)` (the harness's `stepFlight` recipe) in slices of a few ms per frame with the chase camera on, about 6-10 s of time-lapse for a 5:36 ascent. The physics costs little: 5 s of flight in 5 ms headless (`HARNESS.md`). Use ×10-equivalent substeps with `guideAuto` per substep. The rocket ends where it would have: same fuel, same staging, same orbit, and a design that cannot make it fails where it would have failed.
- It must go through the real lift-off path so `flowSnap` (`flow.js:12-13`), `newFlight` and `misPoll` see `pad → fly` (set nothing by hand). Mark `FLOG.skip = true` so "first time" rewards can ignore it if wanted.
- **Cheap version (S):** just 8.1f at ×10 plus a "hold `.`" hint. 34 s instead of 76 s. Do this first; it may be enough.
- Do not reuse `TESTS.orbit` (`flight.js:1061`): it teleports with full upper-stage tanks, sets `R.test`, and jumps assume three stages (bug 7).
- Same idea for the way down: "Skip to splashdown" under a full canopy (×50, 4.5 s).

### 8.4 Records and a collection (M, low risk; the cheapest real reward)

New store `ye-rec` (own key, Sandbox and Career separate if career remaps keys): `{flights, crashes, tFly, best: {alt, far, v, g, soft, pad, orbitT}, mis: {id: {stars, t, at, crew[]}}, worlds: {moon: {landed: at, walked: at}}}`.
- Write it in a `repShow` wrapper from `FLOG` (`topAlt`, `topV`, `topG`, `R.landV`, pad distance) and in a `misComplete` wrapper.
- Show: "New record" lines on the debrief; a Records page in the J overlay; stars and a time badge per mission in `misList` (`mission.js:278-281`); the menu line; a second hangar board next to "days since the last explosion" (`WLD.boomDraw` pattern, `world.js:209-212`); **mission patches on the mission-control lobby wall**, one per finished mission (canvas `decal`, `site.H`).
- Group the J list into chapters (Home, Moon, Stations, Far worlds, Bonus) with a locked look for chapters whose opener is not done. No hard lock in Sandbox.

### 8.5 Career mode (L; design in `map-career.md` 13). What the loop needs from it

- The first career flight must finish in under 3 minutes and pay out on the debrief. A capsule on a Flea does hop + space + return in one flight (`map-career.md` 12): good. With the parachute at ×50 it is about 2 minutes.
- Payout is shown on the 8.2 debrief; the first spend (one research node) is one click from it; the unlocked part shows as "New" in the builder. That closes the loop: goal → build → fly → pay → spend → goal.
- Hide "Test mode" and the ` key in Career; in Sandbox rename it "Free flight (nothing counts)".
- Contracts sized by time: 5-10 minutes ("splash down within 5 km of the pad", "reach 50 km for under ƒ1,500", "200 km round orbit") and long ones (Moon, stations). The 8.3 skip is what makes the long ones bearable to repeat.
- Fix `DV_NEED` (`build.js:9`) before money depends on it.
- Failure: keep "Undo this flight" free. Losing a rocket and its cost with no undo will end sessions.

### 8.6 A Space Centre screen (M, low risk)

A DOM hub (same plate style as the pause card) shown after Play for returning players, after Recover and after a crash; closing it leaves you on foot as today. Tab opens it on foot.
- Left: **Next goal** (mission, first step, time badge) with a red "Fly it" (pad, seat). Under it "Something quick" (one bonus or contract).
- Right: Launch pad (current rocket, Δv, "Launch" / "Launch to orbit"), Hangar (builder, saved designs), Missions, Records, Crew (who is in the room, seats), Career (funds, science, tech), Stations (list from `VES.list`, "Meet" preset).
- It replaces nothing in the 3D world; the hangar stand, console and a new desk in mission control (`map-career.md` section 10 has a proven hook) open the same pages.

### 8.7 Things you leave behind (M, medium risk)

`ye-marks` list `{id, b (BODIES index), dir [x,y,z] body-fixed unit vector, kind: 'flag' | 'lander' | 'wreck', name, at, by}`; rebuild at boot with `lmAdd(id, b, dir, name, r, hint, build)` (`places.js:13-14`), which already gives a mesh on the body, a distance tag (`#lmTag`) and a visit radius.
- Flag: on foot on another world after a landing, `#act` "F · Plant the flag" once per landing; the flag mesh is the cairn flag (`places.js:28-29`).
- Lander: `endFlight()` with `R.st === 'landed' && R.body !== PLANET` (`flow.js:28`) saves the design and pose; draw it with `rocketModel(parts, paint)` + `bakeByMat` as the hangar does (`world.js:31`, `world.js:242`), stages above `R.bot` only.
- Show them in the map (`mapRender` wrapper as `places.js:73-74`) and on the hub. Cap the list at about 20.
- Skip orbital debris: it needs rails state and costs draw calls for little joy.

### 8.8 Mission system repairs (S)

- Keep a per-flight "card mission": `FLOG.cur = MIS.cur` at `newFlight()`; `misCard` shows `FLOG.cur` while the rocket is flying or landed with you aboard, and a "Done · next: Orbit" line when it completes; switch to `MIS.cur` when you are on foot or on the pad. This fixes bugs 4 and 5 together.
- Step numbers in the markup (bug 8). `MIS.best` only for `FLOG.cur`.
- Reword the Orbit steps for the guide ("Press 5, then Space. The guide flies to orbit. Hold `.` to speed it up"), keep the manual steps as a bonus "Orbit by hand".
- Add a time badge field `t` to each `MISD` entry (minutes with warp): hop 1, space 2, home 3, orbit 2-6, lap 1, down 4, flyby 3, …

### 8.9 Jobs for the other seats (M, medium risk; after the above)

- Navigator: owns the map. Give the seat a persistent mini-map panel and make quick plans a seat action; the Pilot's HUD shows "Navigator planned: Transfer to Moon".
- Engineer: owns staging, legs, parachute, cargo release (move `stageKey`, G, K behind `C.seat === 2 || pilot()` with a net message to the authority like the existing warp request, `net.js:135`).
- Credit: the debrief lists the crew by seat; records store `crew[]`.
- Career rewards must be decided by the host and sent to guests (`map-career.md` 13.8); today every client completes missions alone.

### 8.10 Fix the bugs in section 7 (S each). 1 and 2 first.

Order I would build in: 8.1 (all), 8.10 (bugs 1-3, 6), 8.8, 8.2, 8.4, then 8.3 cheap version, 8.6, then Career on top, then 8.7 and 8.9.

---

## 9. Extension points and data shapes

Wrapping rules, load order and the "wrap inside a boot wrapper" trap are in `map-career.md` section 2. Specific to the loop:

| Need | Where | Notes |
|---|---|---|
| Run code when a game starts | `$('play').onclick` (`game.js:1352`) | every entry path ends in `$('play').click()` (Continue `flow.js:77`, builder `build.js:295`, test `flight.js:1095`, rooms `net.js:280,284`) |
| Put the player in the seat | `resetRocket(); board(); toPilot();` (`flight.js:323, 670, 1051`) | `bldLaunch` (`build.js:296-297`) and the stand (`world.js:402-405`) do exactly this; `G.wi = 0; G.warp = 1` too |
| Put the player on foot at the centre | `onFoot(); P.body = PLANET; spawnPlayer();` (`flight.js:1052`, `game.js:1172`) | follow with `worldCull()` (bug 10) |
| Lift-off edge | `flowStep` (`flow.js:13`): `FLW.prev === 'pad' && st === 'fly' && R.on && !R.test` | once per real flight; takes `LAUNCH` |
| Landing / crash edge | `repStep` (`polish.js:59`): `REP.prev === 'fly'` → `landed` / `dead` | calls `repShow('land' | 'crash')`; `R.landV`, `REP.why` are set |
| Per-flight stats | `FLOG` (`mission.js:230-231`, `polish.js:40-42`) | saved whole in `ye-flight`; reset by `newFlight()` |
| Flight-end choices | `revertLaunch(toBld)`, `recoverVessel()`, `endFlight()`, `backToPad()`, `toMenu()` (`flow.js:19-34`) | `recoverOk()` = landed on Home; all gated by `canBoss()` in a room |
| Hints | `showHint(text, ms)` (`game.js:1266`) | one slot, real-time timer, no queue; a later hint replaces an earlier one at once |
| Toasts | `flowToast(head, sub)` (`flow.js:83`) | queued, 5 s each (3 s when more wait) |
| On-foot prompt + F | `WLD.acts.push({x, z, r, t, fn})` (`world.js:7, 407-411`) | only within ±30 m of the hangar and below y 3; elsewhere use a second `hideHud` wrapper that sets `WLD.near` (`map-career.md` section 10) |
| In-cabin prompt + F | `cabinNear()` / `cabinAct()` (`flight.js:995-1003`) | plain functions, wrappable |
| World marker with distance | `lmAdd` + `#lmTag` (`places.js:13, 50-61`) | one tag at a time: the current mission's landmark, else the nearest on your world within 300 km |
| Rocket label | `#rTag` in `flightVisuals` (`flight.js:633-635`) | hidden when off screen |
| Warp limits | `warpCap()` → `{mx, why}` (`flight.js:706-708`); `setWarp(i)` (`flight.js:709`); `WARPS` (`flight.js:9`); `warpGuard` (`polish.js:64-74`); `warpToT(t, label)` (`nav.js:223`) | net.js wraps `warpCap` for own ships (`WC0`) |
| Physics per frame | `flightStep(dt)` (`flight.js:484-505`) | substeps 20 ms under power or in air; coast steps 0.05-30 s; at most 4,000 per frame |
| Ascent autopilot | `guideAuto()` (`nav.js:210-217`), `GUIDE` (`.ap` 80 km, `.head`), `setSas('guide')` | runs once per frame from the `FLIGHT.step` wrapper (`nav.js:218`) |
| Auto-burn | `autoStep()` (`nav.js:71-83`), `NODES`, `NODE`, `nodeMake`, `nodeDel`, `nodeKill`, `circAt('ap' | 'pe')`, `transferTo(body)` | see bug 2 |
| Mission data | `MISD` entries `{id, name, d, bonus?, steps: [[text | F => text, F => bool]], done: F => bool}` (`mission.js:193-227` + four other files) | add fields freely (`t`, `chapter`, `reward`); `misList` and `misCard` ignore unknown fields |
| Mission state | `MIS = {done: {id: true}, cur, mini, best: {id: n}}` → `ye-mis` | `misSave` is a `const` arrow: call it, do not wrap it |
| Report markup | `#rep` children `.rh`, `b.rt`, `.rs`, `.rg` (grid of `div > span + b`), `.rm`, `.rf`, `.rb` (buttons, `flow.js:59`) | timers in `REP.hideT` |
| Pause card flight block | `flowPause()` → `#pFlow` (`flow.js:39-50`) | rebuilt each time the card opens |
| Next-action chip | `#fNext` in `flightHud` (`flight.js:778`) | text from the stage logic; a good place for "X · Engine off" style prompts |
| Empty HUD cell | `#fTl` / `#fTt` ("Next", `index.html:252`) | shows Ap in / Pe in; blank when suborbital or under a canopy |
| Menu | `menuRefresh()` (`flow.js:75-78`); `#misSum` (`mission.js:357`) | add the summary refresh here (bug 9) |

Local storage today: `ye-set`, `ye-mis`, `ye-ship`, `ye-ships`, `ye-flight`, `ye-world`, `ye-boom`, `ye-sci`. Proposed new keys: `ye-rec` (8.4), `ye-marks` (8.7), `SET.warpN` inside `ye-set` (8.1e).

---

## 10. Gotchas

- The mouse is grabbed (pointer lock) on foot and in flight. Any button that appears during play needs a key, or must free the mouse first with `NAV.free = true; document.exitPointerLock()` (`nav.js:254-257`); a plain `exitPointerLock()` pauses the game (`mission.js:349`).
- Esc right after a pause is ignored for 400 ms (`G.pauseAt`, `mission.js:103`).
- Hints, toasts, the report's auto-hide and the staging confirm run on real time, not game time. At high warp minutes of flight pass under one hint.
- `showHint` has one slot: two hints in the same frame lose the first (the capsule hint is replaced by the pad hint on every Launch, `build.js:298`).
- `misPoll` must see the `fly → landed` edge (it polls every 0.2 s of frame time); a script that stops the frame loop at touchdown misses `landSpace`.
- `resetRocket()` does not reset time warp, the report card, `LAUNCH` or the flight save. `onFoot()` resets warp. `bldLaunch` resets warp and clears the save.
- `flyFrom(n)` and the test jumps assume the default three-stage stack.
- `PRED` is stale while the map is open unless frames render (bug note 14).
- Leaving a body's coast conditions mid-frame is not handled by `flightStep` (bug 1): anything that raises warp from code must respect `PRED.air` / `PRED.imp`.
- The card's step text is the only tutorial. Changing a check (`F => …`) without the text, or the reverse, breaks the lesson silently; `map-career.md` section 5 lists every flag.
- 800 px wide is the narrow layout: test UI at 1280x720.

---

## 11. How to re-run the playtest

```
cd <this folder>/loop
node loop1.js   # menu, on foot, J list, pause, run to the pad, board, seat prompts            (~1 min)
node loop2.js   # first flight doing nothing: timeline, crash, respawn                         (~2 min; its part B is superseded by loop3)
node loop3.js   # Safe return by the card, report, hatch at sea, builder, Esc → Recover        (~2 min)
node loop5.js   # guide to orbit with no player warp, lap                                      (first half valid; the return leg used an unguarded warp, see bug 1)
node loop6.js   # orbit, deorbit, re-entry, splashdown, report, Backspace relaunch, Space mash (~3 min)
node bugs.js    # bug 3 (cannot lift, hover), bug 2 (node deleted mid-burn)
node moon.js    # Moon by buttons, bug 1 (warp-bar click), bug 10 (hangar pop-in)
node b2.js      # warp-savvy Safe return; upper stage burnt straight up (escape)
node fastwarp.js# guide ascent and parachute descent at ×10 / ×50
```

`lib.js` gives: `ui(page)` (visible text of every HUD element by id), `install(page)` (logs every `showHint` and `flowToast` with the game time, `__run(cond, maxFrames, warpIndex)` = frames until a condition, raising warp only as far as the guard would allow), `st(page)`, `hints(page)`, `hudShot`, `sitPilot`. One browser at a time; each script closes its own.

Do not write a warp loop that sets `G.wi` every frame without checking `PRED.air` / `PRED.imp`: that is how `loop4.log` and `loop5.log` sent capsules to 1e12 m (bug 1).

---

## 12. Screenshot index (`shots-loop/`)

| File | Shows |
|---|---|
| `01-menu.jpg` | main menu, new player |
| `02-onfoot-spawn.jpg` | spawn: hangar rocket ahead, card says "east", warp bar "on foot" |
| `03-mission-list.jpg` | J list |
| `04-pause-onfoot.jpg` | pause card on foot |
| `05-at-pad.jpg` | at boarding range: no prompt on screen |
| `05b-at-pad-lookup.jpg` | looking back from the pad: the only marker is "Summit cairn · 8472 m" |
| `06-cabin-standing.jpg` | just boarded, standing behind the seat |
| `07-pilot-seat-pad.jpg`, `07b-pilot-seat-from-hangar.jpg` | Pilot seat on the pad, full flight HUD |
| `08-naive-burnout-chase.jpg` | booster empty, nothing pressed |
| `08b-capsule-apoapsis-chase.jpg` | capsule at 143 km, 9 minutes to wait, no warp hint |
| `09-crash-report.jpg` | crash frame (the report had not faded in yet) |
| `10-after-crash-respawn.jpg` | on foot after the crash |
| `11-hangar-stand-prompt.jpg` | "F · Fly Lucas I (rolls out to pad 1)" |
| `12-chute-descent.jpg` | drogue at 8.6 km, "max ×4 · in the air", NEXT cell empty |
| `13-landed-report.jpg` | splashdown: toast, card already on Orbit step 4 (numbered 1) |
| `14-outside-after-landing.jpg` | on foot on the sea, 31 km out |
| `15-pause-after-landing.jpg` | pause card: Recover vessel |
| `16-after-recover.jpg` | after Recover: empty hangar box (bug 10), "best so far 3 of 4" |
| `17-builder.jpg` | builder with Lucas I |
| `18-ascent-guide-chase.jpg`, `19-ascent-cabin.jpg` | guided ascent at 9 km |
| `20-in-orbit-chase.jpg` | orbit |
| `21-map-orbit.jpg`, `22-map-transfer-node.jpg` | map, circularise node, Moon transfer node |
| `23-pause-in-flight.jpg` | pause card in flight: Revert / End flight |
| `24-reentry.jpg` | re-entry |
| `25-report-after-orbit.jpg` | flight report with Recover / Revert / Builder, overlapping the mission card |
| `26-after-backspace.jpg` | Backspace relaunch: seated on the pad, old report still up, ×4 |
| `27-menu-returning.jpg` | menu with Continue flight; stale "4 of 34"; empty hangar behind |
| `28-bug-mash-space.jpg` | after mashing Space |
| `29-builder-too-heavy.jpg` | builder (panel not refreshed by the script; ignore the numbers) |
| `30-bug-hover-on-pad.jpg` | upper stage hovering 15 m over the pad with its engine on |
| `31-map-moon-encounter.jpg`, `32-map-moon-orbit.jpg`, `33-moon-orbit-chase.jpg` | Moon transfer by buttons |

---

## 13. Not verified

- Feel at real frame rates, sound, and real pointer-lock behaviour: the harness removes `requestPointerLock`, so "report buttons cannot be clicked in flight" is from the code (pointer lock sends all mouse input to the canvas; Alt handler at `nav.js:254`), not from a real browser.
- Trackpad use of the builder (hold-and-snap, Shift-drag) and of the map's node handles.
- Landing on the Moon or any other world by hand; docking; station interiors.
- The multiplayer loop (who sees what at flight end, guests' cards).
- Whether a human at 60 fps can hit the 5 cm "Navigator" prompt window (it lasts 1-2 frames at walking speed; it stopped the harness because frames there are 50 ms).
- ×10 under the guide was measured for Lucas I, Hopper, Heavy and Sparrow only; Atlas Pro ended 127 × 124 km at ×10 with no ×4 baseline taken. Side-booster and high-TWR designs need a check before the cap is raised for every ship.
- The auto-burn's 1,000 km miss on the Moon transfer was seen once from the test orbit; cause not investigated (long burn at TWR 0.4 split around the node).
- Bug 12's stale `ye-flight` after Backspace is from the code.
- The black smoke shape in `30-bug-hover-on-pad.jpg` may be a software-GL artefact.
