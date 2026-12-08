# lumai.tech

Static website for Lumai.tech Ltd, served by GitHub Pages at https://lumai.tech.

- `index.html`: company site (vehicle, MissionOS, custody, payloads, programme, team, contact)
- `missionos/`: MissionOS Console, a live browser demonstrator that flies Lumai and a ballistic capsule side by side. Vehicle and payload physics are simulated; the custody ledger (SHA-256 hash chain, ECDSA P-256 signature) is real and runs entirely in the browser.
- `assets/lumai-sim.js`: planar point-mass entry model and deorbit burn calculator
- `assets/ledger.js`: SHA-256, canonical JSON, chain and bundle verification
- `assets/geometry.js`: OML baseline cross-sections (41 sections, 1.20 m x 0.65 m)
- `assets/vehicle3d.js`: WebGL render of the vehicle (three.js r128, vendored in `assets/vendor/`); fins, rudders, body flaps and nozzle are indicative concept geometry. `assets/vehicle.js` is the canvas fallback.

No build step. Edit the HTML and push to `main`.
