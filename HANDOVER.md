# Astro Lander handover · 2026-12-13

## Start here

The game is playable. The latest request was to rework mission 6, Volcanoes of Io. Farid found it unclear and far too hard. The lava was hard to read in 3D and landing felt impossible. The rework is merged into `main`. Farid played it, reported a flickering approach guide, and confirmed the fix. No further feature request is pending.

Keep the game, documentation and replies in English, even when Farid writes in French. Read [README.md](README.md) for controls, scoring and extension points. [The original French brief](prompt-lunar-lander-3d.md) describes the baseline. The later playtest decisions below supersede its stricter landing rules.

The directory is a Git repository. Its remote `origin` is the public GitHub repository `fbellame/astra63`. Commits use the GitHub noreply address set in this repository's Git config, which keeps the personal email out of the public history. Keep that setting. `main` includes the Io rework and the guide fix. The tag `baseline` marks the untouched build from the previous handover. Run `git checkout baseline` to inspect it, or `git reset --hard baseline` on a branch to go back. The packaged build is [output/Astro-Lander.zip](output/Astro-Lander.zip).

## Run locally

```sh
cd /Users/farid/projects/astra63
curl -sI http://127.0.0.1:8063/
# If the server is down, run this in a separate terminal
python3 -m http.server 8063 --bind 127.0.0.1
```

[Open the game](http://127.0.0.1:8063/). The server returned HTTP 200 at handover. Recheck it in a new session. Keep this exact origin to retain localStorage progress, settings and scores. Use an isolated browser profile for testing. The app uses native ES modules, procedural art and Web Audio. Only Three.js and its geometry helper load from the CDN. No build or install is required.

## Decisions to preserve

- Practice felt too unforgiving. Standard clean limits are below 4 m/s vertical, 2.5 m/s lateral and 18° tilt. Gear absorbs up to 7.5 m/s, 5 m/s and 32° with a 300-point penalty. Campaign retains stricter limits. Europa has separate lateral limits. All four feet must fit.
- A failed attempt can leave the hull intact. Impact severity depends on relative velocity, surface normal and tilt. Damage bends a leg and causes skidding and sparks. Destructive impacts add directed debris, fire, smoke, light, shake and audio.
- Crystals are larger with halos. Collection radii are 4.25 m in Practice and 3.5 m in Campaign.
- Chase starts farther back. Keep visible camera and zoom buttons, wheel zoom, 1/2/3 shortcuts and draggable Orbit. C still cycles views.
- Farid focuses on the pad during approach. Keep both speed gauges close to it and the center clear. Descent or climb is on the left. Drift relative to the pad is on the right, with a camera-relative direction arrow. The pad rings, lamps, radar and status badge change together. Green means SAFE, orange DAMAGE, red CRASH or flashing EXPLOSION. Blue means OFF PAD when speed and tilt are safe but foot placement is not. The readings describe instantaneous conditions, not a predicted trajectory.
- Io was failing for avoidable reasons. One bomb arced through the spawn column every 5.9 s, so a vertical first descent was hit about half the time. Bombs were unlit orange shapes over orange ground and looked like lava puddles. A thermal under the spawn lifted harder than gravity. Keep these fixes:
  - Three visible volcanoes throw bombs in salvos with a crater flare first. Every arc and pool stays at least 16 m from the pad, so the direct approach is always safe.
  - Bombs are shaded dark rock with glowing seams, a trail, a ground shadow and a shrinking warning ring at the landing point. The radar shows bombs, rings, volcanoes and plumes. The HUD warns within 9 m. Lava and bomb crashes have their own messages.
  - The ground is dark basalt with sulfur fields, so the animated lava is the brightest surface. Lava flows only around volcanoes and in rivers, never near the pad.
  - Blue gas plumes replace the orange thermals. Lift fades smoothly, stays below gravity and matches the drawn column. One crystal rides each plume. The second sits near a volcano but outside every arc.
  - The pad radius is 6.2 m, up from 5.6. Fuel is 78, up from 69. Jupiter is in the sky.

Visual references from Chrome — [safe](output/approach/safe.png), [damage](output/approach/damage.png), [explosion](output/approach/explosion.png).

## Code map

- `main.js` owns game states, input, 120 Hz accumulator, campaign progression and impact settling. `terrain.js` updates the world and chooses the active target. `levels.js` holds all ten mission configurations.
- `physics.js` shares `landingLimits`, `axisBand`, `padAssessment` and `impactLoad` between feedback and contact. Keep one source of truth for thresholds. `hud.js` updates `w.approach` before rendering. `ground.js` consumes it for pad lights. After rendering, `positionApproach` uses `view.js` camera projection. Preserve this ordering.
- `lava.js` draws Io's ground colors, lava, volcanoes, bombs and plumes. `terrain.js` owns their simulation: `landingPools`, `eruptions`, `bombAt` and `plumeLift`.
- `style.css` and `ui.js` own layout and menus. `lander.js`, `sky.js`, `fx.js`, `impact.js` and `audio.js` own the model, environment and effects. `score.js` and `leaderboard.js` handle scoring and the local top ten.

## Verification and remaining gaps

```sh
node tests/rules.mjs
node tests/flights.mjs
```

Both passed again at handover. The rules suite checks 432 combinations of speed and tilt against actual contact outcomes. It also checks Io's bomb-free zone, lava placement, plume lift and the lava crash message. The flight suite uses simulated inputs for all 13 touchdowns across ten missions, including four consecutive rescue landings. Pass a JSON path to the flight script to export the input sequence.

The latest Chrome campaign replay reached victory with 63,764 points. That replay predates the Io rework. Since then, a headless Chromium pilot that reads only the HUD has landed Io in Practice for 7,065 points and gold. With the risky crystal it scored 6,801 and gold. A flight into a fall zone showed the warning and ended with "Hit by a lava bomb". In 504 simulated approach variants, Io went from 56% to 100% clean landings in both modes. The other missions' flight results are unchanged. The first Io commit broke the guide on the nine other missions. It passed `undefined` to `classList.toggle('burn', …)`, which flips the class every frame, so the guide changed width and jumped about 60 times a second. In a WebKit check of every mission, the burn class and guide width now change only when the advice does, as in the baseline. Keep that argument boolean. Browser checks covered the three cameras, moving targets, a phone-sized viewport and simulated touch. The browser harnesses were temporary. Only the Node tests are in the project.

One known issue predates the rework. The readings are instantaneous, so a speed or tilt that hovers on a limit flips the badge, gauge colors and pad lights between bands several times a second. A pilot descending at exactly 2 m/s, Campaign's clean vertical limit, on mission 1 changed the badge 91 times in about 10 s, before and after the rework. Farid has not chosen a fix. A fix was written and tested, then left out. Its patch lived only in a temporary folder, so rebuild it from this description:

- Add `STEADY = 0.4` and `steadyCue(world, cue)` to `physics.js`. For the vertical, horizontal and tilt bands, and for the off-pad and explosive flags, it stores in `world.seen` the last `world.time` at which each value appeared. It returns the worst value seen in the last 0.4 s, with `band` as the maximum of the three axes. A worse reading therefore shows at once, and a better one only after it holds for 0.4 s.
- In `hud.js`, `approach()` sets `w.approach = steadyCue(w, padAssessment(w, p))`. The badge, advice, gauge colors, radar and pad lights then all read the steady cue. `readSpeed()` places the gauge marker from the exact `axisBand(value, limits)` and takes only the color from the steady band. Touchdown does not use the cue, so landing outcomes do not change.
- In `tests/rules.mjs`, wobble Io's tilt between 9° and 11° every 50 ms around the 10° Campaign limit. The raw band should flip more than 30 times while the shown band stays DAMAGE. After one more 11° reading, the shown band should clear 0.4 s later, and a 17° tilt should show CRASH at once.

That delay would bend the decision that readings are instantaneous, so ask Farid before applying it.

The initial Medium tutorial benchmark reached about 60 FPS in Chrome, 118 in Firefox and 30 in Safari. Safari missed the target. Those figures predate the new HUD. A physical controller and a real phone remain unverified. If optimizing, measure the current build first.

After source changes, rerun both suites and check live approaches in the browser. Verify the gauges stay clear of the ship, radar and touch controls, especially at high zoom or in Orbit. Refresh the package when delivering a changed build.

```sh
zip -q output/Astro-Lander.zip index.html style.css *.js README.md tests/*.mjs
unzip -t output/Astro-Lander.zip
```
