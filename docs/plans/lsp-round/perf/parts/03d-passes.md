### 3.4 Cost of each pass, CPU-time proxy (ms of rasteriser CPU per frame, 800x450, no props)

`p11-cpu.js ... passes`. Each pass run alone 8-40 times on the same inputs; `whole frame` is one real `render()` with the shadow maps forced to update. `copy` is a one-tap full-screen pass, as a yardstick (the main pass on foot costs ~115 copies).

| Pass | Low, spawn view | Medium, spawn view | High, spawn view | Medium, 80 km orbit |
|---|---|---|---|---|
| whole frame | 5490 | 6050 | 7745 | 1200 |
| main scene pass | 4840 | 4935 | 5870 | 635 |
| main + shadow maps | 5115 | 5250 | 6130 | 690 |
| atmosphere | 295 | 335 | 412 | 198 |
| clouds (march) | - | 17 | 26 | 100 |
| cloud blur x2 | - | 22 | 34 | 26 |
| TAA resolve | - | 121 | 121 | 118 |
| sharpen | - | 37 | 36 | 36 |
| FXAA | 41 | - | - | - |
| SSAO | - | - | 33 | off |
| god rays (march only) | - | - | 18 | off |
| composite | 102 | 110 | 110 | 48 |
| bloom chain | 10 | 10 | 10 | 11 |
| copy (yardstick) | 43 | 42 | 42 | 42 |

Reading it:
- On foot the main pass is 76-88% of the frame at every level. Everything after it (air, clouds, AA, bloom, composite) is 9-12% together.
- Low costs 91% of Medium and 71% of High at equal canvas size. The level mostly changes the render scale (2.2) and the shadow maps, not the pass that dominates.
- In orbit the frame is 5x lighter and flatter: main 53%, air 17%, TAA + sharpen 13%, clouds + blur 11%.
- The cloud march is cheap here because the sky was mostly clear at these poses; see the overcast row in 3.5.

