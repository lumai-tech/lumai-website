# lumai.tech

Website and live MissionOS demonstrator for Lumai.tech Ltd, London. Served by GitHub Pages at https://lumai.tech. No build step: static HTML, CSS and JavaScript, edited here and pushed to `main`.

Lumai brings living human cells home from orbit alive, with proof. LR-1 is a small lifting body that glides home at low g and lands under a steerable parafoil. MissionOS runs the experiment on board and signs every reading.

## Try it

- Home page: https://lumai.tech
- MissionOS: https://lumai.tech/missionos/?code=NOEXCUSES (the access gate is a speed bump, not security)
- Flight request form: https://lumai.tech/request/

## What's here

- `index.html`: the home page. A scroll-driven 3D flight of LR-1 from deorbit to parafoil landing (three.js r128 in `assets/vendor/`, scene in `assets/flight3d.js`), the vehicle, a g-load comparison with other return vehicles, MissionOS, custody, mission and team.
- `missionos/`: MissionOS, customer view.
  1. **Plan.** The customer picks the payload, days in orbit, media exchanges, imaging, an optional compound dose and the most load their cells can take. MissionOS checks the plan against LR-1's current design (peak load from the entry model, the 2.0 L media reservoir, the dosing window, the return), compiles a protocol, hashes it (SHA-256 over canonical JSON) and has the customer sign it with an ECDSA P-256 key generated in their browser.
  2. **Fly.** A simulated mission runs that protocol: culture conditions, imaging, ground passes over Goonhilly, Svalbard and Ceduna, an on-board response to a falling-oxygen fault, the customer's go to return, deorbit, entry, parafoil landing at Koonibba and handover to the lab. Vehicle housekeeping (power, thermal, attitude, propulsion, comms, recovery) follows the same timeline and entry model.
  3. **Record.** Every step is appended to a hash-chained ledger. Verify recomputes the chain and checks the signature. Tamper test edits one entry and shows where the chain breaks. Download exports the bundle so anyone can check it independently.
- `request/`: flight request form. Posts to a Google Apps Script endpoint that adds a row to a sheet and emails the team.
- `assets/lumai-sim.js`: entry model. Planar point mass over a spherical Earth, piecewise exponential atmosphere, bank-angle control, Sutton-Graves stagnation heating. Aerodynamics (L/D 1.26 at 20° angle of attack) come from Lumai's lifting-body design pipeline. Every g, heating and trajectory number on the site comes from this file.
- `assets/ledger.js`: SHA-256 (FIPS 180-4), canonical JSON, hash chaining, ECDSA P-256 signing and bundle verification (WebCrypto).
- `assets/geometry.js`: LR-1 outer mould line, 41 cross-sections.
- `assets/landdots.js`: land mask for the MissionOS map.

## Real and simulated

LR-1 has not flown yet. The flight and the culture data in MissionOS are simulated, from the entry model and the current design.

The entry model calculations, the plan checks, the protocol hash, the signatures and the verification are real. They run in your browser, and you can check any record by downloading it and recomputing the hashes.
