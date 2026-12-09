# Dead Mileage

**Game design and implementation plan · Dreams · Variant 2**

Drive a battered pickup truck 5,000 meters through an industrial evacuation zone. Fuel buys time on the road. Zombies earn scrap for permanent upgrades. Every stop makes the next stretch more dangerous.

**Design status.** This is a proposed design. All balance values and performance targets require playtesting.

## Contents

1. [Scope and assignment](#scope-and-assignment)
2. [The run](#the-run)
3. [Visual direction](#visual-direction)
4. [Driving and camera](#driving-and-camera)
5. [Procedural route](#procedural-route)
6. [Zombies and collisions](#zombies-and-collisions)
7. [Fuel and checkpoints](#fuel-and-checkpoints)
8. [Passive perks](#passive-perks)
9. [Permanent upgrades](#permanent-upgrades)
10. [Difficulty](#difficulty)
11. [Interface](#interface)
12. [Technical architecture](#technical-architecture)
13. [Four-hour build schedule](#four-hour-build-schedule)
14. [Verification and delivery](#verification-and-delivery)
15. [References](#references)

## Scope and assignment

The Dreams brief requests a **2D [two-dimensional] side-view browser game** inspired by *Earn to Die*. The player must reach a finish line before running out of fuel, earn rewards and improve the car between attempts. One track and one upgrade suffice. Desktop and phone play are required.

**Dead Mileage** uses a fixed isometric camera in a **3D [three-dimensional] world**. Empty fuel triggers automatic checkpoint arrival. Both choices depart from the brief. If strict compliance is required, provide a separate side-view mode with movement constrained to a single plane, a finite course, and an attempt that ends on fuel depletion. Share vehicle stats, rewards and garage logic. A camera switch alone leaves the fuel rule unresolved.

The brief suggests one to two hours and sets a hard four-hour limit including tool waits, verification and packaging. Prioritize a complete playable attempt. The full design below exceeds the minimum submission scope.

## The run

1. Start in the garage. Spend saved scrap or leave with the standard pickup.
2. Follow the evacuation road. Leave the asphalt when a shortcut, pickup or safer path justifies losing grip.
3. Defeat zombies by driving through them or using automatic abilities. Earn scrap and experience for each kill.
4. Choose one of three cards when experience reaches the next level. Pause the simulation during selection.
5. Stop voluntarily at a marked station or let emergency power take over at zero fuel.
6. Refill, repair, choose a perk and buy permanent improvements. The threat level rises once on departure.
7. Reach the evacuation gate to win. Offer endless mode after victory. If durability reaches zero, show the result and return to the garage.

| Resource | Acquired through | Retained for |
|---|---|---|
| Fuel and repairs | Road pickups and checkpoint services | Immediate use, capped at vehicle capacity |
| Passive abilities | Checkpoints and experience levels | Current run |
| Scrap and purchased parts | Zombie kills and garage purchases | Across runs |

**Starting vehicle.** Begin with 100 durability, 100 fuel, no armor, no perks and zero scrap on a new save. Target a top speed of 90 kilometers per hour and 40 impact damage at cruising speed. At two fuel units per second, the first tank lasts 50 seconds of steady driving.

**Progress measurement.** Record the furthest distance reached along the road centerline. Reversing and circling cannot increase this record. Crossing the evacuation gate under player control ends the main run. Resolve destruction first, then a valid finish, then fuel depletion if several events happen together.

## Visual direction

Use *Lethal Company* as the atmosphere reference. Build original low-poly assets with angular silhouettes, visibly pixelated surfaces, hard shadows and distance fog. Use one directional light, muted ambient light and a low internal rendering resolution. Add subtle dithering and grain only after the road remains readable on a phone.

| Palette | Use |
|---|---|
| Charcoal `#181B19` and gray `#555B54` | Shadows, buildings and instrument panels |
| Military green `#626B4C` and rust `#93492D` | Terrain, metal and truck body |
| Orange `#FF7828` and red `#A32929` | Interactions and damage warnings |
| Dirty white `#D6D4BE` and green `#91C880` | Text and positive feedback |

Give every important object a silhouette. Fuel appears as a yellow canister, repairs as a green toolbox with a cross, and service stations as floodlit concrete bays. Keep their outlines visible through fog. Fade tall scenery between the camera and the truck.

Show permanent upgrades on the pickup through larger tires, extra body panels and external fuel containers. A translucent shield and distinct perk effects communicate the current build. Use engine pitch, tire noise, impact sounds and a low-fuel warning to convey changes without requiring the player to look away from the road.

## Driving and camera

Use [Bruno Simon’s portfolio](https://github.com/brunosimon/folio-2025) as the movement reference. Preserve momentum, gradual acceleration, responsive reversing, controlled drifting and visible body roll. Smooth steering input and reduce steering sensitivity at high speed. Model grip separately from forward speed so releasing the handbrake restores traction progressively.

| Action | Desktop | Phone |
|---|---|---|
| Accelerate | W or ↑ | Right accelerator or optional auto-accelerate |
| Brake, then reverse | S or ↓ | Hold brake |
| Steer | A and D or ← and → | Left virtual joystick |
| Handbrake | Space | Handbrake button |
| Enter a marked station | E | Context button |
| Pause | Escape | Pause button |
| Recover an overturned vehicle | R | Recovery button when stranded |

All abilities activate automatically. Support simultaneous steering and acceleration. Clear held controls on pause, focus loss and checkpoint arrival.

**Camera.** Use orthographic projection with 45° horizontal rotation and 35.26° elevation. Follow the vehicle with easing and velocity-based look-ahead. Keep the world orientation fixed when the truck turns. Widen the view slightly at speed. Provide reduced camera shake and ensure that zoom changes cannot reveal a station materializing.

## Procedural route

Generate a continuous road first, then terrain, obstacles, enemies and pickups. Use a seed and chunk coordinates so revisiting a section preserves its geometry. Store consumed pickups and cleared encounters separately to prevent duplicate rewards.

| Property | Starting configuration |
|---|---|
| Chunk size | 64 × 64 meters |
| Active region | 5 × 5 chunks, adjusted for camera coverage |
| Road width | 10–16 meters |
| Road shape | Connected curves with shared endpoints and tangents |
| Terrain | Continuous noise heightmap flattened toward the road |
| Collision validation | Keep a connected driving corridor wider than the truck |

Generate ahead of travel and recycle distant chunks. Reserve clear station sites just beyond camera coverage. Reject layouts with blocked turns, inaccessible pickups or insufficient braking distance. Fall back to a clear straight segment when placement retries fail.

| Route segment | Scenery | Driving challenge |
|---|---|---|
| 0–1,000 m | Industrial outskirts | Learn steering on wide roads |
| 1,000–2,000 m | Dead forest | Navigate trees and soft shoulders |
| 2,000–3,000 m | Abandoned town | Read intersections and parked wrecks |
| 3,000–4,000 m | Industrial complex | Pass container rows and barriers |
| 4,000–5,000 m | Evacuation zone | Navigate dense groups near the final gate |

Use shared geometry with different placement rules, fog and lighting for the first version. Asphalt provides full speed and grip. Gravel provides 90% speed and 85% grip, grass 80% and 75%, and mud 60% and 55%. Tires reduce these penalties.

## Zombies and collisions

| Type | Base health | Contact damage | Scrap | First stage | Behavior and visual cue |
|---|---:|---:|---:|---:|---|
| Walker | 30 | 3 | 5 | 0 | Thin, slow figures gather around stopped cars |
| Runner | 45 | 8 | 12 | 1 | Hunched figures with yellow markings telegraph a short dash across the route |
| Brute | 180 | 25 | 40 | 2 | Broad silhouettes occupy the lane and cause heavy slowdown |

Walkers reward driving through groups. Runners force steering corrections. Brutes create a choice between a costly impact and a detour. Spawn enemies outside the immediate view. Avoid placing unavoidable threats directly at a checkpoint exit.

Scale impact damage with relative speed and obstacle class. Small scenery slows the truck slightly, wrecks cause moderate damage and concrete causes heavy damage. Register one hit per impact. Require separation before the same stationary contact can deal impact damage again.

Resolve incoming damage in order. Check avoidance, apply armor, absorb with the shield, deduct remaining durability, then check Emergency Reserve. Award scrap and experience once per defeated zombie. Exclude excess damage from healing calculations and prevent recursive retaliation.

## Fuel and checkpoints

Steady cruising costs two fuel units per second. Acceleration and rough ground raise consumption. Idling consumes a small amount. Aim for 45–60 seconds between stops before pickups.

| Road pickup | Immediate effect |
|---|---|
| Fuel canister | Restore 20% of maximum fuel |
| Repair kit | Restore 20% of maximum durability |

Initially place one pickup every 150–250 meters. Make a few optional pickups visible off the road. Favor repairs at low durability and reduce fuel availability later in each stage. Cap extra fuel from pickups and perks together at 50% of tank capacity per stage as a first balancing test.

### Empty-tank sequence

1. On the first transition to zero fuel, disable player input and suspend new enemy spawns. Cancel pending voluntary station interactions.
2. Activate a single station at a reserved site beyond the visible camera boundary. Reuse an eligible upcoming station if one already exists.
3. Clear the approach. Protect the truck from damage and suspend combat rewards while the player lacks control.
4. Follow a short path to the bay under emergency power in approximately 3–5 seconds. If the truck is stuck, recover onto the nearest clear approach.
5. Open the station menu once. If the finish is too close to fit a station ahead, use a side bay and return the player before the finish gate. Automatic travel cannot win the run.

### Station services

Refill the tank, restore 20% of maximum durability for free and offer one of three perk cards. Allow a full repair for 75 scrap, one reroll for 50 scrap and permanent part purchases. Apply purchases immediately. Departing advances the threat level once, resets the stage fuel allowance and restores input. Voluntary stops use the same rules.

## Passive perks

The three intended builds are **Tank**, **Area damage** and **DPS [damage per second]**. Utility cards support every build. The design interprets “arial damage” as area damage. Each of the 20 cards has five levels. The numbers below are total values at the selected level.

### Tank · The Juggernaut

Drive through crowds and recover between impacts. High durability helps with contact, but the build has little reach.

| Passive effect | Level 1 | Level 2 | Level 3 | Level 4 | Level 5 |
|---|---:|---:|---:|---:|---:|
| Energy Shield · capacity, recharges after 5 seconds without damage | 15 | 25 | 40 | 60 | 85 |
| Vampiric Engine · actual damage restored as durability | 1% | 1.5% | 2% | 3% | 4% |
| Reactive Plating · chance to negate a hit | 5% | 10% | 15% | 20% | 25% |
| Kinetic Conversion · durability per 100 new meters | 1 | 2 | 3 | 4 | 6 |
| Retribution · share of incoming contact damage returned to zombie | 100% | 150% | 225% | 300% | 400% |

**Combination.** Energy Shield absorbs the first hit. Retribution punishes contact. Vampiric Engine recovers durability as the truck clears the group.

### Area damage · The Exterminator

Gather enemies into clusters, change direction and leave damaging ground behind. Isolated Brutes take longer to defeat.

| Passive effect | Level 1 | Level 2 | Level 3 | Level 4 | Level 5 |
|---|---:|---:|---:|---:|---:|
| Flamethrower · automatic forward effect, damage per second | 12 | 20 | 30 | 45 | 65 |
| Shockwave · radial damage every 5 seconds | 25 | 40 | 60 | 85 | 120 |
| Burning Trail · ground damage per second | 8 | 14 | 22 | 32 | 48 |
| Chain Lightning · maximum targets per activation | 2 | 3 | 4 | 6 | 8 |
| Volatile Infection · chance of a damaging burst on defeat | 10% | 15% | 20% | 30% | 45% |

**Combination.** Burning Trail weakens pursuing groups. Shockwave clears nearby enemies and Volatile Infection spreads damage through the crowd.

### Sustained damage · The Hunter

Maintain distance while automatic abilities focus on individual threats. Crowds approaching from multiple directions remain dangerous.

| Passive effect | Level 1 | Level 2 | Level 3 | Level 4 | Level 5 |
|---|---:|---:|---:|---:|---:|
| Machine Gun · automatic damage per second to nearest enemy | 15 | 25 | 38 | 55 | 80 |
| Hunter Drone · companion damage per second | 8 | 15 | 24 | 36 | 52 |
| Target Lock · maximum bonus against the same target | 20% | 35% | 50% | 75% | 100% |
| Critical System · chance to double damage | 5% | 10% | 15% | 25% | 35% |
| Execution Protocol · remaining health threshold for automatic defeat | 5% | 8% | 12% | 16% | 20% |

**Combination.** Machine Gun maintains damage on a nearby Brute. Target Lock rewards keeping it in range and Critical System increases the payoff.

### Utility · The Scavenger

| Passive effect | Level 1 | Level 2 | Level 3 | Level 4 | Level 5 |
|---|---:|---:|---:|---:|---:|
| Magnetic Collector · pickup radius in meters | 3 | 5 | 7 | 10 | 14 |
| Fuel Recycler · fuel units every 10 kills | 1 | 2 | 3 | 4 | 5 |
| Salvage Expert · bonus scrap from kills | 10% | 20% | 30% | 45% | 60% |
| Efficient Recovery · extra restoration from pickups | 15% | 30% | 45% | 60% | 80% |
| Emergency Reserve · durability restored on lethal damage once per stage | 10% | 15% | 20% | 30% | 40% |

### Card selection

Target 12–18 choices in a successful run. Grant one choice per checkpoint and additional choices from experience. Start playtesting with one experience point per Walker, two per Runner and five per Brute. Start the first threshold at 10 and add two for every subsequent level. Carry surplus experience forward. Tune thresholds using completed runs.

- Offer three distinct cards drawn without replacement. Each owned card offers only its next level.
- Give new cards weight 1 and owned cards weight 3. Multiply the most recently selected card by 1.5 and cards in the most heavily invested category by 1.25. Skip the category bonus on ties.
- Reserve one slot for an eligible owned upgrade when available. Choose the other two from all remaining eligible cards using the same weights.
- Exclude level-five cards. If fewer than three remain, offer the available cards. Award scrap if none remain.
- Road canisters and toolboxes apply immediate effects. Selecting a perk card is what increases its future weight.

For example, after choosing Energy Shield as the first perk, its next level has weight 5.625. It is also the only eligible owned upgrade, so the reserved slot guarantees it appears at the next choice. Once several cards are owned, they compete for that slot.

## Permanent upgrades

Scrap belongs to the player across runs. Allow purchases at a station or in the garage after defeat. Each part supports five levels.

| Part | Effect per level | First cost |
|---|---|---:|
| Reinforced chassis | +20 maximum durability | 100 |
| Armor plating | +5 percentage points of damage reduction | 150 |
| Fuel tank | +15 maximum fuel units | 100 |
| Engine | +8% of base acceleration and top speed | 120 |
| Tires | Reduce terrain grip and speed penalties by 10% of their original value | 80 |
| Suspension | Reduce impact slowdown by 10% of its original value | 100 |
| Reinforced bumper | +20% of base collision damage dealt | 120 |
| Fuel efficiency | Reduce base fuel consumption by 5% | 150 |

The price for level *n* is `round(baseCost × 1.6^(n − 1))`. A part starting at 100 costs 100, 160, 256, 410 and 655 scrap. Show the next price and resulting stat before confirmation. Reject purchases with insufficient scrap or a maxed part. A larger tank leaves the station full.

Store the scrap balance, purchased levels, furthest distance, lifetime kills, completed runs, endless unlock and preferences in a versioned browser save. Clear temporary perks on a new run. Explain that clearing browser data removes local progress.

## Difficulty

Advance once when leaving each checkpoint. Apply the multiplier to base enemy health and round once. Increase obstacle density gradually while preserving the guaranteed lane.

| Stage | Health multiplier | Active population target | Walker | Runner | Brute |
|---|---:|---:|---:|---:|---:|
| 0 | 1.00 | 20 | 100% | 0% | 0% |
| 1 | 1.15 | 30 | 85% | 15% | 0% |
| 2 | 1.32 | 40 | 70% | 25% | 5% |
| 3 | 1.52 | 55 | 60% | 30% | 10% |
| 4 | 1.75 | 70 | 50% | 35% | 15% |
| 5 | 2.01 | 85 | 45% | 35% | 20% |
| 6 onward | 1.15 raised to the stage number | 100 initially | 40% | 35% | 25% |

Use these proportions for new spawns. Returning to earlier terrain never lowers the stage. Track whether upgraded vehicles skip later enemy types by traveling further per tank. If that happens frequently, adjust voluntary station incentives or route length.

## Interface

- **Garage.** Show the truck, scrap balance, upgrade comparisons, start button, records, settings and a confirmed progress reset.
- **Driving.** Put fuel, durability and shield at the upper left, route progress at the center, and scrap, kills and threat at the upper right. Use the lower edge for perk levels, experience and speed. Reserve thumb space on phones.
- **Card selection.** Display category, name, five level markers, effect and the exact change. For example, Energy Shield goes from 25 to 40 capacity at level three.
- **Station.** Show free services already applied, the card choice, repair cost, shop and next threat level. Require a deliberate departure action.
- **Results.** Show distance, kills by type, scrap earned, damage dealt and received, highest stage, perks and personal records. Provide restart and garage actions.

## Technical architecture

Build a client-only application with TypeScript, Vite and pnpm [performant Node Package Manager]. Use Three.js for rendering. Begin with a fixed-step arcade controller and simple collision shapes. Add Rapier if the time budget allows more detailed vehicle physics. Use React and Zustand for menus and interface snapshots, keeping per-frame simulation data outside React.

| Module | Responsibility |
|---|---|
| `src/game/core/` | Game loop, time, state transitions and event dispatch |
| `src/game/vehicle/` | Steering, traction, collisions, energy and effective stats |
| `src/game/world/` | Seeded road, terrain, chunk recycling and station placement |
| `src/game/enemies/` | Enemy behavior, population limits and spawn selection |
| `src/game/progression/` | Card draws, experience, scrap, parts and threat level |
| `src/game/rendering/` | Camera, lighting, scene objects and visual effects |
| `src/game/input/` and `src/game/audio/` | Keyboard, touch and sound feedback |
| `src/game/persistence/` | Save validation, version migration and browser storage |
| `src/config/` | Tables for parts, perks, zombies and difficulty |
| `src/ui/` | Menus, driving instruments, station and results |
| `tests/` | Simulation tests and browser scenarios |

**State transitions.** Driving can enter pause, perk selection, automatic travel, defeat or victory. Pause and perk selection return to driving. Automatic travel enters the station once. Departure resumes driving. Defeat and victory both allow a return to the garage. Endless mode continues from victory with the current build.

**Implementation rules.** Keep permanent player data separate from run state. Recompute effective stats from base values and levels to prevent duplicate bonuses. Use separate seeded random streams for terrain, encounters and card selection. A reroll must never change the road.

**Performance targets.** Aim for 60 frames per second on desktop and at least 30 on phones. Use a 60-step-per-second simulation, instanced scenery, pooled enemies and spatial queries. Reduce shadow quality, rendering resolution and distant animation frequency first. Measure performance on actual hardware before claiming results.

## Four-hour build schedule

Time runs from the beginning of assignment work through the final archive. Include planning, tool waits and verification. Keep prompt records and work notes throughout. If time has already elapsed, reduce scope accordingly.

| Elapsed minutes | Work | Exit condition |
|---|---|---|
| 0–35 | Set up the project, vehicle, camera and keyboard and touch input | The truck steers, brakes and reverses on both input paths |
| 35–65 | Add a finite route, obstacles, collision handling and finish gate | A player can complete a basic route |
| 65–100 | Add fuel, durability, Walkers, scrap, defeat, restart and one saved upgrade | A failed attempt funds a visibly improved retry |
| 100–145 | Add checkpoints, automatic arrival, escalating enemies and a starter card per build | A station visit changes the next stretch |
| 145–185 | Expand procedural scenery, card pool, pickups, interface and visual style | The run is understandable without developer tools |
| 185–240 | Freeze features, test, fix blockers, document and package | A clean extraction launches with one command |

**Cut order.** Defer advanced suspension, endless mode, extra biomes, cosmetic attachments, post-processing and the remaining cards first. Preserve a usable phone layout, an attainable finish, a saved upgrade and time for documentation. For a strict submission, prioritize the side-view fuel-limited mode before the isometric extension.

## Verification and delivery

### Acceptance checks

- [ ] Drive on desktop and phone. Combine acceleration with steering, release inputs and switch focus without stuck controls.
- [ ] Compare two runs with the same seed. Check road seams, traversability and pickup placement.
- [ ] Hold the truck against a wall. Verify a single impact cannot drain durability every frame.
- [ ] Defeat 20 base Walkers with no bonuses. Confirm 100 scrap, buy the first tank upgrade and verify 115 capacity after reload.
- [ ] Run out of fuel near a bend, off-road and near the finish. Confirm one unseen station, protected travel, one perk selection and one stage increase.
- [ ] Verify Runners appear after the first stop and Brutes after the second. Check that the player cannot gain rewards during automatic travel.
- [ ] Check that card draws contain no duplicates or maxed cards. Test the final eligible card and the fully maxed pool.
- [ ] Destroy the truck. Confirm perks reset, scrap persists and the garage opens. Reach the gate in a separate run and verify victory.
- [ ] For the brief’s side-view mode, verify that empty fuel ends the attempt and a purchased upgrade affects the next attempt.
- [ ] Extract the archive in a clean directory, run the documented command and repeat the basic run and upgrade scenario.

### Submission package

Provide one ZIP archive with source, assets, configuration, lockfile, tests and documentation. Exclude installed dependencies, build output, caches, temporary files, local saves and personal settings.

Proposed launch command after installing Node.js and pnpm, with compatible versions recorded in the project documentation.

```sh
pnpm install --frozen-lockfile && pnpm dev
```

| File or directory | Required content |
|---|---|
| `README.md` | Prerequisites, launch command, local address, code map, controls, run and upgrade walkthrough, test commands, actual results and limitations |
| `PROMPTS.md` | Every artificial intelligence prompt in order, preserving wording and line breaks, including retries, timestamps, tool, model, session and referenced files |
| `WORKLOG.md` | Actual start, end, phases, elapsed time, run links, delegated and manual work, fixes, models, effort, access method, available token counts and costs with sources |
| `logs/` | Available timestamped session exports, including any delegated sessions |
| `docs/` | Relevant rules, instructions, skills, agent definitions and MCP [Model Context Protocol] services, settings and purposes actually used |

Document unavailable exports, metrics and settings explicitly. Record any parallel work and the role of each agent used. Explain secret handling. Use test data and replace each real key, token or personal detail with a visible redaction marker while preserving surrounding prompt text. At the deadline, package the current version and identify unfinished work.

## References

- *Dreams AI [Artificial Intelligence] Engineer Test*, Variant 2, pages 1–2, supplied as `dreams-ai-engineer-test (1).pdf`. Source for the assignment scope, time limit and submission requirements.
- [Bruno Simon · folio-2025](https://github.com/brunosimon/folio-2025) · movement and control reference. See [Player.js](https://github.com/brunosimon/folio-2025/blob/main/sources/Game/Player.js) for keyboard and touch input, [PhysicsVehicle.js](https://github.com/brunosimon/folio-2025/blob/main/sources/Game/Physics/PhysicsVehicle.js) for vehicle steering and [Game.js](https://github.com/brunosimon/folio-2025/blob/main/sources/Game/Game.js) for system composition.
- [Lethal Company](https://store.steampowered.com/app/1966720/Lethal_Company/) · industrial horror visual reference.
- *Earn to Die* · finite driving attempts and garage progression. *Vampire Survivors* · automatic abilities and card selection.
