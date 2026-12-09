# Dead Mileage

Drive a battered pickup 5 km through an industrial evacuation zone. Run down zombies for scrap, choose perks, and upgrade the truck at service stations or in the garage. Empty fuel triggers an emergency run to a service bay; reaching the evacuation gate under your own control wins the campaign.

This submission follows `PLAN.md` only, as requested. It is an isometric 3D game, not the 2D side-view, fuel-limited game specified in `TT.pdf`.

## Run locally

Install Node.js and pnpm first. Development used Node.js 26.13.0 and pnpm 10.30.0; other versions have not been verified. From the extracted project directory:

```sh
pnpm install --frozen-lockfile && pnpm dev
```

Open `http://localhost:5173`. To access the game from a phone on the same local network, start Vite with `pnpm dev --host` and use the computer's local address. No account, server data or credentials are required. The game requires WebGL in a current browser.

## Controls

| Action | Desktop | Phone |
| --- | --- | --- |
| Accelerate | W or Up | Accelerator |
| Brake, then reverse | S or Down | Brake |
| Steer | A/D or Left/Right | Left joystick |
| Handbrake | Space | Handbrake |
| Enter nearby station | E | Station action |
| Pause | Escape | Pause button |
| Recover when stranded | R | Recovery action |

## Try a run and an upgrade

1. Start in the garage, launch an expedition, and follow the road. Accelerate before hitting Walkers and collect canisters or toolboxes as needed.
2. Enter a nearby service station, or let the tank empty to trigger automatic arrival. Pick a perk, then depart to resume driving at the next threat level.
3. Earn 100 scrap (20 base Walkers before bonuses). At a station or in the garage, buy the first Fuel Tank upgrade. Its capacity should change from 100 to 115. Reload to check the level persists and start again to check the capacity.
4. Reach the evacuation gate under player control, or lose all durability to see the defeat screen. Perks are temporary; scrap and purchased parts persist in the current browser. Clearing site data removes local progress.

## Project map

- `src/game/core`, `vehicle`, `world`, and `enemies`: fixed-step simulation, driving, route generation and encounters.
- `src/game/progression`, `persistence`, and `src/config`: parts, perks, difficulty and browser save.
- `src/game/rendering` and `audio`: Three.js scene and optional sound.
- `src/ui`, `src/game/input`, and `src/main.tsx`: interface, controls and application wiring.
- `PLAN.md`, `TT.pdf`, `docs/`, `PROMPTS.md` and `WORKLOG.md`: design, original brief and delivery records.

## Checks

`pnpm test` passed 17 simulation tests and `pnpm build` passed the type check and production bundle. The same checks passed after a clean extraction. A headless Chromium smoke check covered desktop driving and pause, a test-funded tank purchase and reload, and emulated simultaneous touch controls. It did not cover earning the upgrade through play, a full victory run, real phone performance or audio output. See `WORKLOG.md` for results and review notes.

## Known limitations

- Route progress follows sampled centerline distance rather than an exact geometric projection. The terrain is deterministic, but the road has simpler curves and obstacle placement than the full design.
- The truck uses arcade physics without rollover simulation; recovery repositions it. Enemy pooling, dynamic pickup balancing, and measured device performance are not implemented.
- Fog markers can still be occluded by scenery. The renderer updates static instance transforms each frame. The production bundle emits a size warning.
- The plan's proposed balance, all perk combinations, a full campaign victory, and actual phone hardware need playtesting. Browser storage must be available to retain progress.
