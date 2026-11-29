### 3.3 Who owns the draw calls and triangles (exact; High, so both shadow cascades are counted; no props)

Found by hiding one category at a time (`p5-tris.js`). Shadow columns are for a frame in which both maps redraw. Terrain rows exclude the sea meshes (they are children of the chunk meshes, listed separately).

**On foot, spawn view** (main 615 calls / 1.33 M triangles; shadow maps 1151 / 2.31 M)

| Category | main calls | main triangles | shadow calls | shadow triangles |
|---|---|---|---|---|
| terrain (Home) | 278 | 711,680 | 532 | 1,361,920 |
| water | 141 | 72,192 | 0 | 0 |
| site base (buildings, pads) | 20 | 6,952 | 88 | 43,568 |
| hangar inside | 61 | 37,680 | 62 | 71,428 |
| grounds | 7 | 8,024 | 41 | 54,860 |
| town | 15 | 11,466 | 20 | 19,798 |
| flora | 92 | 478,065 | 142 | 676,948 |
| rocket | 0 | 0 | 266 | 80,048 |

Scene graph at that moment: 2831 objects, 327 materials, 108 programs; terrain chunks shown 872 of 1326 built; Home chunk levels in use {4: 20, 5: 72, 6: 72, 7: 72, 8: 72, 9: 72, 10: 72, 11: 72, 12: 72, 13: 70, 14: 80, 15: 96}.

**Inside the hangar** (main 602 calls / 1.32 M triangles; shadow maps 1149 / 2.30 M)

| Category | main calls | main triangles | shadow calls | shadow triangles |
|---|---|---|---|---|
| terrain (Home) | 282 | 721,920 | 530 | 1,356,800 |
| water | 141 | 72,192 | 0 | 0 |
| site base (buildings, pads) | 15 | 6,872 | 88 | 43,568 |
| hangar inside | 51 | 36,840 | 62 | 71,428 |
| grounds | 7 | 8,024 | 41 | 54,860 |
| town | 14 | 9,626 | 20 | 19,798 |
| flora | 91 | 464,128 | 142 | 676,948 |
| rocket | 0 | 0 | 266 | 80,048 |

Scene graph at that moment: 2831 objects, 327 materials, 108 programs; terrain chunks shown 872 of 1326 built; Home chunk levels in use {4: 20, 5: 72, 6: 72, 7: 72, 8: 72, 9: 72, 10: 72, 11: 72, 12: 72, 13: 70, 14: 80, 15: 96}.

**Flight, 2 km up** (main 497 calls / 0.69 M triangles; shadow maps 465 / 0.63 M)

| Category | main calls | main triangles | shadow calls | shadow triangles |
|---|---|---|---|---|
| terrain (Home) | 157 | 401,920 | 0 | 0 |
| water | 143 | 73,216 | 0 | 0 |
| site base (buildings, pads) | 0 | 0 | 44 | 21,784 |
| grounds | 0 | 0 | 21 | 27,436 |
| town | 0 | 0 | 16 | 11,536 |
| flora | 40 | 92,832 | 118 | 489,592 |
| rocket | 154 | 59,134 | 266 | 80,048 |

Scene graph at that moment: 2329 objects, 327 materials, 119 programs; terrain chunks shown 530 of 838 built; Home chunk levels in use {3: 8, 4: 36, 5: 72, 6: 72, 7: 72, 8: 72, 9: 78, 10: 66, 11: 24}.

**80 km orbit** (main 236 calls / 0.27 M triangles; shadow maps 236 / 0.07 M)

| Category | main calls | main triangles | shadow calls | shadow triangles |
|---|---|---|---|---|
| terrain (Home) | 49 | 125,440 | 0 | 0 |
| water | 47 | 24,064 | 0 | 0 |
| rocket | 137 | 50,914 | 236 | 73,848 |

Scene graph at that moment: 1393 objects, 324 materials, 126 programs; terrain chunks shown 206 of 326 built; Home chunk levels in use {2: 16, 3: 48, 4: 48, 5: 64}.

