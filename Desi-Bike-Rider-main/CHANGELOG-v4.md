# DESI RIDER v4.0 — Ride & Recovery Update

## Launch and crash behaviour
- Three-second countdown in delivery race, parcel chase and private/solo free ride; public free ride has a personal countdown on joining.
- Spaced grid for up to ten riders, traffic cleared around the grid, launch separation/protection.
- Low-speed and glancing contact reduce speed; hard closing impacts at about 41 km/h or more can cause a fall.
- 2.45 seconds of simulation-time recovery, with personal race-clock credit and a two-second post-recovery grace period. Road-aligned recovery and manual R/Reset.

## Controls, HUD and progression
- Smoother speed-dependent steering and automatic steering/lean centering. Default E boost, Shift/Space/F drift, B bump, R reset, P/Esc pause. Alternate Shift boost layout in Controls.
- Live route instructions and distance, minimap and destination, road U-turn indication, position and estimated route distance gap, timer urgency and warning sound.
- 50% starting boost; clean turns, near misses, deliveries and power-ups replenish boost. Cash pickups, local earnings, 3 additional unlockable liveries. Original 8 liveries remain free.
- Pickup/delivery feedback, personal bests, combo across fast consecutive delivery wins, results/rematch/setup/menu, persisted preferences.

## World
- Existing Solo, Friends and Online modes, maps, routes, six traffic types, AI rivals, original reaction clips, power-ups and camera choices retained.
- Added tea-stall props, decorated trucks, mixed Urdu/English shop signs, overhead wires, speed breakers, potholes, night headlight and street lamp pools, camera speed pullback and drift particles.
- Mobile controls use independent pointer IDs and 56-pixel targets; desktop defaults to Balanced, touch-only mobile to Low. Sustained low FPS lowers effective quality.

## Verification
Run `npm test` to execute the regression suite, including a full Classic delivery driven by ordinary steering/throttle inputs (no teleporting), all 34 AI mission routes in traffic-free simulations, authoritative multiplayer, ten-rider launch spacing, contact severity, recovery/timer credit, reset, progression and saved audio assets. Run `npm run build` to rebuild the frontend.

The browser is a stylized 3D game, not a full motorcycle physics engine. Frame rate depends on browser/GPU; real low-end Android/iOS devices and production multiplayer load still need profiling. Private rematches are started by the room host; public competitive rematches use matchmaking. Online requires a running Node.js server. All cash is in-game and local to the browser.
