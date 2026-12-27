# Sounds: sources

This list agrees with the manifest in `js/sound-assets.js`. The plan for new sounds is in [audio.md](audio.md).

All recordings are from Freesound and have the Creative Commons 0 license. You can change them and include them in a product. Attribution is not mandatory. We used the public mp3 previews. We examined the license on each page on 25 December 2026. For the steps, slides, fast ball, breath and surroundings, the date is 27 December 2026.

| Sound | Recording | Author |
|---|---|---|
| Racket hit | [padel practice on an outdoor court](https://freesound.org/people/MAPASONORALCOVER/sounds/790875/), 10 hits | MAPASONORALCOVER |
| Floor bounce | the same padel practice, 3 bounces | MAPASONORALCOVER |
| Floor bounce, temporary | [ball on a tennis court](https://freesound.org/people/amsaenz03/sounds/788264/), [ball on the ground](https://freesound.org/people/drivr3joe/sounds/533410/) | amsaenz03, drivr3joe |
| Glass | the same balls and the sound of window glass: [one](https://freesound.org/people/Soundkrampf/sounds/376607/), [two](https://freesound.org/people/felix.blume/sounds/396289/) | Soundkrampf, felix.blume |
| Wire fence | [tennis ball against a metal fence](https://freesound.org/people/jamesdrake89/sounds/662261/) | jamesdrake89 |
| Net | [ball into a tennis net](https://freesound.org/people/amsaenz03/sounds/788265/) | amsaenz03 |
| Steps, temporary | [sneakers on sand and gravel](https://freesound.org/people/felix.blume/sounds/705748/), 13 steps | felix.blume |
| Slides, temporary | [tennis match on clay](https://freesound.org/people/itsadrizzit/sounds/479289/), 7 slides | itsadrizzit |
| Fast ball near the head, temporary | [badminton racket](https://freesound.org/people/Blodeson/sounds/651857/), 8 sounds | Blodeson |
| Breath, temporary | [a man, slow and fast](https://freesound.org/people/exe2be/sounds/512741/), 16 breaths | exe2be |
| Wind, temporary | [palm trees](https://freesound.org/people/felix.blume/sounds/384550/) | felix.blume |
| Clubhouse, temporary | [restaurant terrace](https://freesound.org/people/bruno.auzet/sounds/529796/) | bruno.auzet |
| Sea, temporary | [calm Mediterranean sea](https://freesound.org/people/Znalac/sounds/163696/) | Znalac |
| Town, temporary | [far traffic from a balcony](https://freesound.org/people/risto_alcinov/sounds/371250/) | risto_alcinov |
| Crickets, temporary | [crickets in Puglia](https://freesound.org/people/bassimat/sounds/861413/) | bassimat |
| Birds, temporary | [birds in the Swiss Alps](https://freesound.org/people/Nordliecht/sounds/855953/) | Nordliecht |
| Owl, temporary | [scops owl](https://freesound.org/people/darthbaul/sounds/266898/) | darthbaul |

- The practice recording has no labels. The owner identified the racket hits and the bounces by ear.
- We did not find a free recording of a ball on padel glass. Thus the glass sound is a mixture of two recordings.
- The owner gave two references for the tone: an [indoor practice recording](https://freesound.org/people/Refrain/sounds/345759/) and a [Sounds For Free video](https://www.youtube.com/watch?v=m0jBiL0jfMA). The app does not contain them. The first has too much echo, and the license of the second is not clear.

To make the sound bank again, use this command. The input is mono float32 audio at 44.1 kHz.

```bash
node tools/samples.js <folder with number.f32> [folder for wav]
```

If the folder contains `705748.f32`, the tool also makes `js/samples-move.js` with the sounds of the players. If it contains `384550.f32`, the tool makes `js/samples-around.js` with the surroundings. The folder must also contain `bank.js`, which is the version of `js/samples.js` before phase 2. The tool gets the glass, the fence, the net and the temporary bounces from it.

Then measure the recordings and write the values into `js/sound-assets.js`. A unit test compares them.

```bash
node tools/sound-takes.js
```
