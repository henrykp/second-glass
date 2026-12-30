# Functions, code structure and tests

The [GitHub issues](https://github.com/henrykp/second-glass/issues) show the current status of the work. Refer to [issues.md](issues.md).

## Summary
- Stages 1–4 are complete: physics and court, the first five drills, theory with quizzes, final check and publication.
- The owner did not give feedback on most of the later changes. Refer to [requirements.md](requirements.md).
- **Earlier versions** are in `drafts/` on the computer of the owner. They are not in git. The owner must agree before you delete them. New changes do not need such copies.
- **Back glass drill** (`BACKS` in `drills.js`). It has a normal ball and a ball that bounces close to the glass. It also has a high ball for the bajada and a fast ball for the contrapared. The contrapared has no target step. Refer to [the issue](https://github.com/henrykp/second-glass/issues/27).
- **Long rally** (`js/long.js`). It starts with a serve. Then the opponents answer each hit of the user's pair, up to five hits. The strength of the opponents is `cfg.foe`. A set has three rallies (`set` in `DRILLS`). Refer to "Long rally" below and to [the issue](https://github.com/henrykp/second-glass/issues/55).
- **Serve spin** (`SPINS` in `drills.js`): almost none, slice, heavy slice, heavy sidespin and topspin. The drill screen has the selection (`cfg.spin`). The swing of the server shows the spin (`cut` and `wipe` in `figures.js`). The review explains it (`spinNote` in `coach.js`).
- **Markers.** The numbers are on their points. The "me" marker is a transparent circle. If a number covers the letter, the letter moves (`letter` in `js/map.js`). In the view from behind, your player is translucent during the position decision (`Rig.ghost`).
- **Locations:** club, beach, rooftop and mountains, by day and by night. Use the `#place` button, the settings or the N key. On phones there is no button. The fields are `cfg.place` and `cfg.night`.
- **Graphics:** the settings have the levels Basic, Balanced, High and Ultra, and a switch for each effect. Balanced is the default. The field is `cfg.gfx`. Balanced and High use physical light. Refer to [graphics.md](graphics.md). Basic has no effects. Its picture is the same as before, but the floodlight panels now point at the court.
- **Languages:** English (the default), Spanish and Russian. The button with the globe is in the left menu.
- **Levels** (`js/levels.js`). A level is a hint about the ball and a tempo. The fields are `cfg.level` and, for the custom level, `cfg.own`. The levels are on the map, in the settings, in the drill list and in the `#level` menu. The L key selects the next level.

| Level | Hint | Tempo |
|---|---|---|
| Easy | Full path | With pauses |
| Medium | Direction | With pauses |
| Hard | No hints | With pauses |
| Extra hard | No hints | Slow motion |
| Realistic | No hints | Real time |
| Custom | The user selects it | The user selects it |

- **Hints about the ball.** "Full path" shows the flight line. "Direction" shows an arrow on the court and on the diagram. The two hints also show the speed and the spin in a label (`#ball`) and an arc that turns with the ball (`World.setHint`). Without the flight line, a tail shows the last 0.3 seconds of the flight (`World.comet`).
- **Target.** The user selects the shot, then one of six parts of the opponents' half (`PARTS` in `drills.js`). A click on the court still selects an exact point. Without pauses, the keys are A, S, D, Z, X and C.
- **Tour** (`js/tour.js`). It starts at the first visit. The settings can start it again. The field is `cfg.tour`. A dark layer (`#tour-dark`) has holes for the controls of the step, and all other controls and shortcuts do not operate. Each step in `STEPS` lists its controls and keys. The first card has the language buttons.
- **Settings window.** It does not use `showModal`. The theme attribute is `data-tone`, because `data-theme` belongs to the Claude page.
- **Sound:** all 7 phases are complete. The glass, the fence, the net, the players and the surroundings have temporary recordings. Refer to [audio.md](audio.md). The fields are `cfg.vol`, `cfg.out` (headphones or speakers), `cfg.courts` (far rallies), `cfg.hear` (sound mode) and `cfg.ears` (best results of the exercises).
- **Safari.** The owner reported that one click did not operate the settings. We could not reproduce this problem in WebKit on Linux. We removed the possible causes. Wait for the owner to confirm the result.

## Locations of the project
- **GitHub:** `henrykp/second-glass`, public, branch `main`. A rule protects `main`: each change must have a pull request and the status `Checks passed`. Refer to [ci.md](ci.md) for the pipeline and the releases. The tags show the versions, and no file contains the version. Commit and push only when the owner asks.
- **Site:** https://henrykp.github.io/second-glass/. The pipeline updates it only when it publishes a release, or when a person selects an earlier release.
- **Playground:** a Cloudflare Pages project with the release candidate (the newest `main`) and a preview of each pull request. Refer to [ci.md](ci.md).
- **Old repository:** `henrykp/second-glass-archive`, private. It has the first two pull requests and the commits with the personal email of the owner. Do not push its branches to the public repository.

## Code structure
| File | Function |
|---|---|
| `js/physics.js` | Ball flight, bounces and aim. Constants `COURT`, `BALL`, `SURF` |
| `js/drills.js` | Rallies, contact score, best point, three options (`spots`), replies of the opponents. The table of shots (`SHOTS`), the sets of three (`SETS`) and the situation that selects a set (`SITUATIONS`) |
| `js/long.js` | A long rally: the places of the two pairs after each hit, the next ball of the opponents, their strength and their memory of lobs |
| `js/levels.js` | Levels, custom level, history of the sets for each level, and old saves |
| `js/flight.js` | Speed, direction and spin of the ball at one moment |
| `js/tour.js` | The tour: steps, card, ring, dark layer and the block of other controls |
| `js/coach.js` | The rally review in words |
| `js/places.js` | Sky, ground, buildings, plants and light. The app makes a location in 20–70 ms |
| `js/motion.js` | Steps, body turns and split step. The app calculates them one time for each rally |
| `js/figures.js` | Body and racket: one mesh with bones for each player, and the swing poses |
| `js/human.js` | The real players and the first-person arm: skeleton, grip and team colors. The pose comes from `figures.js` |
| `js/racket.js` | The racket of the real players: shape, holes, grip and wrist cord |
| `js/people/*.js` | One model with its textures in base64 for each player, and the textures of the racket. `tools/people.mjs` and `tools/racket.mjs` make these files |
| `js/scene.js` | Court, markers, panorama and sharpness |
| `js/gfx.js` | Graphics effects: quality levels, sequence, slow computers and failures |
| `js/court.js` | The detailed court: posts, fittings, mesh, net and tape |
| `js/gfx-court.js` | Glass, mesh, net and tape in physical light, and the mesh shadows on the turf |
| `js/court-maps.js` | Textures of the turf, the glass dirt, the tape and the ball. `tools/court.mjs` makes this file |
| `js/land.js` | The surroundings in physical light: houses, paths, and the positions of plants and lamps |
| `js/gfx-land.js` | Ground, walls, trees, windows, sea, landscape and adjacent courts in physical light |
| `js/land/` | Pictures and models of the surroundings. `tools/land.mjs` makes these files, and the app loads them for each location |
| `js/ball.js` | The felt ball in physical light |
| `js/marks.js` | The flight line, the rings and the number plates on the court |
| `js/lens.js` | The projection of the panorama, the width of the first-person view and the step back of the camera |
| `js/head.js` | Movement of the head, the racket and the free hand in the first-person view |
| `js/gfx-real.js` | Physical light, sky, tone curve and soft shadows. It replaces the materials while the effect is on |
| `js/gfx-ao.js` | Corner shadows |
| `js/skies.js`, `js/sky/` | Data of the sky photographs, and the photographs in base64. The app loads only the necessary photograph. `tools/skies.js` makes these files |
| `js/warm.js` | Background preparation: the picture changes only when its programs and images are ready |
| `js/gfx-materials.js` | PBR surfaces. The app makes the textures in code |
| `js/gfx-reflect.js` | Mirror images in the glass walls |
| `js/gfx-light.js` | Visible light from the floodlights and the sun |
| `js/gfx-post.js` | Bloom, color correction and the output to the screen |
| `js/map.js` | Court diagram from above (SVG) |
| `js/board.js` | Animated diagram for the theory |
| `js/topics.js` | Topic texts and questions |
| `js/quiz.js`, `js/theory.js` | Quiz logic and the theory screen |
| `js/samples.js` | Sound recordings in base64. `tools/samples.js` makes this file, and `js/sound.js` loads it |
| `js/samples-around.js` | Surroundings, compressed to 4 bits. The same tool makes it |
| `js/samples-move.js` | Recordings of steps, slides, a fast ball and breath. The same tool makes it |
| `js/i18n.js` | Languages: `$t('Russian text', {n})`, `$n(number, 'one|few|many')`, first language, texts of `index.html` |
| `js/lang/en.js`, `js/lang/es.js` | Translations. `ui` uses the Russian text as the key. `topics` has the same sequence as `topics.js` |
| `js/sound-events.js` | List of contacts, selection of recordings, schedule on the audio clock |
| `js/sound-court.js` | Reflections from the glass walls and the outdoor echo |
| `js/sound-space.js` | Direction and distance of a sound for the listener |
| `js/sound-impact.js` | Volume, tone and decay of a contact from its physics |
| `js/sound-move.js` | Steps and breath from the movement of the players |
| `js/sound-around.js` | Surroundings of each place and the far rallies |
| `js/sound-mixer.js` | Buses, volume groups, sound modes and limiter |
| `js/ears.js` | Exercises for the ear: questions (`EarsCore`) and screen (`Ears`) |
| `tools/panel.html` | Sound panel for developers with the scenarios from `tools/scenarios.js` |
| `tools/site.js` | Makes the files of the public site with one version. Refer to [ci.md](ci.md#one-version-for-all-files) |
| `tools/vision/` | Measurements from match videos for the assumptions about padel. The app does not use them. Refer to [vision.md](vision.md) |
| `js/sound-assets.js` | Source, license and measurements of the recordings |
| `js/sound.js` | Synthetic sounds, voices and playback. `hear` in `main.js` calls it in each frame |
| `js/look.js` | Theme, contrast and saturation. The page loads it in `<head>` |
| `js/home.js` | Skill map, next recommended drill, week |
| `js/icons.js` | Icons and small shot diagrams. `Icons.html` and `Icons.blur` keep the focus |
| `js/main.js` | Rally sequence, set, camera, controls, court screen |
| `css/app.css` | Design system. The colors are at the top of the file |

**Coordinates.** The x axis goes across the court (−5…5). The z axis goes along the court (−10…10), and y goes up. Your half is z > 0, and the net is z = 0. The code describes scenes for a player on the right. For the left side, `sx` mirrors the x axis.

**Rally states** (`S.st`): `ready` → `pre` → `fly` → `freezeA` (position and timing) → `fly` → `freezeB` (shot, then target: `S.aiming`) → `out` → `review`. After the last rally of a set, the state is `summary`. Without pauses there is no `freezeA` or `freezeB`.

**Long rally.** A rally has one or more exchanges. An exchange starts at the hit of an opponent and ends at their next hit. `S` is the exchange that you see, with its own time. `S.run.legs` has all exchanges, `S.base` is the start of the exchange in the time of the rally, and `S.cut` is the end. The other drills have one exchange.
- `strike` starts the calculation of the next ball (`growth`). `step` does one part of it in each frame while the ball flies to the opponents.
- `advance` starts the next exchange. The bodies, the hands and the camera continue from their last position (`carry`, `earlier` and `recall`).
- `within` does a function for a different exchange. `seek` finds the exchange for a moment of the replay.
- The sound gets the time of the full rally (`joined`).

**Tempo of a rally.** `cfg.mode` is the tempo of the next rally. The rally in progress keeps its tempo in `S.mode`.

**Set** (`set` in `main.js`): 10 rallies of one drill, or 3 long rallies. A new page load deletes the set. A repeated ball (`S.run.again`) does not count. The history of the long rally is separate for each strength of the opponents.

**Browser storage.** `padel.v1` contains the settings, the scores and the sets. `padel.theory` contains the quiz answers. Users already have data in this format, so do not break it.

**Test access:** `window.__padel`.

## Tests
Install the tools one time:

```bash
npm ci
```

```bash
npx playwright install chromium webkit
```

| Command | Function |
|---|---|
| `npm test` | All unit tests of the tools and the app. The name of a file in `tests/` gives its subject. The command shows the number of tests |
| `npm run test:smoke` | Opens the app in a browser, plays all drills and opens all theory topics. An error stops it. Add `-- webkit` for the Safari engine. `ONLY=tour` does only the steps with this word in their name. `JOBS=2` divides the steps between two browsers. Without it, a computer with many processors uses a maximum of four. `PART=2/4` does the second of four parts |
| `npm run lint` | ESLint |
| `npm run lint:docs` | Language and links of the documents |

The scripts in `tests/browser/` give more detail. Start the server first with `npm start`. Most of these scripts show measurements that a person must read. The variable `U` sets a different address.

| Script | Function |
|---|---|
| `live.js f1` (also `f2 f3 f4 netpause netreal overpause overreal pairpause pairreal real`) | Rallies in sequence, and real keys |
| `th.js every` (also `look link size full`) | Theory, navigation, screen sizes, click accuracy |
| `ball.js 1440 900 [back]` | Shows if a panel hides the ball |
| `misc.js keys` (also `dialog look nogl live phone contrast`) | Keyboard, settings, themes, WebGL failure, phone, contrast. `T=dark` sets the dark theme |
| `arms.js left\|right [quantity] [0\|1]` | Finds sudden movements of the hands, the racket and the feet |
| `contact.js left\|right [hand of the opponents]` | Distance between the racket and the ball |
| `level.js [chromium\|webkit] [folder]` | Hint and tempo of each level, old saves, sets, the custom level and small screens. It fails if it finds a problem. `WK` sets the WebKit program |
| `sandbox.js [opaque]` | The app in a frame with a strict security policy |
| `lang.js en\|es\|ru [width] [height] [folder]` | Finds text without a translation and text that does not fit. It fails if it finds a problem |
| `scenarios.js` | 12 fixed sound scenarios: level, direction, same result two times, no clipped sound and no lost sound. `U` sets the address |
| `sound.js [folder]` | Six rallies in real time: time of each sound and each step, same replay, silence in a pause, maximum level. It fails if it finds a problem. Writes wav files |
| `places.js ui [chromium\|webkit]`, `places.js ball [place]` | Location menu, memory, and contrast between the ball and the background |
| `gfx.js file.png '{"bloom":true}' [place] [day\|night] [pano\|back]` | Screenshot with the selected effects, frame time, and the difference from the picture without effects |
| `look.js folder [levels] [club-night,…] [views]` | Screenshots from 19 fixed cameras and the frame time on the graphics card. `SITE` sets a different version for a comparison. `CHROME` sets the browser program |
| `moves.js folder\|- [strokes] [pa\|me\|o1\|o2]` | Pictures of one player in fourteen strokes, and measurements of the hands on the racket, the arms, the feet and sudden movements |
| `labels.js back\|pano [folder]` | Positions of the numbers and the "me" marker |
| `bench.js` | Calculation time and draw calls |
| `flow.js`, `sheet.js` | Screenshots of all states |
| `readme.js [folder] [pictures]` | The pictures of `README.md`, in `docs/images`. It needs a graphics card. Use it again after a visible change |

## Speed
We measured these values in a browser without a graphics card.

| Item | Before | After |
|---|---|---|
| Draw calls for each frame | 527–566 | 29–31 |
| Frames during a pause | all | 0 |
| Time before the next rally | 14–116 ms | approximately 1 ms |
| Longest delay in a rally (median) | 37–75 ms | 7–13 ms |
| One full frame | 250 ms | 114 ms |
| First view of the page | 1.0 s | 0.3 s |

The new locations made a frame slower: 13–32% by day and 43–68% at night.

The graphics effects also make a frame slower. These are the values for the rooftop at 1280 × 720:

| Level | Day | Night |
|---|---|---|
| Basic | 98 ms | 111 ms |
| Balanced | 270 ms | 290 ms |
| High | 365 ms | 437 ms |

These values do not include physical light. Refer to [graphics.md](graphics.md) for new values, also with a graphics card. If the computer is too slow, the app stops the effects one at a time (`SHED` in `gfx.js`). After that, it decreases the sharpness.

These methods make the app fast:
- Static items are in a small number of meshes.
- The app draws a frame only when an item changes (`dirty` in `main.js`).
- The search for the best shot uses 2 ms of each frame (`Drills.shotSteps`).
- The app makes the next rally during the review (`prepare`).

## Known limits
- In a long rally, an opponent can hit immediately after they cross the court. Their run can be faster than in a real game (a maximum of 6 m/s).
- In a long rally in real time, a swing at the last moment has almost no preparation. The racket then moves very suddenly. We found this in 1 of 20 rallies of the test.
- At the net in the "Real time" tempo, there is almost no time to select a point.
- In the picture, you do not see all places to stand, because many of them are beside the player or behind. In our test, a phone in landscape showed 29–42 of 126 places, a computer 31 and a phone in portrait 77. The small map shows all of them.
- On a phone in landscape, only the court has its own layout. The skill map and the theory need more work. Refer to [#16](https://github.com/henrykp/second-glass/issues/16).
- On very low or distant balls, the racket of the opponent can miss the ball by 15–22 cm. This occurred in 6 of 278 replies.
- The run speed, the smash power, the replies and the glass bounce are estimates.
- The app loads its fonts from the network. Without a network, it uses system fonts.
