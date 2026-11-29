# Lucas Space Program: career / ships / planets / lag round (planning, 29 Nov 2026)

Owner's request: "Make Lucas Space Program better, gameplay loop. Better, proper career mode, more customisable ships, better planets, less lag."

**Status: planning only. No game code was changed.** The round was stopped part-way through the read-and-design phase. Nothing here has been reviewed by a second pass; check claims against the code before building on them.

## What is here
- `harness.js` + `HARNESS.md`: headless Playwright harness for the game (serve a repo root, boot, start on Low, screenshots, step physics, draw-call counts). Proven with `smoke.js`. `example.js` is the copy-paste starting point.
- `map-career.md`: how missions, flights, saves, the builder and the menu work, plus a career-mode design (funds, science, tech tree, contracts). Finished, not reviewed.
- `map-ships.md`: parts, layout, meshes, builder, saves, plus a ship-customisation package. Finished, not reviewed.
- `map-planets.md`: bodies, terrain, materials, physics hooks, an art critique per world, plus proposals. Finished, not reviewed. Screenshots in `shots/` (converted from PNG to JPG to keep the repo small; scripts still write `.png`).
- `perf/`: performance measuring scripts and logs. **Unfinished**: no written profile or ranked list yet.
- Other `*.js`, `out/`, `ships/`: probe scripts and their output from the mapping agents.

## Not done
- Performance profile write-up (`map-perf.md`).
- New-player loop playtest (`map-loop.md`).
- Save and multiplayer compatibility rules (`map-netsave.md`).

## Plan from here
1. Finish the three missing maps.
2. Settle one design across the four areas.
3. Build in two rounds: ships + planets, then career + lag (career needs the final parts and worlds; the lag pass should measure the final content).
4. Review, test with the harness, update `docs/notes/yeship.md`, bump the script cache tags, ship.
