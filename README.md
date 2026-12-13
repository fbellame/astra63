# Astro Lander

Pilot a lunar module through ten missions and thirteen landings, from the Sea of Tranquility to a moving pad in a meteor storm. Campaign and Practice run in the browser. The lander, terrain, sky, effects, interface artwork and audio are generated locally.

## Start

From the project directory, run the following command and open [the local game](http://127.0.0.1:8063/).

```sh
python3 -m http.server 8063 --bind 127.0.0.1
```

Alternatively, run `npx serve .` and open the address it prints. Use an up-to-date WebGL 2 browser with internet access for the pinned Three.js module and its geometry utility from jsDelivr. No build step is required. A direct file URL will usually block ES module imports.

Use the same browser, hostname and port to retain local progress. Audio starts on the first interaction. Lower the graphics quality in Settings for slower GPUs.

## First flight

Choose **Start Campaign**, then **Launch**. The first mission starts over the center of a large pad. Let gravity take over. When HOLD THRUST appears, hold Space until the cue clears. Release, then use short taps to keep the vertical speed between −2 and 0 m/s.

In later missions, tilt toward the active pad and thrust to translate. Counter-tilt and burn to cancel drift. Return upright before touchdown. The radar arrow points to the selected pad, the distance is horizontal and the colored line shows velocity relative to the moving pad. In zero gravity, thrusting past a stop sends you back up.

| Action | Keyboard or mouse | Standard gamepad |
| --- | --- | --- |
| Main engine | Space or W | Right trigger (analog) or A |
| Tilt forward / back | ↑ / ↓ or Z / S | Left stick vertically |
| Tilt left / right | ← / → or Q / D or A / D | Left stick horizontally |
| Yaw left / right | J / L | Right stick horizontally |
| Choose Chase, Cockpit or Orbit | Tap the camera bar or press 1, 2 or 3. C cycles views. | Y |
| Zoom Chase or Orbit | Wheel or − / + buttons or keys | LB / RB |
| Rotate Orbit | Drag with mouse or finger | |
| Pause or resume | P or Escape | Start |
| Restart | R | X |
| Toggle sound | M | |
| Navigate and select | Arrows, Enter, Escape | D-pad, A, B |

Enable **Use W for forward tilt** in Settings to use WASD and Space. Touch devices show attitude and thrust buttons. Stability assist levels the lander and counters drift when you release the attitude controls. It still needs thrust to change your direction of travel.

## Landing and progression

**Watch the pad.** Two gauges follow the target. On the left, the arrow shows descent or climb. On the right, the arrow shows the direction of sideways drift relative to the pad in your current view. Tilt against that arrow and thrust to brake. Each white marker moves from green through orange to red as speed increases.

The pad rings and center label show what would happen at your **current** speeds, tilt and alignment. They are not a forecast of your remaining descent.

- **Green · SAFE** — all four feet are over the pad and the readings are within clean limits.
- **Orange · DAMAGE** — a touchdown on the pad damages the gear and costs 300 points.
- **Red · CRASH** — beyond a gear limit, the landing fails. **EXPLOSION** flashes when the impact would destroy the module.
- **Blue · OFF PAD** — speeds and tilt are good but at least one foot is outside the pad.

| Mode | Clean descent / drift / tilt | Gear limits |
| --- | --- | --- |
| Practice | Below 4 m/s, 2.5 m/s, 18° | Up to 7.5 m/s, 5 m/s, 32° |
| Campaign | Below 2 m/s, 1 m/s, 10° | Up to 3.25 m/s, 1.75 m/s, 16° |

On Europa, clean and maximum drift are 1.25 and 2.5 m/s in Practice, 0.35 and 0.6125 m/s in Campaign. A failed landing can leave the hull intact. Only severe impacts destroy the module. The game weighs speed into the surface more than sideways motion, accounts for the angle of the lander, and uses the relative motion of moving obstacles. Practice has a higher destruction threshold.

- The third-person Chase view starts farther back. Use the minus button to pull back more. Camera distance carries over between attempts in the current session. Using zoom from Cockpit switches to Chase.
- Crystals have a rotating green halo. Fly within 4.25 m in Practice or 3.5 m in Campaign to collect one.
- Campaign starts with three lives. A crash or manual restart costs one life and resets the combo. Every 25,000 cumulative points earns another life. A successful mission unlocks the next Practice mission. In Rescue Mission, collect the three astronauts in order and return to base on one fuel supply. The four scores are banked together.
- Practice retries are unlimited. The mission selector shows the best local mission scores and medals. Only finished campaign runs qualify for the separate top ten.

## Scoring

```text
subtotal = 1,000 + precision + softness + fuel + time + crystals
score = round((subtotal × pad × combo − damage) × assist)
```

Precision starts at 500 and falls linearly to zero at the pad radius. Softness starts at 500 and falls to zero at 2 m/s. Fuel awards 2 points per remaining unit. Time starts at 500, reaches 250 at par and zero at twice par. Green crystals give 200 points and up to 8 fuel each. Bonuses are rounded separately.

Pads pay ×1, ×2, ×3 or ×5. An undamaged landing with more than 90% precision and less than 0.5 m/s vertical speed earns S and raises the **next** combo from ×1 to ×1.25, ×1.5 and finally ×2. Ordinary touchdowns preserve the combo. A, B and C depend on precision plus softness after the damage penalty, with thresholds of 700 and 450. Damage costs 300 points. Using stability assist at any point during a mission applies a factor of 0.8. Medal thresholds are defined per mission.

## Add a mission

Append a configuration to the array in `levels.js`. Copy an existing mission with a similar environment. The following example uses the existing lunar terrain generator.

```js
{
  name: 'Highlands', body: 'Moon', g: 1.62, power: 6,
  spawn: [0, 24, 2, -1], pads: [[0, 0, 7, 2]],
  fuel: 90, rough: 0.8, par: 24, medals: [2000, 3400, 4400],
  brief: 'Set down on the ridge.',
  colors: [0x93939a, 0x01050e, 0x364863, 0xffefd8, 0x98baff],
  planet: 'earth'
}
```

World units are meters and seconds. Y points up. Spawn fields are X, initial foot height above the reference plane, Z and vertical velocity. Each pad contains X, Z, radius and multiplier. Colors control ground, sky, fog, directional light and ambient light. Keep engine acceleration above gravity. Existing options include drag, wind, craters, motion radius and rate, canyon, ice, rock, lava, dark, rescue, station and storm. Moving pads currently orbit the origin. Rescue uses four pads.

A lava mission also takes `volcanoes` as `[x, z]` cones, `vents` as `[x, z]` gas plumes and `gems` as `[x, z, height]` crystals. Each volcano throws three bombs per eruption into lava pools beside it. Bombs and lava stay at least 16 m from the pad. Plume lift fades with distance and height and never exceeds gravity. The drawn column matches the lift radius.

`main.js` handles input, states and the fixed-step accumulator. Physics runs at 120 Hz in `physics.js` and `terrain.js`. Rendering uses `view.js`, `sky.js`, `ground.js`, `lava.js`, `lander.js` and `fx.js`. Add a new mechanic to the simulation and its visible counterpart to the scene. Check all four feet, the fuel budget and hazards on a full run.

## Connect a leaderboard service

Replace the exported `board` instance in `leaderboard.js` with an object implementing the asynchronous provider interface.

- `getTop(n = 10)` returns up to n validated entries, highest score first and earliest date first on ties.
- `submit(entry)` persists a validated entry and returns it with its final date. Each entry contains `{name, score, level, perfect, date}`. Dates are Unix milliseconds and levels are one-based. Rank follows array order.
- Validate and normalize data on the server too. Pilot names accept 3–12 uppercase letters, digits, spaces, underscores or hyphens. Keep privileged credentials on the server. Local validation cannot prevent fabricated scores.

The current provider uses localStorage. Settings, unlocked missions and mission records have separate keys. To enter a name with the controller, press right to add a letter, up or down to change it, left to delete and A to submit.

## Regression checks

Use Node.js 22.12+ for the optional tests. Gameplay itself requires no Node installation.

```sh
node tests/rules.mjs
node tests/flights.mjs
```

The first checks touchdown boundaries, relative velocity, damage, scoring, medals, extra lives, sanitization and the top-ten cutoff. It also checks that Io's lava, bombs and plume lift stay clear of the pad and the spawn column. The second flies each mission through the fixed-step simulation using bounded stick and throttle inputs at 10 Hz. It checks that all missions can finish and prints time, fuel, position, descent, tilt, relative drift and distance from center. Pass a JSON output path as the first argument to save the controller inputs.

## Acceptance run

The reference flight used simulated controller inputs in Chrome. It cleared all 13 landings and opened the victory name entry screen with 63,764 points. Keyboard and simulated gamepad name entry both persisted across reloads. No physical controller was tested.

In the initial performance check, the tutorial ran without reported JavaScript errors in Chrome, Firefox and Safari on the test Mac. At Medium, observed tutorial frame rates were about 60 FPS in Chrome, 118 FPS in Firefox and 30 FPS in Safari. Safari fell short of the 60 FPS target. These measurements cover the tutorial on this machine, not a guarantee across all levels or hardware.
