### 3.2 Draw calls, triangles and proxy time per scene and level (exact counts; wall-clock proxy, 800x450, no props, shadows forced on)

One frame each. `main` = the scene pass, `shadow` = the shadow maps (real play redraws the near map every 2nd frame and the far one every 4th, so the average shadow load is half / a quarter of the column). Proxy ms are minimum wall times from `p1-passes.js`; the Medium rows were taken while the machine was busier than for Low and High, so compare shares within a row, not rows with each other (3.4 has the level comparison in CPU time).

| Level | Scene | main calls | main tris | shadow calls | shadow tris | proxy: main | shadow | air | clouds | AA | composite | SSAO | total | JS to issue the frame (ms) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Low | on foot, spawn view | 617 | 1.46 M | 0 | 0.00 M | 1855 | 0 | 107 | 0 | 14 | 39 | 0 | 2021 | 21.6 |
| Low | inside the hangar | 604 | 1.45 M | 0 | 0.00 M | 1332 | 0 | 76 | 0 | 10 | 26 | 0 | 1450 | 17 |
| Low | flight, 2 km up, chase view | 499 | 0.82 M | 0 | 0.00 M | 479 | 0 | 76 | 0 | 9 | 12 | 0 | 581 | 6.7 |
| Low | 80 km orbit, chase view | 238 | 0.40 M | 0 | 0.00 M | 140 | 0 | 47 | 0 | 9 | 12 | 0 | 212 | 4.3 |
| Low | walking on the Moon | 152 | 0.64 M | 0 | 0.00 M | 489 | 0 | 48 | 0 | 10 | 26 | 0 | 579 | 4.2 |
| Low | Moon orbit 30 km | 187 | 0.30 M | 0 | 0.00 M | 102 | 0 | 41 | 0 | 9 | 12 | 0 | 169 | 3.7 |
| Medium | on foot, spawn view | 615 | 1.33 M | 459 | 0.87 M | 2502 | 210 | 212 | 38 | 150 | 60 | 0 | 3185 | 27.2 |
| Medium | inside the hangar | 602 | 1.32 M | 457 | 0.86 M | 2024 | 170 | 144 | 20 | 63 | 41 | 0 | 2469 | 23.5 |
| Medium | flight, 2 km up, chase view | 497 | 0.69 M | 133 | 0.04 M | 878 | 18 | 126 | 59 | 85 | 29 | 0 | 1205 | 13.5 |
| Medium | 80 km orbit, chase view | 236 | 0.27 M | 118 | 0.04 M | 261 | 17 | 99 | 57 | 82 | 16 | 0 | 541 | 7.7 |
| Medium | walking on the Moon | 150 | 0.51 M | 1 | 0.13 M | 883 | 28 | 70 | 17 | 71 | 40 | 0 | 1115 | 6.6 |
| Medium | Moon orbit 30 km | 185 | 0.17 M | 118 | 0.04 M | 202 | 11 | 112 | 25 | 87 | 21 | 0 | 466 | 10.4 |
| High | on foot, spawn view | 615 | 1.33 M | 1151 | 2.31 M | 2089 | 530 | 140 | 23 | 58 | 38 | 13 | 2898 | 29.9 |
| High | inside the hangar | 602 | 1.32 M | 1149 | 2.30 M | 2129 | 506 | 151 | 21 | 65 | 48 | 13 | 2938 | 18.6 |
| High | flight, 2 km up, chase view | 497 | 0.69 M | 465 | 0.63 M | 780 | 168 | 109 | 66 | 42 | 19 | 3 | 1194 | 17.6 |
| High | 80 km orbit, chase view | 236 | 0.27 M | 236 | 0.07 M | 148 | 22 | 53 | 47 | 41 | 12 | 2 | 330 | 6.6 |
| High | walking on the Moon | 150 | 0.51 M | 2 | 0.26 M | 532 | 47 | 43 | 16 | 41 | 27 | 5 | 715 | 4 |
| High | Moon orbit 30 km | 185 | 0.17 M | 236 | 0.07 M | 104 | 26 | 42 | 17 | 41 | 12 | 2 | 251 | 5.3 |
