# Saltwind Lantern Run v3 — storm-season skyhook courier

[![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/competitions/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/usahasampingan/whipline-skyhook-carrier-flight/rank.svg)](https://make.fun/competitions/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/usahasampingan/whipline-skyhook-carrier-flight/reward.svg)](https://make.fun/competitions/best-flight-game-20261220-1200)

Storm season on the Saltwind archipelago: a harbour town with lit windows
under the lighthouse beam, container ships at anchor, islands in the roads,
a carrier deck pitching offshore — and the weather front walking in over
the water. You fly the courier run: **12 harbour lanterns** strung along
the archipelago route must be lit in order, low pass by low pass, before
the front snuffs them. Latch a skyhook cable to a lattice pylon, harbour
crane or barrage balloon, bank the tether into centripetal G, and release
tangentially into a Mach surge whose wake ring stalls rival pilots. The
whip is cheap speed — but every second of it burns fuel, fatigues the
winch cable and stresses the hull, so each sortie is a running trade
between G-load, bingo fuel and getting home to the deck before the
harbour lights go out.

## The lantern chain (12 lanterns, one storm front)

Twelve named lanterns — Ember Quay, Saltwind Steps, Ferry Light … Harbour
Mouth — thread the archipelago from the town quay to the carrier roads.
Fly a **low pass** (below the lantern ceiling, not too fast or your
slipstream blows it out) to light the next dark one; out-of-order buzzes
light nothing. A lit lantern opens a **sheltered corridor**: turbulence
and windshear on its leg drop by more than half, and the ADF needle homes
on the next dark lantern with range on the HUD chip (`LANTERN 7/12 · NEXT
0.4 NM`). But lit lanterns burn down — calm air gives you minutes, the
storm front eats the burn several times faster and **snuffs** them, and
relighting costs the fuel and par time your contracts and dispatch pay
wanted. The harbour pays **40 cr per lantern still lit** when you trap
aboard, so the chain is a real route decision every sortie: detour low
and slow to keep the corridor lit, or whip past in the shear and take the
hazard money. The briefing's archipelago map shows islands, the chain,
the front and the carrier before you launch.

## The dispatch season (12 shifts, one moving front)

You fly the harbour's dispatch roster: **12 named shifts** from First
Lanterns to the Night Roads Final. A weather front walks the 8 biomes one
step per shift — when it sits over your sortie it adds up to **+14 kt of
wind**, turbulence and lost visibility, and pays **x1.6 hazard money** on
the whip and the shift reward. Finishing a shift earns reputation
(Deckhand → Lantern Runner → Harbour Ace → First Lantern) that unlocks the
later shifts, and every shift the **harbour league** reshuffles: you and
the 8 rival pilots trade points scored from their actual whip policies
(aggression and G appetite pay, release error and front pressure tax the
sloppy). Briefing shows the whole story — shift pips with reputation locks,
league table with last-shift gains, front position — and **N** in briefing
jumps to the next unlocked shift, loading its sortie, mode and weather cell.

## The flight model (all causal, all on the HUD)

- **Fuel burn & bingo** — throttle curve, afterburner, surge, cargo mass,
  headwind and G all drive fuel flow (kg/min + endurance clock). Bingo at
  18% means recover now; refuel and repair only happen trapped on deck.
- **Hull & cable fatigue** — over-G, hard traps, wire overload, lightning
  and wake strikes damage specific subsystems: winch G-cap drops, aileron
  roll drift appears, power caps, ADF range shrinks.
- **Trim / flaps / gear / AOA stall** — pitch trim, wing-leveller, 3 flap
  notches, gear drag and overspeed damage; stall speed moves with flaps,
  cargo mass, icing and bank load factor. Horizon, pitch ladder,
  flight-path vector and AOA tape are always lit.
- **Live ATC traffic + rescue beacon** — 14 corridor tracks with collision
  cylinders and an ATC ticker, 8 rival AI pilots whipping their own pylons,
  ADF needle homing on the survivor beacon flare.
- **Cargo pendulum** — pod, water tank or rescue sling swings as a damped
  pendulum: bank throws it out, mass raises stall speed, swing velocity
  moves the drop point.
- **Carrier deck & ILS** — heave/pitch/roll from the sea state, localizer
  and glideslope needles, crosswind crab angle, arrestor-wire grading by
  sink rate, and interactive takeoff/landing checklists (keys 1–5).

## Content

- **8 aircraft** (skyhook racer, amphibious rescue, carrier-hook strike,
  cargo lifter, interceptor, water-drop tanker, prototype whip, night-ops
  patrol) × **5 upgrade systems** (Engine, Tether Winch, Trim & Flaps,
  Carrier Hook, Avionics) × 4 tiers = **40 upgrade tracks**.
- **24 named sorties across 8 biomes** — Canyon Relay, Harbour Crane
  Snatch, Oil-Rig Rescue, Wildfire Water-Drop, Carrier Night Recovery,
  Caldera Ash Ascent, Glacier Shear Run, Dockyard Storm Lift, and 16 more,
  each with its own latch chain, beacon, deck or drop geometry.
- **8 local weather cells** (rain shaft, rotor wave, icing layer, night
  squall, windshear front, thermal streets, caldera ash, clear trade wind)
  × day/dusk/night.
- **5 modes, 16 contracts** (bronze/silver/gold): Skyhook Circuit,
  Rescue & Deck Recovery, Wildfire Water-Drop, ATC Corridor Run,
  Night Carrier Ops.
- **12 dispatch shifts** over the 8 biomes with a moving weather front,
  reputation unlocks and a 9-pilot harbour league (you + 8 rivals).
- **12-lantern chain** along the archipelago route: in-order low-pass
  lighting, sheltered corridor legs, front snuffing, ADF homing, 40 cr
  per lantern still lit at recovery.

## Controls

| Keys | Action |
|---|---|
| Arrows / WASD / mouse drag | Pitch and roll |
| Shift / Ctrl | Throttle up / down |
| Space | Latch skyhook / release whip |
| X | Release cargo / drop tank |
| B / V | Flaps down / up |
| G | Landing gear |
| T / R | Trim nose up / down |
| 1–5, C, F | Checklist items, panel, page |
| L | Wing-leveller |
| Tab / Q / E | Sortie / weather / light (menu & briefing) |
| N | Next dispatch shift (briefing) |
| H, U | Upgrade system / fit tier (briefing) |
| P / M / Enter / Esc | Pause / mute / start / menu |

## Run & verify

```sh
node serve.ts            # play at http://localhost:8080
node verify_flight_engine.mjs   # deterministic headless verification
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build dossier
```

Verification (fixed seed, byte-identical across runs) proves: 24/24 sorties
reachable on the latch graph with fuel-bingo and landing feasibility, 8/8
weather cells measurably bend the physics, all 40 upgrade tracks improve
monotonically across tiers, 8 rivals + 14 ATC tracks simulate NaN-free,
16/16 contracts are gold-able, the 12-shift dispatch season swings front
wind by 9+ kt with x1.6 hazard pay, reputation unlocks all 12 shifts and
the 9-pilot league genuinely reshuffles, the full 12-lantern chain lights
in order inside bingo fuel with a measured corridor shear cut, front
snuffing several times faster than calm burn and exact ADF homing
geometry, and every subsystem (tether, aero, fuel, damage, cargo,
approach) has a measured delta assert.

## Layout

```
game/index.html                  canvas shell (1280x800)
game/src/main.js                 state, fixed-step sim, 5 modes, shot scenes
game/src/flight_physics_tether.js  latch, centripetal G, surge, wake ring
game/src/aero_trim_stall.js        trim, flaps, gear, AOA stall envelope
game/src/fuel_reserve_burn.js      fuel flow, bingo, refuel
game/src/damage_failure_model.js   hull, cable fatigue, subsystems
game/src/atc_traffic_corridors.js  14 ATC tracks, ticker, ADF beacon
game/src/cargo_pendulum_mass.js    pendulum load, CG, drop point
game/src/approach_landing_physics.js deck motion, ILS, wire, checklists
game/src/aircraft_fleet_8.js       8 airframes x 40 upgrade tracks
game/src/sorties_biomes_24.js      24 sorties, 8 biomes, latch graph
game/src/weather_cells_8.js        8 weather cells, light phases
game/src/rival_pilots_ai_8.js      8 rival whip policies
game/src/contracts_modes_16x5.js   5 modes, 16 contracts
game/src/harbour_dispatch_season_12.js 12 shifts, moving front, rep, league
game/src/lantern_chain_navigation.js 12 lanterns, corridor shelter, snuffing
game/src/cockpit_avionics_hud.js   horizon/AOA/tapes/radar/ILS/screens
game/src/world_terrain_weather_3d.js deterministic Canvas2D 3D renderer
game/src/input.js, audio.js        keyboard/mouse, procedural WebAudio
verify_flight_engine.mjs           headless solver + delta asserts
main.ts, serve.ts, shots.json      make.fun entry, local server, shot list
vendor/makefun-game.ts             make.fun kit library (MIT, unchanged)
screenshots/                       4 renders of the game's own code
```

Original code, art and names. `vendor/makefun-game.ts` and `LICENSE` come
from the make.fun starter kit (MIT). No network requests; plays offline
from its own files in a desktop browser.
