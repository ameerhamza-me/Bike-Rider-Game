# DESI RIDER 7.0 — Garage & Performance Edition

An original browser-based 3D delivery racing game, designed for desktop and mobile. It uses React, Three.js and a Node.js + Socket.IO authoritative game server.

## Quick start (Windows)
1. Extract the ZIP into a **new folder**.
2. Open the extraction folder containing `package.json` and `START-WINDOWS.bat`.
3. Double-click `START-WINDOWS.bat`. Node.js 20.19+ or a current LTS is required. The first launch installs dependencies and creates the frontend build.
4. Open **http://localhost:3000** in Chrome or Edge.

Alternatively, use a terminal in the extracted project:
```powershell
npm install
npm start
```
On PowerShell systems that restrict scripts, use `npm.cmd install` and `npm.cmd start`. The project includes source, build, audio and tests. No manual merging of the older version's code is needed.

## Play
- Enter a name, pick Solo Ride, Ride With Friends, or Play Online.
- Choose any of eight existing courier liveries or earn cash for three new unlockable liveries; choose a city and mode.
- Street Rush (new default): complete three quick pickup-and-drop jobs on one of twelve new courses across the four cities. Each rider has their own parcel and can finish independently. Near misses reward a clean escape, and fast deliveries build combos.
- Delivery Race: win by collecting and delivering the shared parcel. The route changes color after pickup and when chasing a rival. Every competitive race starts with a 3-second countdown and a spaced starting grid.
- Parcel Chase: hold the shared parcel longer than other riders. Regional pickup is near the starting area.
- Free Ride: explore, ride with other players, and practice.
- Select individual routes or random delivery and preview a course before starting. In a race, the world-space arrows and map update with the intended route.
- Red/amber warnings show the upcoming stop line. City traffic reacts to signal phases and other cars. Players may choose whether to obey.
- Power-ups: gold acceleration charge, blue shield, purple reversed controls, orange longer-reach bump. Starter bikes reach 125 km/h normally and 175 km/h while boosting. Paid bikes progressively reach up to 180/240 km/h. Hold B while accelerating to boost immediately and consume charge; release B to stop boosting, then speed gradually returns to the selected bike’s normal limit. No fixed boost timer for human riders. Drift tightens the turn and adds lateral slip.

## Regional cities
Three original fictional maps inspired by Pakistani urban settings, not copies of real city road maps or another game's designed levels:
- Lahore — Heritage streets.
- Karachi — Harbour avenues.
- Islamabad — Green boulevards.

Each has 42 through roads, 441 intersections and hundreds of connected road links. Each large city spans roughly 3.4 km × 3.4 km and has six long delivery routes of about 6–7.2 km. Classic is still available with its 30 streets, 225 intersections and 16 original shorter routes. Main avenues bend smoothly, and lane widths, signal placement, architecture and building palette vary by city. Lahore and Karachi have decorative elevated metro rail and moving trains (not drivable elevated roadways). Parks and fictional civic structures add variety.

The regional maps simulate up to 824 traffic vehicles each, with cars, vans, buses, trucks, rickshaws and motorbikes. Nearby city blocks and vehicles are loaded/rendered as needed. The 3D style is detailed procedural/stylized, not photorealistic scans or commercial game assets. Signal lights cycle and AI traffic brakes at stop lines; this is a game simulation, not physically complete road traffic.

## Collision and animation
Light contact at 16 km/h and other low speeds slows the bike and gives a small camera shake. A full fall requires roughly 41 km/h or higher and a substantial closing impact, not merely touching another vehicle. Hard impacts drop the parcel. The rider falls, stands, walks, lifts and remounts in 2.45 simulated seconds; the individual race clock is credited during recovery, including online (other racers keep their own clocks). The bike is repositioned on a nearby road facing the target route, with two seconds of fall protection. R or Reset also places the bike back on the road without changing the mission or restarting. Animation remains articulated rather than a full ragdoll engine.

## New progression and race HUD
Boost starts at 50%; near misses, clean turns, parcel pickups, deliveries and existing boost power-ups refill it. Cash pickups, pickups and completed deliveries add local earnings. The original eight liveries remain unlocked; three additional liveries can be bought with in-game cash. The game saves player name, last selected play type, city, route, game mode, livery, graphics, control layout, total earnings and best delivery times in browser localStorage. Local progress is not a server-side account or currency. Fast consecutive successful delivery races build the combo counter (each original delivery race has one winning delivery; Street Rush allows three consecutive deliveries in the same round). The live rank and route distance gap are estimates based on race stage and distance along the city grid. Recovery credit is personal; in online play the other riders continue.

The HUD includes readable guidance, turn distance, live minimap target, on-road U-turn symbol, warning timer, results, and pickup/delivery celebrations. Balanced is the desktop default; touch-only devices default to Low. A sustained under-30 FPS rate automatically lowers runtime quality; preferred quality stays saved. No fixed FPS can be guaranteed across hardware. Night rides have darker ambient lighting, headlight, bright lamp fixtures and luminous signs.

## Bike garage
Choose from 11 original procedural model variants: 3 free and 8 unlockable with in-game cash. The existing paint/livery catalog is retained separately. Each bike has a unique body, paint, engine tone, speed, acceleration, grip, braking and handling. Upgraded performance applies to Solo, Friends and Public Free Ride; public competitive matchmaking equalizes performance at 125/175 km/h. Actual 3D orbit preview shows the bike before purchase. Purchases, selection and earnings persist in browser localStorage; guest mode is separate; signed-in cloud accounts use the authoritative game server when Supabase is configured.

## Controls
| Action | Keyboard | Mobile |
|---|---|---|
| Accelerate | W / Up | GO |
| Brake / reverse | S / Down | BRAKE |
| Steer | A D / Left Right | Left Right |
| Boost | Hold B while accelerating | Hold BOOST + GO |
| Drift | Shift / Space / F + steer | DRIFT + steer |
| Bump nearby rider | E | BUMP |
| Reset to road | R | Reset |
| Camera | V | Chase/Wide |
| Pause | P / Esc | Pause |

## Online multiplayer
- Private rooms: up to six human/AI riders, share room code or invite URL, host starts.
- Public matchmaking: separate by city and game mode; up to ten real riders per room, with overflow rooms created automatically. Public free ride allows live join/leave immediately (each newcomer gets a personal 3-second launch countdown), even when you are the first rider; competitive modes wait for at least two real people, then automatically start after an 8-second gathering period. They don't join a race that has already started.
- Name labels and a live roster identify the other connected humans; server controls positions, traffic, parcels, collisions and timing. Large-city clients receive nearby traffic only, while the server simulates the entire selected city.
- A disconnected client returns to the menu to reconnect. Rooms are removed when empty. No fake players in public mode.

For local network testing, run the server on your laptop and connect a second laptop or phone to the same Wi-Fi. Use your laptop's actual LAN IPv4 address (from `ipconfig`) and port 3000. If Windows Firewall prompts, allow Node.js on your trusted private network only. Do not disable the firewall.

For players outside the local Wi-Fi, deploy the **complete Node.js server** on an HTTPS host that supports long-lived WebSockets. Static-only hosting isn't sufficient. The ZIP is not a public deployed server. By default the server allows up to eight active games per instance, with a configurable `MAX_ACTIVE_GAMES` environment variable; load testing is necessary before changing this. A production release would also need public hosting, monitoring, abuse limits and multi-instance room routing. Rooms and player names are not persistent accounts.

## Sound status
The previous 60 original reaction clips and effects remain unchanged. Default pack: all 60 clips. The smaller 24 and 36 clip selections are still available in Sound settings, or effects only/mute. Actual contacts involving your own bike advance the reaction list, without creating a stale speech queue. Minor contacts do not cut off a reaction already playing; major impacts may interrupt. Reactions wrap at the end. Authorized audio files may be imported locally; recordings used in another game are not included. Future clips supplied by the owner can be integrated into this system.

## Source layout
- `src/shared/cityMap.js`: shared road geometry, legal-road checks, regional navigation and traffic signals.
- `src/shared/simulation.js`: riding, traffic, AI, missions, crash stages, drifting, power-ups.
- `src/components/MetroCity.jsx`: streamed regional city, road surfaces, urban architecture, signals, rail scenery.
- `src/components/City.jsx`: compact classic map and reusable geometry batches.
- `src/components/World.jsx`, `RiderBike.jsx`, `TrafficFleet.jsx`: camera, lighting, animations, vehicles, route indicators.
- `src/App.jsx`, `src/style.css`: menus, map preview, modes, multiplayer, controls and HUD.
- `server/index.js`: authoritative real-time server and matchmaking.
- `tests/`: simulation, routing, audio, multiplayer and regression tests.

Run `npm test` and `npm run build` for checks. Graphics settings are Low, Balanced, and High. Browser testing uses desktop and mobile-size layouts; actual performance depends on GPU/device and low-end Android/iOS hardware and production server load still need profiling. This is an independently designed stylized game, not an exact recreation of a reference title.

## Cloud accounts — v6.0
The supplied database setup must already be run in your Supabase project (the SQL file is included for reference; do not run it again if it succeeded).
1. In Supabase Project Settings > API Keys, copy the **Secret key** (not the publishable key). Keep it private.
2. Double-click SETUP-CLOUD-WINDOWS.bat and paste the key into the hidden prompt. The server-only .env.local file is created on this PC; never upload or share it.
3. Double-click START-WINDOWS.bat. Open http://localhost:3000 and choose Login / Sign up.
4. Confirm your email if Supabase requires it, then sign in. Edit username and rider name in Account.
5. Cloud wallet and ownership are loaded after sign-in. Free bikes are assigned by the server on first login.
6. For signed-in games, race/coin earnings are calculated by the server and saved at race end or leaving/disconnect; interrupted saves are retried from a local pending journal. Guest earnings stay separate and are not imported.
Guest mode still works without secret configuration. The game server must be deployed on HTTPS to support public multiplayer and secure remote login; do not distribute server secrets or the pending journal. Database-based leaderboard ranks verified lifetime earnings. Email/password sign-in and registration use Supabase Auth; email confirmation links depend on your project's Auth URL configuration. Password recovery UI and live-account integration testing are not included in this version. No actual Supabase secret was available during development.

## Corner handling — v6.1
Road edges and footpaths are not crash walls. Hold the steering control when approaching a corner; a soft curb guide keeps the bike moving along the road, with mild slowing and camera shake. A direct high-speed impact into a street-facing building or traffic can still knock the rider down. Low-speed impacts slow the bike. Street-facing building footprints are shared by rendering and simulation; decorative props are not simulated as solid buildings. The same physics applies to keyboard, touch, solo and multiplayer. The starter 125 km/h / 175 km/h limits and accounts are unchanged. No new database migration is required.

## v7.0 upgrade from v6.0/v6.1
Extract into a new folder containing package.json. Keep the previous folder until the new version works. If cloud setup is already configured, copy your PRIVATE .env.local file from the old project folder to this new folder (do not share or upload it). Run START-WINDOWS.bat. Use the same browser origin (http://localhost:3000) and account to retain progress. No database migration is required: all existing bike IDs and prices are deliberately preserved, including the old internal catalog names. The new 3D models and display names are mapped to those IDs; previously bought bikes remain owned. The speed numbers are fictional arcade gameplay stats, not real motorcycle specifications.
