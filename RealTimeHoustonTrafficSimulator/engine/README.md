# Houston Traffic Simulator 11

The browser application loads Rust and C++ WebAssembly through src/engine/runtime.js. JavaScript still owns simulation rules, map streaming, UI and Three.js rendering. Existing launchers and Netlify files work without installing a compiler. This release does not include separate native desktop binaries.

## Build

From the Simulator directory, use Node.js 24 and npm ci. The generated JS modules contain the compiled bytes so npm run build can also work without the compiler toolchain. To edit the compiled code, install rustc with the wasm32-unknown-unknown target, Clang++ with WebAssembly support and wasm-ld. With rustup use rustup target add wasm32-unknown-unknown. Set CXX or RUST_LINKER to the corresponding executable paths if needed. Run npm run build:engine, npm test, then npm run build. The tested tools were Rust 1.85.1 and Clang 19.1.7.

## Runtime

Open /app.html?engine=js to compare the original fallback. In the browser console window.htsEngineStatus() reports readiness and call counts. Compiled code loads asynchronously. Error handling disables a failing module and retains the JS path. WebGL 2 is still required. A driver reset or a browser running out of memory can still interrupt a session.

Rust uses a 64 MiB linear memory ceiling. Requests above 350,000 roads and static batches outside the allowed size use JS. The route table follows streamed road revisions. Weights are rebuilt per request to include current congestion, temporary bans and lane closures. Only one synchronous search may own the scratch buffer. Visibility retains up to 524,288 static spheres, releases them on mesh removal and preserves original picking IDs. C++ uses fixed arrays for 6,200 rain particles and returns splash indices in traversal order.

## Reproduce the measurements

Run node engine/bench.mjs from Simulator with the packaged Houston data. It checks path equality and measures solver work, visibility selection and particle updates in Node. The route starts near Sugar Land and ends southeast of downtown. The reference run used 29,803 directional segments, a 355-segment path and a 100,000-object visibility scan. Medians below are milliseconds per call on the build host. Repeated route solves reuse topology and refresh costs. Results exclude snapping, rendering, startup and network time. They are not frame rate measurements.

| Task | Original JS | Compiled |
| --- | ---: | ---: |
| Route including index preparation | 21.277 | 15.390 |
| Repeat route with topology available | 11.643 | 2.437 |
| Visibility scan with registered objects | 0.276 | 0.205 |
| 6,200 rain particles | 0.087 | 0.072 |

## Version 11.1

The Rust follow function computes the acceleration for Houston traffic and tour drivers, including braking at controls. The lane, signal, path and collision checks remain in JavaScript. Road normals, widths and accumulated lengths for lines with at least 16 vertices use Rust. Shorter, oversized and fallback paths keep JS. Run node engine/traffic-bench.mjs from Simulator to measure traffic and geometry. To compare with 11.0, place that release's houston-traffic.js in src/render/v110-traffic.js and pass ../src/render/v110-traffic.js as the first argument. The comparison uses the same speed data and seed.

Maximum speed data comes from TxDOT GRID, extract dated December 1, 2026, matched with the packaged OpenStreetMap roads. The simulator samples the route and checks direction alignment, distance and consistent speed along a way. Sign sites are synthetic. The source does not locate individual sign posts, cover every road or establish temporary restrictions. Class defaults on unmatched roads are estimates for simulation. Do not use for navigation.

Source https://services.arcgis.com/KTcxiTD9dsQw4r7Z/arcgis/rest/services/TxDOT_Speed_Limits/FeatureServer/0

To regenerate on Linux with Python, NumPy and SciPy, run scripts/fetch-txdot.py and scripts/match-txdot.py from Simulator using the same temporary directory. Check new counts and timestamps before updating the bundled data.
