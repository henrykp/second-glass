# Status of the development

Date of last change: 27 December 2026.

## Summary
- Stages 1–4 are complete: physics and court, five drills, theory with quizzes, final check and publication.
- The owner did not give feedback on most of the later changes. Refer to [requirements.md](requirements.md).
- **Earlier versions** are in `drafts/` on the computer of the owner. They are not in git. The owner must agree before you delete them. New changes do not need such copies.
- **Serve spin** (`SPINS` in `drills.js`): almost none, slice, heavy slice, heavy sidespin and topspin. The drill screen has the selection (`cfg.spin`). The swing of the server shows the spin (`cut` and `wipe` in `figures.js`). The review explains it (`spinNote` in `coach.js`).
- **Markers.** The numbers are on their points. The "me" marker is a transparent circle. If a number covers the letter, the letter moves (`letter` in `js/map.js`). In the view from behind, your player is translucent during the position decision (`Rig.ghost`).
- **Locations:** club, beach, rooftop and mountains, by day and by night. Use the `#place` button, the settings or the N key. On phones there is no button. The fields are `cfg.place` and `cfg.night`.
- **Graphics:** the settings have the levels Basic, Balanced and High, and a switch for each effect. Balanced is the default. The field is `cfg.gfx`. Basic has no effects. Its picture is the same as before, but the floodlight panels now point at the court.
- **Languages:** English (the default), Spanish and Russian. The button with the globe is in the left menu.
- **Levels.** The easy level shows the ball path, and the hard level does not. The switch is on the map, in the settings and on the court (`#level`, L key). The field is `cfg.level`.
- **Settings window.** It does not use `showModal`. The theme attribute is `data-tone`, because `data-theme` belongs to the Claude page.
- **Sound:** all 7 phases are complete on the branch `audio`. The glass, the fence, the net, the players and the surroundings have temporary recordings. Refer to [audio.md](audio.md). The fields are `cfg.vol`, `cfg.out` (headphones or speakers) `cfg.courts` (far rallies), `cfg.hear` (sound mode) and `cfg.ears` (best results of the exercises).
- **Safari.** The owner reported that one click did not operate the settings. We could not reproduce this problem in WebKit on Linux. We removed the possible causes. Wait for the owner to confirm the result.

## Locations of the project
- **GitHub:** `henrykp/second-glass`, public, branch `main`. A rule protects `main`: each change must have a pull request and the status `Checks passed`. Refer to [ci.md](ci.md) for the pipeline. Commit and push only when the owner asks.
- **Site:** https://henrykp.github.io/second-glass/. The pipeline updates it after each merge into `main`.
- **Old repository:** `henrykp/second-glass-archive`, private. It has the first two pull requests and the commits with the personal email of the owner. Do not push its branches to the public repository.
- **Artifact:** https://claude.ai/artifact/KoLV3chPX8v5dKCEWU1pHz (slug `983cb769-a169-4789-bba8-6860cc360805`). All persons with the link can open it. Version `1798235235-2661` is from 25 December 2026. It does not have the new arm movements.

To update the artifact:
1. Ask the owner for permission. Do this before each update.
2. Get the current version with `list_files`.
3. Call `publish_files` with the slug, `base_version`, `shared_live: public`, `artifact_title` and the changed files. Keep the same paths.
4. Send only `index.html`, `css/`, `js/` and `vendor/three.min.js`.

## Code structure
| File | Function |
|---|---|
| `js/physics.js` | Ball flight, bounces and aim. Constants `COURT`, `BALL`, `SURF` |
| `js/drills.js` | Rallies, contact score, best point, three options (`spots`), shots, replies of the opponents |
| `js/coach.js` | The rally review in words |
| `js/places.js` | Sky, ground, buildings, plants and light. The app makes a location in 20–70 ms |
| `js/motion.js` | Steps, body turns and split step. The app calculates them one time for each rally |
| `js/figures.js` | Body and racket: one mesh with bones for each player, and the swing poses |
| `js/scene.js` | Court, markers, panorama and sharpness |
| `js/gfx.js` | Graphics effects: quality levels, sequence, slow computers and failures |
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
| `js/sound-assets.js` | Source, license and measurements of the recordings |
| `js/sound.js` | Synthetic sounds, voices and playback. `hear` in `main.js` calls it in each frame |
| `js/look.js` | Theme, contrast and saturation. The page loads it in `<head>` |
| `js/home.js` | Skill map, next recommended drill, week |
| `js/icons.js` | Icons and small shot diagrams. `Icons.html` and `Icons.blur` keep the focus |
| `js/main.js` | Rally sequence, set, camera, controls, court screen |
| `css/app.css` | Design system. The colors are at the top of the file |

**Coordinates.** The x axis goes across the court (−5…5). The z axis goes along the court (−10…10), and y goes up. Your half is z > 0, and the net is z = 0. The code describes scenes for a player on the right. For the left side, `sx` mirrors the x axis.

**Rally states** (`S.st`): `ready` → `pre` → `fly` → `freezeA` (position and timing) → `fly` → `freezeB` (shot and target) → `out` → `review`. After rally 10, the state is `summary`. Without pauses there is no `freezeA` or `freezeB`.

**Set** (`set` in `main.js`): 10 rallies of one drill. A new page load deletes it. A repeated ball (`S.again`) does not count.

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
| `npm test` | 156 tests of the physics, drills, spin, movement, markers, sound, languages, theory and colors |
| `npm run test:smoke` | Opens the app in a browser, plays all drills and opens all theory topics. An error stops it. Add `-- webkit` for the Safari engine |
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
| `level.js [chromium\|webkit] [folder]` | Levels, sets and the level switch. `WK` sets the WebKit program |
| `sandbox.js [opaque]` | The app in a sandbox with the same policy as the artifact |
| `lang.js en\|es\|ru [width] [height] [folder]` | Finds text without a translation and text that does not fit. It fails if it finds a problem |
| `scenarios.js` | 12 fixed sound scenarios: level, direction, same result two times, no clipped sound and no lost sound. `U` sets the address |
| `sound.js [folder]` | Six rallies in real time: time of each sound and each step, same replay, silence in a pause, maximum level. It fails if it finds a problem. Writes wav files |
| `places.js ui [chromium\|webkit]`, `places.js ball [place]` | Location menu, memory, and contrast between the ball and the background |
| `gfx.js file.png '{"bloom":true}' [place] [day\|night] [pano\|back]` | Screenshot with the selected effects, frame time, and the difference from the picture without effects |
| `labels.js back\|pano [folder]` | Positions of the numbers and the "me" marker |
| `bench.js` | Calculation time and draw calls |
| `flow.js`, `sheet.js` | Screenshots of all states |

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

A graphics card is much faster, but we did not measure one. If the computer is too slow, the app stops the effects one at a time (`SHED` in `gfx.js`). After that, it decreases the sharpness.

These methods make the app fast:
- Static items are in a small number of meshes.
- The app draws a frame only when an item changes (`dirty` in `main.js`).
- The search for the best shot uses 2 ms of each frame (`Drills.shotSteps`).
- The app makes the next rally during the review (`prepare`).

## Known limits
- At the net in the "Real time" tempo, there is almost no time to select a point.
- On very low or distant balls, the racket of the opponent can miss the ball by 15–22 cm. This occurred in 6 of 278 replies.
- We did not measure the frame rate on the computer of the owner.
- The run speed, the smash power, the replies and the glass bounce are estimates.
- The app loads its fonts from the network. Without a network, it uses system fonts.
