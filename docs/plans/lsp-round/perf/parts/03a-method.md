## 3. Measurements

### 3.1 Method, and how far to trust each number

Everything was measured in headless Chromium with SwiftShader (a software rasteriser on 4 shared CPU cores), through `harness.js`, with the repo untouched (all instrumentation is injected into the page). Scripts and raw output: `perf/` and `perf/out/` next to this file (list in section 9).

| Kind of number | Trust | Why |
|---|---|---|
| Draw calls, triangles, meshes, casters, program and light counts, texture taps counted from the source | exact | counts do not depend on the GPU |
| JS main-thread time (CDP profiler, `performance.now`) | real, on this CPU | a laptop CPU is in the same class (0.7x to 2x) |
| "Proxy cost" of a pass or of a shader feature | **ranking only** | CPU time the software rasteriser needs. It grows with shader work x pixels, like a real GPU, but it overweights three things: (a) vertex work and triangle setup (a real GPU eats 1.4M triangles far more easily), (b) anisotropic filtering (software pays the full N probes; hardware is adaptive but pays too, most at grazing angles, which is the on-foot ground), (c) branchy maths (cube-UV lookups). It underweights memory bandwidth (MSAA, HalfFloat targets, mip generation). |
| Anything about what a real laptop does in ms | not measured | no GPU here. Section 8 specifies an overlay with GPU timer queries so the owner's laptop can supply these numbers |

Two proxies were used, because another agent's browser shared the CPUs during the run:

- **wall** = time until the pass's pixels can be read back (`readPixels` forces the GPU process to finish). Used in the per-pass tables (minimum of 2-3 frames). Inflates 30-100% when the machine is busy.
- **cpu** = CPU time of the GPU process around a pass or frame (`/proc/<pid>/stat`). Much less sensitive to the other load (it still drifts about +-8%, because idle rasteriser threads spin). Used for all ablations, each measured before, during and after (A-B-A), reported as a % of the same pass. Treat changes under about 5% as "too small to tell".

Viewport 800x450 (0.36 M pixels) unless noted, `?noprops` unless noted, Medium unless noted. A 1080p laptop on Medium draws 2.07 M pixels (5.8x): fragment work scales with that, vertex work does not, so on real screens the per-pixel findings weigh more than they do here.
