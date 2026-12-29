# Realistic sound: assessment and plan

The owner asked for sound that reproduces a real outdoor padel court. A player with closed eyes must know what the ball touched, where, and how hard. This document gives the assessment, the plan, the assets and the limits. The work has seven phases, with a stop after each phase.

## Assessment
| Part | Problem | Solution | Phase |
|---|---|---|---|
| Time | A sound started with the first frame after the contact. It did not use the output delay of the device | A schedule on the audio clock | 1, complete |
| Repetition | The app selected the recordings at random. Thus the replay did not sound the same | The rally number selects the recording | 1, complete |
| Force | The app calculated the force from two ball positions near the contact | The physics gives the velocity before and after each contact | 1, complete |
| Volume | One switch for all sounds | A mixer with groups | 1, complete |
| Assets | Only the racket recordings come from padel | New recordings of the racket and the turf | 2, complete. Glass, fence and net stay temporary |
| Racket | A shot changes only the volume, the tone and the friction | Layers that use the velocity, the spin and the contact quality | 2, complete |
| Direction | Only left and right. Front and rear sound the same | HRTF for headphones, and a mode for speakers | 3, complete |
| Court | One echo for all positions | Reflections from the real glass walls | 4, complete |
| Players | No steps or breath | Sounds from the step data in `js/motion.js` | 5, complete with temporary recordings |
| Surroundings | Silence | Quiet, independent sources | 6, complete with temporary recordings |
| Training | No sound modes | Like on court, Focus, and exercises for the ear | 7, complete |

## Plan
| Phase | Content | Status |
|---|---|---|
| 1 | Engine, events, mixer, asset manifest | complete, no feedback yet |
| 2 | Racket, turf, glass, fence and net | complete with temporary glass, fence and net. The owner accepted it |
| 3 | Position, distance, time of travel | complete. The owner accepted it |
| 4 | Glass reflections and the outdoor court | complete. The owner continued with phase 5 and gave no remarks |
| 5 | Steps, racket movement, breath | complete with temporary recordings. The owner accepted it after we made the steps quieter and removed the swings |
| 6 | Surroundings and balance | complete with temporary recordings. The owner accepted it |
| 7 | Training modes, debug panel, test scenarios | complete, no feedback yet |

## Phase 1
The tone of the sounds did not change. Phase 1 changes when they start, how the app selects them and how it mixes them.

| File | Function |
|---|---|
| `js/sound-events.js` | List of contacts, full description of a contact, selection of the recording, schedule, audio clock |
| `js/sound-court.js` | Reflections from the glass and the outdoor echo |
| `js/sound-space.js` | Direction, distance, air and the shadow of a body |
| `js/sound-impact.js` | Volume, tone and decay of a contact from its physics |
| `js/sound-move.js` | Steps, fast balls near the head, breath |
| `js/sound-around.js` | Surroundings of each place and the far rallies |
| `js/sound-mixer.js` | Buses, volume groups, the two modes, limiter |
| `js/ears.js` | Exercises for the ear |
| `js/sound-assets.js` | Source, license and measurements of each recording, and the decoder |
| `js/sound.js` | Synthetic sounds, voices and playback |

- **Events.** `SoundEvents.timeline` makes one list for the scene and the sound. `SoundEvents.impact` gives the surface, the normal, the velocities, the spin, the energy, the player and the shot.
- **Schedule.** The app knows the contacts before they occur. It gives each sound to the audio clock a minimum of 60 ms before the contact. Thus the frame rate does not change the time of a sound.
- **Changes.** The app compares the schedule with the rally in each frame. A pause, a move in the replay or a new shot cancels the sounds that did not start. A sound that started ends naturally.
- **No early sounds.** The schedule does not go past a pause or past your shot.
- **Output delay.** The app starts a sound earlier by the delay that the browser reports. The time of travel (343 m/s) is added one time.
- **Selection.** Each recording plays one time before one of them repeats. The speed changes by ±3% and the volume by ±1.2 dB.
- **Mixer.** There are 11 buses. The settings show the groups that have sounds: rackets, ball, court echo and signals. The buses for steps, persons and surroundings wait for their phases.
- **Limiter.** It operates only on the strongest hits and when many sounds occur together. Usual sounds do not change.
- **Voices.** A maximum of 40 sounds play together, and 20 on a phone. If there are more, the least important sound stops.
- **Stopped audio.** If the browser stops the audio, the app does not collect the sounds and does not play them together later.

### Measurements
`node tests/browser/sound.js` plays six rallies and their replays in real time, in Chromium without a graphics card.

| Item | Result |
|---|---|
| Difference between the planned time and the correct time, without the time of travel | 0.3–0.6 ms in the median, 3.6 ms maximum in five rallies |
| The same, in the "Real time" tempo | up to 19 ms for your own hit. The app knows your shot only after you press the key |
| Contacts that played two times or did not play | 0 |
| Differences between the rally and its replay | 0 |
| Peak | 0.61–0.74, always below the maximum |
| Volume against the version before, eight test sounds | 0.3 dB difference or less |
| Four hits at full force together | −1.3 dB, before −0.4 dB |

These values show the plan of the browser. We did not record the sound from a loudspeaker. The owner did not give an opinion about the result yet. Thus we do not say that it sounds realistic.

## Phase 2
The name of a shot does not select its sound. `SoundImpact.shape` calculates the sound from the physics. Thus a smash and a soft volley are different because their velocities are different.

| Contact | Input | Effect |
|---|---|---|
| All | velocity at a right angle to the surface | volume, high tones, length |
| Racket | contact quality | an off-center hit is lower, duller and shorter |
| Racket | change of the spin | friction |
| Turf | velocity along the surface | more sand sound, less low sound |
| Glass | distance to a post or an edge | the middle has a longer and lower sound. Near a post the fittings make a quiet sound |
| Fence | distance to a post or a frame | metal parts are lower and heavier than the wire |
| Net and tape | velocity | volume and high tones |

- **Racket.** There are 10 recordings, in a sequence from dull to bright. A weak hit uses the first seven, and a strong hit uses the last seven. The sequence uses the tone, because nobody measured the force.
- **Turf.** There are three recordings from the padel court and four temporary recordings. The tool changes the tone of the temporary recordings to agree with the three.
- **Dry sounds.** The recording has an echo 0.10 s after many hits. Each new sound stops before this echo. The racket sounds of the version before contained it.
- **Microphone.** All sounds of this recording have a strong tone at 4 kHz, also the turf. We think that it comes from the microphone, thus the tool decreases it.

### Measurements
Each value is the median of four variations, with the echo of the app. The distance is 1 m for the racket and 4 m for the other sounds.

| Contact | Peak | Center of the tone |
|---|---|---|
| Racket, 8 m/s | −15.6 dB | 769 Hz |
| Racket, 15 m/s | −8.5 dB | 854 Hz |
| Racket, 24 m/s | −2.7 dB | 841 Hz |
| Racket, 15 m/s, off-center | −9.2 dB | 656 Hz |
| Turf, 10 m/s | −7.9 dB | 251 Hz |
| Turf, 3 m/s | −18.7 dB | 265 Hz |
| Glass, 13 m/s, middle | −6.2 dB | 489 Hz |
| Glass, 13 m/s, near a post | −6.9 dB | 727 Hz |
| Fence, 12 m/s, wire | −11.9 dB | 610 Hz |
| Fence, 12 m/s, post | −8.4 dB | 435 Hz |

The difference between a weak and a strong racket hit was 7.6 dB. Now it is 13 dB. The reference video has 15 dB. The time measurements of phase 1 did not change. Six rallies have no missed contact, no repeated contact and no clipped sound.

## Phase 3
Each sound has a position in meters, and one meter of the scene is one meter of sound. The listener is the head of your player. It looks in the direction of the camera.

- **Headphones.** The browser calculates how the head changes the sound (HRTF). You hear left, right, front, rear, up and down.
- **Speakers.** You hear left and right. A sound from the rear has less high tones.
- **Correction of the browser.** In Chromium, HRTF adds 6–7 ms and changes the volume. The app measures this one time with a click and corrects it. This also loads the HRTF data before the first hit.
- **Distance.** The volume decreases by 3 dB when the distance doubles. In the open air it is 6 dB. We selected 3 dB because the glass returns sound, and because you must hear the opponents. The volume does not increase below 1.2 m.
- **Air.** It decreases the high tones slightly more than in reality, so that you hear the distance.
- **Shadow of a body.** A player between the ball and your head makes the sound duller and up to 2.5 dB quieter. The player who hits the ball does not do this.
- **Time of travel.** It is 343 m/s in all tempos. The recordings do not become slower in slow motion, thus the travel does not become slower.
- **View from behind.** The listener stays at the head of your player, not at the camera.
- **Replay.** The camera is 17 m away. The listener is at 0.4 of its distance from the center of the court. Without this, all sounds are too quiet.

### Measurements
| Item | Result |
|---|---|
| Left against right, a sound 3 m to the side | 12 dB with headphones. It was 6 dB before the correction below |
| A sound at 14 m against 3 m | −6 dB |
| Volume of headphones against speakers, from the front | less than 2.5 dB difference |
| Calculation of 28 sounds with HRTF | 86 ms for 4 s of sound |
| Position in the game | an opponent on the left of the picture is louder in the left ear |
| Time of each sound | 0.3–0.6 ms difference in the median, as before |

A measurement does not show that a person hears the direction. The page `drafts/sound-src/spatial.html` has a test with 16 sounds from eight directions.

The owner did the test on 27 December 2026. The result was 3 exact answers, with left and right changed in 11 of 12 possible sounds. The channels of the page and of the game are correct. The owner then found that the headphones were on the opposite ears.

If we correct this, 5 answers are exact, 8 are one step away and 3 are wrong. The owner must do the test again with the headphones on the correct ears. The page `drafts/sound-src/ears.html` examines this.

### Second test and the correction
With the headphones on the correct ears, the owner gave 5 exact answers, 7 answers one step away and 4 wrong answers. Left and right did not change. Three of the four wrong answers were sounds from the front or the rear.

The HRTF table of the browser comes from an average head, but each person has different ears. Thus we made the natural differences stronger (`SoundSpace.cues`):

- The far ear is up to 5 dB quieter, and the near ear is up to 1.2 dB louder.
- A sound from the front has more high tones, and a sound from the rear has less. The full difference is 14 dB above 2.2 kHz.

| Difference between two directions, racket hit | Before | After |
|---|---|---|
| Front and rear | 4.1 dB | 12.1 dB |
| Front right and rear right | 3.9 dB | 8.3 dB |
| Front and front right | 6.7 dB | 9.7 dB |
| Right and rear right | 4.0 dB | 4.4 dB |

The value is the mean difference in seven frequency bands for the two ears. The third test is `drafts/sound-src/spatial2.html`. The owner said that the directions are clearer, but did not give the numbers.

### Calibration that stops
In Chromium, the calculation of HRTF sometimes stops if it starts before the HRTF data is ready. This occurred in approximately 1 of 100 page loads. The game had sound, but each contact was 7 ms late. Now the app loads the data first and repeats the calibration if it stops. After the correction, 384 pages and 125 loads with live sound had no problem.

The browser test had the same problem, because it calculates its own sounds. In a small test page, 5 of 1625 calculations without a wait did not end. With a wait of 120 ms, all 576 ended. Thus the test also waits, and it repeats a calculation that does not end in 10 seconds.

## Phase 4
Each glass wall is a mirror for the sound. The app calculates the mirror position of the contact, and the sound comes from there. Thus the direction, the delay and the volume agree with the court.

- **Only glass.** The path must touch a glass panel. There is no reflection from the mesh or from the air above the glass. `Physics` gives the borders of the panels.
- **One reflection for each wall.** The app plays a maximum of four for each contact, and two on a phone. It does not calculate paths with two walls.
- **Volume.** The glass returns 0.8 of the sound. This is less than the real value (approximately 0.96), so that you do not hear two hits.
- **Contact on a glass wall.** This wall does not make a reflection, because the recording already contains it.
- **Outdoor echo.** A short, soft echo starts after 14 ms. It becomes duller with time, because the turf absorbs high tones and there is no roof.
- **Control.** The "Court echo" setting changes the reflections and the echo together.
- **Turf.** We do not calculate its reflection. It is weak, and it changes the tone of near sounds.

### How we found the values
We calculated 1.5 million sound rays in the court. The absorption values of the walls, the mesh and the turf are estimates.

| Contact | First glass reflections | Remaining echo | Decrease of 15 dB | Decrease of 25 dB |
|---|---|---|---|---|
| Opponent, 14 m away | −0.7 dB | +4.9 dB | 200 ms | 295 ms |
| Your own hit | −13.7 dB | −7.5 dB | 130 ms | 255 ms |
| Bounce near you | −4.5 dB | +0.6 dB | 125 ms | 245 ms |

The levels are relative to the direct sound. In the recording of the outdoor practice, the sound after a hit is also 10–15 dB below the hit for approximately 100 ms.

The app uses less echo than the calculation, because a clear direct sound is more important for the user. A hit of an opponent gets 4.7 dB from the court. Your own hit does not become louder.

## Phase 5
The sounds of the players come from their movement, not from a timer. `js/sound-move.js` makes the list, and a second schedule plays it.

- **Steps.** `Motion.bake` records each foot that touches the floor: time, position, vertical velocity, body velocity and deceleration. The same data moves the figures, thus you hear the step that you see. All four players have steps.
- **Force of a step.** A run is approximately 10 dB louder than a walk. A split step and the step into a shot are also stronger.
- **Volume of the steps.** On a court, the steps are almost not audible. This is a remark of the owner. Thus we decreased the steps and the slides by 12 dB.
- **Slide.** A hard stop, a large turn of the foot and the rotation after a shot add a short slide sound. The figures do not slide, thus this sound is short.
- **Swing.** A swing has no sound. The first version had one, but the owner never hears it on a court.
- **Ball near the head.** You hear it only if it is nearer than 1.6 m and faster than 12 m/s. This occurs in approximately 1 of 15 rallies.
- **Breath.** You hear only your own breath. It becomes faster and louder after a run, and it stops at your shot. A strong hit of a player can have a short breath out.
- **Changed plan.** When a player gets a new plan, the app cancels the steps that did not start. It does not play a step that is more than 90 ms late.
- **Loading.** The recordings are in `js/samples-move.js` (1.2 MB). The app loads this file after the ball sounds.
- **Settings.** "Footsteps" and "Breathing" have their own volume.

### Measurements
| Item | Result |
|---|---|
| Steps that play, six rallies | 95–100 % |
| Time of a step | less than 2 ms difference in the median |
| Landing of an opponent at the moment of your hit | approximately 50 ms late, because the game knows it only at the hit |
| Loudest own step against the loudest hit | −24 to −36 dB |
| Loudest step of a different player against your own | −4 to −6 dB |
| Peak level of four rallies, with and without movement | no increase |
| Calculation of all movement for a new plan | less than 1 ms |

### Recordings
All of them are temporary, because none comes from a padel court. We selected them from their spectrum. The steps are shoes on sand, with less gravel sound. We cannot be sure that the seven slides from the clay court are shoes. The fast ball near the head is a badminton racket at 0.55 of its speed.

There is no recording of clothes or of a hand on the grip, thus these sounds are not in the app.

## Phase 6
`js/sound-around.js` plays the surroundings. They do not depend on the rally, and they give no information about it.

| Place | Always | Day | Night |
|---|---|---|---|
| Club | wind, clubhouse, far rallies | birds | crickets, a rare owl |
| Sea | waves, wind, beach bar | – | crickets |
| Roof | town below, wind | – | far voices |
| Mountains | wind | birds | crickets, a rare owl |

- **Position.** Each sound has a fixed position around the court. The clubhouse is at the house of the picture, and the waves are at the shore.
- **No loop.** A long recording plays in parts of 5–8 s from random positions. The parts change slowly into each other during 2 s, and the volume of each part is slightly different.
- **Far rallies.** They use the padel hits and bounces of the app, without high and low tones. Each rally has 3–9 hits, then a pause of 5–21 s. The positions are 40 m from the court, only in the club. The setting "Nearby courts" stops them.
- **Start and stop.** The surroundings start with the first sound on the court screen. They stop in the theory, on the home page and in a hidden tab. If their volume is zero, the app does not play them.
- **Replay.** The surroundings are different in each replay, because they are not a part of the rally.
- **Recordings.** `js/samples-around.js` (1.3 MB) loads last. It uses 4 bits for each sample (IMA ADPCM), and `js/sound-assets.js` decodes it.

### Balance
| Sound | Level |
|---|---|
| Loudest hits | −4 to −12 dB peak |
| Your own steps | −34 to −40 dB peak |
| Surroundings, mean of all sounds | −50 to −52 dB |
| Owl and birds, loudest 100 ms | −54 to −56 dB |

The surroundings do not change the peak level of a rally. The mixer does not make them quieter during a hit, because the difference is already approximately 40 dB. One minute of surroundings needs less than 20 ms of calculation.

## Phase 7
### Modes
The setting "Sound mode" has two values. "Like on court" is the default and changes nothing. "Focus" changes only the levels of the buses:

| Sound | Change in Focus |
|---|---|
| Surroundings | −14 dB |
| Breath | −8 dB |
| Your own steps | −6 dB |
| Court echo | −5 dB |
| Ball, and the rackets of the other players | +2 dB |
| Steps of the other players | +6 dB |
| Your own racket | no change |

The mode adds no signal. Thus it cannot tell the user the correct answer.

### Exercises for the ear
The third mode of the plan is a screen, not a setting. Open it from "By ear" on the skill map. The court shows only you. After the answer, it shows the position of the sound.

| Exercise | Question |
|---|---|
| Turf, glass or fence | What did the ball touch? |
| Shot power | Was the hit soft, medium or hard? |
| Where the sound is | In which of four directions did the ball bounce? It needs headphones |
| Where the opponent is | Did the hit come from the left, the center or the right? |
| Clean contact | Did you hit with the center of the racket? |
| What comes next | Will the ball touch the glass, or bounce again first? |

- **The same sounds.** The questions use the contacts, the physics and the positions of the game. There are no special sounds.
- **No early answer.** In "What comes next", the user hears the hit and the bounce. The continuation plays only after the answer.
- **Equal answers.** One series has 8 questions, and each answer is correct the same number of times. The app keeps the best result.
- **A removed question.** The first version also asked if the opponent was near or far. The difference was only 2.5 dB, and the usual variation is ±1.2 dB. Thus the user could only guess.

### Panel for developers
Start the server and open `tools/panel.html`. The public site does not contain it.

- It plays 12 fixed scenarios through the schedule of the game, also at a lower speed.
- It plays one contact with the selected surface, velocity, spin, quality, height and recording.
- You can move the ball and the listener. The picture shows the reflections and the movement of the sound.
- It shows the level of each bus, the peak, the limiter, the clipped samples and the last sounds. Each bus has the functions solo and mute.

### Acceptance list
`tests/browser/scenarios.js` makes the 12 scenarios with the audio engine of the browser.

| Criterion | Result |
|---|---|
| The surfaces sound different | The tone and the decay are different. Exercise 1 is the test by ear |
| Strong and soft hits are different | The smash is 10 dB above the gentle forehand at the peak, and 7 dB in the first 30 ms |
| Hits in sequence are not identical | Different recordings, speed and volume. The unit tests confirm it |
| The direction is clear | Owner, second test: 12 of 16 correct or one step away. No test after the correction |
| Near and far are different | Yes, but less than in the real world. This was a decision |
| The sound agrees with the physics | 0.5 ms median. In "Real time", up to 24 ms for your own hit |
| The glass gives the character of a court | The owner continued without remarks |
| The steps agree with the movement | Each step is a foot contact in the animation |
| The surroundings do not disturb | Approximately 40 dB below the hits. The owner accepted it |
| No clipped, repeated or cut sounds | 0 in 12 scenarios and six rallies |
| Pause, replay and move in time | No early sound and no second sound. The replay is the same |
| The picture stays smooth | The sound uses 0.14 ms of each frame in the mean |

## Reference recording
The owner gave a [video of Sounds For Free](https://www.youtube.com/watch?v=m0jBiL0jfMA). Its title is "Sound Effects - Paddle SFX. Indoors, reverb." Thus it is not an outdoor court. We played it in a browser and measured 36 hits in 31 s. We did not save the audio, and the app does not contain it.

| Property | Measurement | Use |
|---|---|---|
| Strongest band | 250–1250 Hz, most frequently 1000 Hz | Tone of the racket |
| Level at 4 kHz | 11–29 dB below the strongest band | A racket is not sharp |
| Time to decrease by 10 dB | approximately 6 ms in the median | Short attack |
| Time to decrease by 20 dB | up to 606 ms | Indoor echo. Do not copy it |
| Difference between the hits | 15 dB | Range between weak and strong hits |

The video does not show which sounds are glass, turf or steps. It has no player position. For these subjects it is not a reference.

Other sources:
- [Piana and others, Rivista Italiana di Acustica](https://journals.francoangeli.it/index.php/ria/article/download/21012/3801/103345): the racket gives a broadband, dry sound. Most sound power is at 800–1000 Hz. The total sound power is 89.2 dB(A) without voices.
- [The Padel Paper](https://thepadelpaper.com/padel-noise-martin-higgins-research/): the side of the court is louder than the end, because the glass stops the sound.
- We do not use a [study from Abu Dhabi](https://journal.hep.com.cn/sav/EN/10.59400/sv4407), because the journal retracted it.

## Assets
`js/sound-assets.js` contains the full manifest. [sounds.md](sounds.md) contains the links.

| Sound | Variations | Status | Necessary recording |
|---|---|---|---|
| Racket | 10 | padel, identified by the owner | hits with known shot and force |
| Turf | 7 | 3 from padel, 4 temporary | more bounces of a padel ball on turf with sand |
| Glass | 4 | temporary: a ball mixed with window glass | a ball on padel glass: center, edge and corner |
| Fence | 6 | temporary: a tennis ball | a ball on the mesh, the frame and a post |
| Net | 2 | temporary: a tennis net | a ball into the net and on the tape |
| Tape, slice friction, slide | 4 for each force | synthetic | the same contacts on a court |
| Steps | 13 | temporary: shoes on sand | shoes on turf with sand: walk, run, stop |
| Slides | 7 | temporary: a clay court | shoes that slide on turf with sand |
| Fast ball near the head | 8 | temporary: a badminton racket | a fast padel ball near a microphone |
| Breath | 16 | temporary: one man | different persons after a rally |
| Clothes, grip | 0 | not available | clothes during a shot, a hand on the grip |
| Surroundings | 7 kinds | temporary: seven different places | a padel club after sunset |

### How to record on a court
This is the best source, because one session gives all necessary sounds with a clear license. A phone is sufficient for a first test. The full plan with all series and file names is in [issue 17](https://github.com/henrykp/second-glass/issues/17).

1. Select an outdoor court at a quiet time without wind.
2. Use WAV at 48 kHz and set the level by hand. Do not use automatic level or noise reduction.
3. Put the microphone 1–2 m from the contact. For all sounds that are not glass, put it also a minimum of 3 m from the glass.
4. Record ten weak, ten medium and ten strong contacts for each surface.
5. Record ten hits for each shot: flat, slice, topspin, volley, bandeja, víbora and smash.
6. Record ten hits near the edge of the racket and ten on the frame.
7. Record steps, stops, slides and split steps on turf with sand.
8. Say the name of each series before you start it, and wait two seconds between contacts.

## Search in free libraries
We searched on 27 December 2026. We accept only a license that lets us put the file into a public repository. We read the license on the page of each recording in the first table, and all of them are Creative Commons 0. We measured the public previews, but nobody listened to them. A "clean" sound has a silent start and no other loud sound in the next 0.3 s.

| Sound | Recording | Result | Decision |
|---|---|---|---|
| Racket | [padel practice, outdoor](https://freesound.org/people/MAPASONORALCOVER/sounds/790875/) | 31 hits, 9 clean | In the app: 10 racket hits and 3 turf bounces |
| Racket | [Padel](https://freesound.org/people/Luisa_Sanchez/sounds/813413/) | 14 hits, 4 clean, digital silence between them | Not used. The owner excluded it |
| Fence | [tennis ball against a metal fence, second recording](https://freesound.org/people/jamesdrake89/sounds/662260/) | 32 hits, 10 clean | Not used. The owner excluded it |
| Glass | [hammer on a glass pane](https://freesound.org/people/samueljustice00/sounds/155619/) | 19 hits, 3 clean | Only for the resonance of the pane. The attack is metal |
| Steps | [sneakers on sand and gravel](https://freesound.org/people/felix.blume/sounds/705748/) | 1176 contacts, 122 clean | In the app: 13 steps |
| Steps and slides | [tennis match on clay](https://freesound.org/people/itsadrizzit/sounds/479289/) | 137 contacts, 28 clean, with voices and planes | In the app: 7 slides |
| Swing | [badminton racket](https://freesound.org/people/Blodeson/sounds/651857/) | 12 swings | In the app: 8 sounds for a fast ball near the head |
| Breath | [a man, slow and fast](https://freesound.org/people/exe2be/sounds/512741/) | 10 parts | In the app: 16 breaths |

We rejected these recordings:

| Recording | Reason |
|---|---|
| [indoor padel practice](https://freesound.org/people/Refrain/sounds/345759/) | Strong echo: 7 hits above the noise, and none is clean |
| [squash hit](https://freesound.org/people/14FPanskaBubik_Lukas/sounds/418549/), [squash game](https://freesound.org/people/artesmediales/sounds/416531/), [squash or handball](https://freesound.org/people/craigsmith/sounds/675324/) | Indoor echo, no clean hit |
| [two men and a tennis match](https://freesound.org/people/AlexMilsom/sounds/803251/) | A road and voices, and rackets with strings |
| Pixabay | The license does not permit the distribution of the files alone |
| Motion Array, Artlist, A Sound Effect | Paid libraries |

Openverse permits only ten searches each day without an account, thus we did not complete that search. Wikimedia Commons had no applicable recording. We could not read the license of Mixkit.

**Result.** There is no free recording with a label for these sounds: a ball on padel glass, a ball on turf with sand, and a ball on the net post or the tape. For them, a session on a court is the only source of real sound that we found.

### Surroundings (phase 6)
We searched Freesound on 27 December 2026. Each recording in the first table is Creative Commons 0 on its own page. First we measured the start of each preview. The owner then gave permission to download the seven recordings, and all of them are in the app. We selected the parts from their spectrum.

| Sound | Recording | Length | Use |
|---|---|---|---|
| Wind | [palm trees and some insects](https://freesound.org/people/felix.blume/sounds/384550/) | 204 s | light wind, all places |
| Crickets | [Puglia, near the sea](https://freesound.org/people/bassimat/sounds/861413/) | 44 s | night. It has no noise below 1 kHz |
| Owl | [scops owl, single calls](https://freesound.org/people/darthbaul/sounds/266898/) | 82 s | night, a rare single call |
| Birds | [Swiss Alps at 6 a.m.](https://freesound.org/people/Nordliecht/sounds/855953/) | 37 s | day, single calls |
| Clubhouse | [restaurant terrace in France](https://freesound.org/people/bruno.auzet/sounds/529796/) | 140 s | voices that you cannot understand, and dishes. Remove the dog |
| Sea | [Mljet, Croatia](https://freesound.org/people/Znalac/sounds/163696/) | 94 s | small waves, only for the place near the sea |
| Town | [far traffic from a balcony](https://freesound.org/people/risto_alcinov/sounds/371250/) | 115 s | a far, soft noise, mainly for the roof |

The distant rallies do not need a new recording. The app can make them from its own padel hits.

| Rejected recording | Reason |
|---|---|
| [tennis courts in Navàs](https://freesound.org/people/bitlab_coop/sounds/574767/) | The wind hits the microphone |
| [tennis in Lake Mayer Park](https://freesound.org/people/loganzsound/sounds/856773/) | A constant insect tone at 7 kHz, cars and planes |
| [swifts in Rennes](https://freesound.org/people/bruno.auzet/sounds/745891/) | More town noise than birds |
| [wind in autumn trees](https://freesound.org/people/TRP/sounds/574553/) | Strong wind that howls |
| [summer night in Kansas City](https://freesound.org/people/buzkill/sounds/824659/) | Loud cicadas and traffic |
| [quiet night in Utah](https://freesound.org/people/Goldenboy76/sounds/857163/) | A constant tone and low noise |

## Identify the sounds by ear
The owner gave permission to download four previews. They are in `drafts/sound-src/`, which is not in git. `tools/label.js` finds each hit and makes a page with a list of answers. The same tool operates with recordings from a court.

```bash
node tools/label.js <folder with number.f32> <page.html> [numbers]
```

The page has 104 sounds: 58 from the outdoor practice, 14 from the short padel recording and 32 from the fence. The limit for a hit is lower than in the search above, thus there are more of them. The tool found all eight hits that the app used before phase 2. The hammer recording is not on the page, because its surface is known.

The answers have this format: `790875: 1R 2Gx 3T`. The letters are R racket, G glass, T turf, F fence, N net, S step, V voice or other, and ? not sure. The letter x shows that noise spoiled the sound.

### Answers of the owner
On 27 December 2026 the owner identified 20 sounds of the outdoor practice and excluded the two other recordings.

| Answer | Sounds | Result |
|---|---|---|
| Racket | 13 | 10 are in the app. Sounds 5, 6 and 28 have too much noise |
| Turf | 4 | 3 are in the app. Sound 33 starts immediately after a different sound |
| Fence | 1 (17) | Not used. It is only 8 dB louder than the noise |
| Glass | 1 (20) | Not used. It starts 0.10 s after a racket hit. Five other hits have the same second sound, thus it is possibly an echo |
| Not sure | 1 (32) | Not used |

One of the eight racket sounds in the version before was a turf bounce (sound 16). Four more had no answer, thus the app does not use them now.

## Limits
- The physics does not know the posts, the frames or the net posts. `SoundImpact.place` calculates them from the contact position, with posts at intervals of 2 m.
- The velocity of the racket is an estimate from the change of the ball velocity. It uses a restitution of 0.45, and we did not find a measurement for padel.
- The app knows the contact quality, but not the exact point on the racket face. It has no contact with the racket frame, thus there is no sound for it.
- The figures take short, fast steps, up to nine in one second for the two feet. The sound agrees with them, but a real player takes fewer steps.
- A ball near the head has one position. It has no Doppler effect and does not move during the sound.
- The clubhouse is a restaurant in France at 11 a.m., and the birds are from the Alps. A person who knows the sounds can hear the difference.
- The courts near you in the picture of the club are empty. The far rallies come from positions 40 m away, where the picture shows no players.
- The app does not use an AudioWorklet. The usual audio nodes are sufficient, and a page from a double click cannot load a worklet file.
- There is no voice of a coach. The mixer has a bus for it.
- Only the owner listened to the sounds, and nobody listened to them on loudspeakers, a phone or a real court.
- The pipeline does the app test in WebKit, the engine of Safari, and it passes. Nobody listened to the sound in Safari. The test of the time in six rallies operates only in Chromium.
