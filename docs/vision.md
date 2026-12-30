# Measurements from match videos

The tools in `tools/vision/` measure a padel video. They compare the result with the values of the app for the items of issue [#48](https://github.com/henrykp/second-glass/issues/48). They are not part of the app, and the public site does not contain them.

## How it operates

| Step | File | Function |
|---|---|---|
| 1 | `detect.py` | Finds the ball and the players in each frame |
| 2 | `camera.js` | Calculates the position and the lens of the camera from known points of the court |
| 3 | `flight.js` | Calculates the flight of the ball in 3D, with each bounce |
| 4 | `match.js` | Finds the hits, and collects the values of the match |
| 5 | `report.js` | Compares the values with the code of the app |
| Dataset | `padeltracker.js` | Makes match files from the labels of PadelTracker100 |
| Test | `synthetic.js` | Makes matches with a known answer from the physics of the app |

One camera does not show the distance of the ball. But the floor and the glass are at known places, and gravity is known. Thus a flight with a bounce has only one solution. The velocity before and after each bounce is free, so the result does not use the bounce values of the app.

The tools reject a doubtful flight and give the reason. It is better to have no value than an incorrect value.

## The video
- The camera must not move. The best place depends on the purpose:

| Purpose | Place of the camera | In simulated balls |
|---|---|---|
| Bounce of the floor and the glass, and the second bounce | Outside the court, 4 m from the side wall, at the level of the service line, 1.5 m high | 37 of 40 balls with a solution. Middle error 0.005 for the glass, and 1 to 3 cm for the second bounce |
| Match | Behind the back glass, 4 m high or more | 23 to 36 of 40 balls. Middle error 0.03 to 0.05 for the glass |

- A second camera helps for a match, because the two pictures show the distance of the ball without a bounce. In a simulation with one camera behind each glass, the middle error of the place was 4 cm. It was 10 cm if the clocks had a difference of 16 ms. The tools do not use two videos yet. For the bounces, one camera at the side is sufficient.
- Nobody used the place at the side with a real video. Issue #48 has the instructions for players.
- For a match, all of these points must be in the picture: the service lines, the net, and the posts of the near back glass. At the side, show the full back glass, its two corners and the service line.
- A frame rate of 50 or 60 frames each second is better than 25.
- The original video file is much better than a recording of a screen. A recording repeats and loses frames, and it shows each frame up to 35 ms late.
- For a recording of a screen, use `--recorded` and give the frame rate of the match with `--fps`. The tools then calculate the times again from the movement of the ball.
- A video with different cameras is possible. Give a time of the main camera with `--view`.

**Do not put a video, its pictures or its tracks in this repository.** The videos of the tours have owners. The repository contains only the tools and the measured values.

## Do a measurement
1. Install the Python packages:

```bash
pip install numpy opencv-python-headless onnxruntime
```

2. Get `yolox_m.onnx` from the [releases of YOLOX](https://github.com/Megvii-BaseDetection/YOLOX/releases/tag/0.1.1rc0). Its license is Apache 2.0. Do not add the file to git.

3. Make a picture from the video:

```bash
python3 tools/vision/detect.py match.mp4 --still 20 --out frame.png
```

4. Read the pixels of at least six points of the court in the picture. Write them in `court.json`. The names are in `POINTS` in `camera.js`. Use the posts of the near glass also, because points on the floor do not give the lens correctly.

```json
{ "near-left-service": [659, 957], "near-post-3-glass-top": [866, 656], "net-middle-top": [1389, 573] }
```

5. Find the ball and the players:

```bash
python3 tools/vision/detect.py match.mp4 --court court.json --model yolox_m.onnx --out match.json
```

6. Make the report. A rally of one minute needs some minutes. You can give many match files at the same time:

```bash
node tools/vision/report.js match.json
```

The first line of the report shows the error of the camera. If it is more than 5 pixels, a point in `court.json` is incorrect.

## Use the dataset PadelTracker100
[PadelTracker100](https://zenodo.org/records/17020011) has the ball, the players and the names of the shots for two finals of 2022. Its license is CC BY 4.0. If you publish a value from it, name the dataset. Do not add its files to git.

1. Get `labels.zip` and open it in a new folder.
2. Make the match files `out-F.json` and `out-M.json`:

```bash
node tools/vision/padeltracker.js folder out
```

3. Make the report:

```bash
node tools/vision/report.js out-F.json out-M.json
```

The video of the dataset has 30 frames each second, but the match has 25. Each sixth frame repeats, and `padeltracker.js` removes it. The dataset gives only points on the floor. Thus the report tells you that the focal length is not reliable. For these two finals, the flights gave the best result with the same focal length.

If you have a picture of the match, you can make a better camera. Write points of the court in `court.json`, as in step 4 above. This command shows the camera, and its list `p` is the camera:

```bash
node tools/vision/camera.js court.json 1920 1080
```

Write only the list `p` in `camera.json`, and give this file as the third argument of `padeltracker.js`.

The dataset uses the word "Smash" for all overheads, also for a bandeja and a víbora.

## The match file
All times are in seconds. All pixels are pixels of the video.

| Field | Contents |
|---|---|
| `size` | Width and height of the picture |
| `level` | `pro` or `club` |
| `sigma` | Typical error of the ball in pixels |
| `fps`, `recorded` | Frame rate of the match, and `true` for a recording of a screen |
| `jitter` | Error of the ball along its path, in seconds. A fast ball is a line in the picture, and its position on this line is not exact |
| `court` | Points of the court: name and pixel |
| `rallies[].ball` | `[time, u, v]` |
| `rallies[].feet` | `[time, u, v]`, the lowest point of each player |
| `rallies[].players` | `[time, name, x, z]` in metres, if the source has them. It replaces `feet` |
| `rallies[].hits` | `{ t, player, type }`, if a person or a dataset gives them. Without it, the tools find the hits. `window` gives the first and the last possible time of a hit |
| `rallies[].hits[].type` | A shot of the app: `lob`, `low`, `chiquita`, `drive`, `bajada`, `contra`, `deep`, `short`, `punch`, `bandeja`, `vibora`, `smash` or `topspin`. Also `serve`, `forehand`, `backhand`, `drop`, `other`, and `overhead` for an overhead without an exact name. The last four shots of the app also count as `overhead` |
| `rallies[].complete` | `false` if a part of the rally is not in the file |
| `rallies[].fromServe` | `false` if the rally starts in the middle of a point. Then the number of the lobs before it is unknown |

## First results
These values come from the two finals of PadelTracker100 (910 hits with a name, 963 flights with a solution). Four other cameras that also agree with the points of the court gave almost the same values.

| Item of #48 | Measurement | App | Video |
|---|---|---|---|
| 1 | Bounce of the glass, difference from the app | 0 | −0.08 (−0.12 to −0.03), 29 bounces with large errors |
| 2 | Second bounce after the back glass, compared with the same ball in the app | 0 m | 1.0 m shorter (0.8 to 1.4), 41 balls |
| 4 | Height of a serve after the bounce | 0.53 m for a heavy slice | 0.53 m (0.49 to 0.57) |
| 6 | Bounce of the floor, difference from the app | 0 | −0.02 (−0.03 to −0.01), 125 bounces |
| 6 | Friction of the floor, all low angles | 0.55 | 0.61 (0.56 to 0.69), 21 bounces |
| 6 | Friction of the floor, only the lowest angles | 0.55 | 0.72, 24 bounces |
| 7 | Highest point after the back glass, after an overhead | 1.55 m | 0.97 m (0.87 to 1.07), all overheads |
| 10 | Time of a lob in the air | 2.15 s | 2.03 s (1.91 to 2.26) |
| 10 | Speed of a fast run | 4.4 m/s | 5.6 m/s for professional players |
| 18 | Height of an overhead | 1.8 m to 2.3 m | 2.08 m (2.03 to 2.15) |
| 33 | Place of a pair that received 0, 1 and 2 lobs | 2.9, 3.6 and 4.3 m | 3.9, 4.1 and 4.3 m |
| 35 | Place of a pair at the back | 7.6 m | 7.8 m (7.7 to 7.9) |

The method has no large error of its own: in synthetic matches, the middle error is 0.01 for the floor and for the glass, and 0.05 m for the second bounce. But no person compared these values with a measurement on a court.

## What a result shows
- **Physics items** are the same for all players. A professional match can complete them. Examples are the bounce of the glass and of the floor.
- **Play items** depend on the player. The app is for a beginner. Thus a professional match shows only a limit or a sequence, and it does not complete the item. For a club match, use `--level club` with `detect.py`.
- **Mixed rows** put different shots together, such as all serves or all overheads. They show the size of a value, and they never complete an item. For an exact answer, give the `type` of each hit.
- **Coach items** ask for the best choice for a beginner. The report can show what the players do, but it never completes these items.
- **The second bounce** is a physics item only as a difference: the report simulates the same ball with the physics of the app and compares the two places. The distance itself depends on the shot, thus it is a play item.

A result needs at least 20 values. "Agrees" and "differs" use the 95% range, and not only the middle value.

## Limits
- The tools find only a part of the hits in a real video. In synthetic matches they find 80% to 90%. In the first television videos they found approximately 20%. The usual causes are a ball that a player hides, and a false object near a player. A detector that learned from padel videos can improve this.
- The tools do not give the number of hits in a rally or the part of lobs, unless a person gives the hits. The found hits are not a fair sample.
- Thus the number of values increases slowly. Use many rallies.
- One camera does not see the spin. The flight has a weak expectation for it, 0 ± 15 revolutions each second.
- A flight without a bounce gives a speed only if a person gives the hits. The places of the two players then show the distance. Without the hits, its real error in synthetic matches was two times the calculated error.
- A lob often leaves the top of the picture. Then the ball has no points there, and the detector can find a shoe or a racket.
- The names of the shots need a person. The tools know only a low hit, an overhead and a lob.
- The place of a player is the lowest point of their box. A jump makes this place incorrect.
