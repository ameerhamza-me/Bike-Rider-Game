# DESI RIDER 5.0 — Street Rush Edition

## Changes
- Street Rush, a new default mode: three personal delivery jobs, twelve new courses, independent finish order, quick feedback, and delivery combos. The original modes and routes remain available.
- Smoother steering, gentle road-following assist, improved camera tracking and bike movement, more varied braking traffic and AI rivals, and faster feedback for light contacts.
- Near-miss streaks and rewards, better delivery markers, more visible job progress, and results with delivery and near-miss statistics.
- Updated procedural street details, market stalls, road markings, bike delivery bag and rider movement.
- All 60 previously bundled original voice clips enabled by default, with player-specific collision reactions and no backlog of speech.
- Existing 90 km/h cap, countdown, recovery, fall protection, reset, pause, boost, drift, minimap, graphics controls and touch support retained.

## Verification
- Automated simulation, navigation, sound, and multiplayer regression suite (see tests/).
- Full Street Rush simulation runs with normal acceleration and steering inputs, traffic and two AI rivals in Classic and Karachi.
- Chromium desktop UI smoke test: countdown, all three delivery stages and results; delivery UI exercised using test fixtures. Mobile 360 x 760 layout: seven touch controls at least 56px; no horizontal clipping. No browser errors reported.
- Physical phone FPS and public multiplayer hosting have not been validated. Graphics are original stylized 3D; the reference game's routes or recordings are not included.
