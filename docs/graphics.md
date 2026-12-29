# Realistic graphics: assessment and plan

The owner asked for a picture that is near to modern sports games. The app must keep its functions, its physics and its texts. This document gives the assessment, the plan, the assets and the limits. The work has six phases, with a stop after each phase.

## Assessment
We examined the picture of 27 December 2026 from ten fixed cameras. This table starts with the change that improves the picture most.

| Part | Problem | Solution | Phase |
|---|---|---|---|
| Players | Bodies from simple shapes, with visible joints | Rigged models from an artist | 3, complete |
| Light | At night, two parallel lights made long false stripes on the court. No light came from the sky or the floor | Real lamp positions, a sky photograph, soft shadows | 1, complete |
| Color | Each color went to the screen without a tone curve. Bright areas became flat | Linear light and the AgX curve | 1, complete |
| Sky | A color gradient with a drawn moon and round clouds | Sky photographs with a large brightness range | 1, complete |
| Glass | Drawn diagonal stripes and a strong blue edge | A physical glass material, brackets, bolts and marks | 2, complete |
| Court | The code makes the grass texture | A texture from a scan | 2, complete |
| Net and fence | Flat pictures of a mesh that light does not change | A mesh that receives light and makes shadows | 2, complete |
| Surroundings | Trees and houses from simple shapes, and an empty ground | Models and materials from photographs | 4, complete |

The render engine is three.js r160 with WebGL 2. We keep it. It has all the necessary functions, and a double click on `index.html` must continue to open the app.

## Plan
| Phase | Content | Status |
|---|---|---|
| 1 | Color, exposure, light, shadows, environment light | complete, no feedback yet |
| 2 | Turf, lines, glass, net, fence, metal parts | complete, no feedback yet |
| 3 | Players, clothes, rackets, ball, animation | the four players, the racket, the first-person arm and the ball are complete, no feedback yet |
| 4 | Buildings, plants, benches, adjacent courts | complete, no feedback yet |
| 5 | First-person view, markers, anti-aliasing | complete, no feedback yet |
| 6 | Quality levels with Ultra, load time, tests on more computers | complete, no feedback yet. Phones and other computers are not tested |

We did phase 3 before phase 2. The new light made the simple bodies easier to see.

## Phase 1
- **Light at night.** Four floodlights are at the visible lamp heads. Their light decreases with the square of the distance.
- **Light by day.** The sun is at its position in the sky photograph.
- **Environment light.** The app makes one environment map for each location from the sky, the ground and the blue court.
- **Soft shadows.** A shadow is sharp near the feet and soft far from the object. The size of the lamp gives the width of the edge.
- **Corner shadows.** The effect uses the depth of the picture. It also operates in the panorama view.
- **Tone curve.** The scene uses AgX. The markers, the ball path and the ball do not use it. Thus their colors do not change.

### Measurements
Time for one frame at 1920 × 1080 on an NVIDIA RTX 5070 Laptop GPU, in the club, in the first-person view. Each value is the median of 60 frames, and we did each test two times. 60 frames per second permit 16.7 ms.

| Level | Night before | Night after | Day before | Day after |
|---|---|---|---|---|
| Balanced | 3.2 ms | 3.8 ms | 2.9 ms | 3.7 ms |
| High | 4.8 ms | 7.0 ms | 3.7 ms | 4.5 ms |

"Before" is the version with the first graphics effects. The Basic level did not change.

Without a graphics card, one frame of the rooftop at night at 1280 × 720 is much slower. Balanced changed from 336 ms to 560 ms, and High from 600 ms to 1125 ms. In this condition the app stops the effects one at a time.

The ball must be easy to see. We measured the color difference between the ball and the background in 128 positions. The smallest difference increased or did not change in seven of eight scenes. In the mountains by day it decreased from 0.11 to 0.10.

## Phase 2: the court
The detailed court is part of physical light, thus the Balanced and High levels have it. The Basic level keeps the simple court. `js/court.js` contains the shapes, and `js/gfx-court.js` contains the materials.

- **Turf.** The fibers come from a scan of short grass, because we did not find a scan of artificial turf. The app gives it the blue of the court. The scan had 21 small weeds, and `tools/court.mjs` puts grass on them.
- **Sand.** There is more sand near the walls. There is less where the players run, and the fibers are flat there.
- **Glass.** The reflection of the sky becomes stronger at a small angle. The glass has a green edge, a dark joint, hand marks, dust and marks of the ball.
- **Fittings.** Each joint has a rubber strip, steel brackets and flat screws. The posts have base plates with bolts. The net post has a winch.
- **Mesh and net.** The shader calculates the part of each pixel that a wire covers. Thus the wire is round when it is near, and it does not make a moiré pattern when it is far.
- **Shadows of the mesh.** A wire is smaller than a point of the shadow map. Thus the turf calculates these shadows from the position of the lamps or the sun.

The rules of the FIP (2026) give the dimensions. A unit test compares them:

| Part | Court in the app | Rule |
|---|---|---|
| Diagonal of the mesh | 7.07 cm | 5–7.08 cm |
| Wire | 3 mm | 2–3 mm, 4 mm maximum |
| Height of the net | 88 cm in the center, 92 cm at the ends | the same |
| White tape | 5.5 cm | 5–6.3 cm |
| Net posts | 1.01 m | 1.05 m maximum |

Time for one frame at 1920 × 1080 in the club, in the first-person view, in two tests:

| Level | Night before | Night after | Day before | Day after |
|---|---|---|---|---|
| Balanced | 4.1–4.3 ms | 4.5–4.8 ms | 4.1 ms | 3.8–4.3 ms |
| High | 7.8–8.0 ms | 8.0–8.1 ms | 4.9–5.4 ms | 5.3–5.6 ms |

- **Without a graphics card**, one Balanced frame at 640 × 360 changed from 229 ms to 307 ms.
- **Shimmer.** We moved the camera slowly in eight scenes and measured the brightness changes. They are almost the same as before. The glass has more of them, in 0.06% of the pixels by day.
- **Ball.** The smallest color difference between the ball and the background increased or did not change in six of eight scenes. In the club by day it decreased from 0.14 to 0.13, and at the beach by day from 0.14 to 0.12.
- **Download.** The textures are 1.3 MB. If the file does not load, the court has smooth surfaces and the game continues.

## Phase 3: the players
The four players are models from an artist at the Balanced and High levels. The Basic level keeps the simple figures.

| Player | Model | Textures |
|---|---|---|
| You | Sports_Male_02 | full size |
| Partner | Sports_Male_04 | full size |
| First opponent | Sports_Male_03 | half size |
| Second opponent | Male_Adult_01 | half size |

- **Movement.** The simple figure continues to calculate the pose, but it is not visible. `js/human.js` moves the skeleton of the model to the joints of this pose. Thus the contact point, the steps and the timing do not change.
- **Racket hand.** It holds the end of the handle. Each finger closes until it touches the handle.
- **Free hand.** In the ready position it holds the top of the handle, below the racket head. When it releases the handle, it stays on one side of the head and does not go through it.
- **Reach.** For a backhand the chest turns with the arm. For a low ball and a smash the body leans to the ball.
- **Feet.** The toe stays on the same point of the floor while the heel goes up.
- **Clothes.** The converter removes the numbers, the stripes and the advertisements of the football shirts. The app then gives the team colors to the shirts and the shorts.
- **Transparent figure.** Your figure is transparent while you select a point. The app draws its depth first, thus the inner surfaces are not visible.

`node tests/browser/moves.js folder "" player` makes pictures of fourteen strokes and measures the pose for a right hand and a left hand. We also examined each player in 24 rallies.

| Measurement | Result |
|---|---|
| Depth of a hand in the racket head, 16 strokes and the rallies | 0 mm for the two hands of the four players |
| Speed of a foot on the floor in rallies | 0 in the median, 0.12 m/s or less in 99% of the frames, 0.62 m/s maximum |
| Fastest rotation of a bone in rallies | approximately 2340° each second, in the forearm of the opponent after a serve |
| Longest stretch of the arm, 21 312 test poses | 7% |
| Time to calculate one pose | 0.04 ms |
| Download | 3.0 MB for the four models, and 0.2 MB for the racket |

Time for one frame at 1920 × 1080 in the club at night, in two tests:

| Level | Simple figures | Models |
|---|---|---|
| Balanced | 3.5–3.8 ms | 3.9–4.2 ms |
| High | 6.6–7.3 ms | 7.1–7.6 ms |

These defects stay:
- In a very fast run (3.8 m in one second), the foot moves on the floor during the push. The rallies that we examined do not have this run.
- The faces do not move, and the eyes do not follow the ball.
- The clothes follow the skeleton. They do not move freely.
- Two players have the high socks and the studded shoes of football players.
- All players are men. The library does not have a woman in clothes for padel.

### Racket
We did not find a padel racket with a free license, thus `js/racket.js` calculates the shape. The textures come from three materials of ambientCG. The rules of the FIP (2026) give the limits:

| Dimension | Racket | Limit of the FIP |
|---|---|---|
| Length | 45.5 cm | 45.5 cm |
| Width of the head | 26 cm | 26 cm |
| Thickness of the head | 36 mm | 38 mm |
| Length of the handle | 17.4 cm | 20 cm |
| Thickness of the handle | 42 mm | 50 mm |
| Diameter of the holes | 11 mm | 9–13 mm |
| Wrist cord | present | necessary |

- **Your racket and the racket of your partner** have 62 real holes. The opponents are far away, thus the holes on their rackets are part of the texture.
- **Cord.** It has a band on the wrist and eight links to the end of the handle.
- **Color.** All rackets use one set of textures. The app gives the team colors to the two areas of the face and to the edge.
- **Free hand.** The first version had a wide throat, and the index finger went 18 mm into it. The handle is now 8 mm longer, and the hand keeps a larger distance from the throat.

### First-person arm
The arm is a part of your player model: the hand, the forearm and the sleeve. The movement does not change. In the game, the racket is farther away than a real arm can reach. Thus the shoulder is at a point out of the picture, and only the upper arm becomes longer. The hand and the forearm keep their real dimensions.

We examined nine strokes with the left hand and eight with the right hand, in pictures from real rallies.

Time for one frame at 1920 × 1080 in the club at night, in two tests. "Before" has the simple figures, the old racket and the simple arm:

| Level | View | Before | After |
|---|---|---|---|
| Balanced | first person | 3.9–4.0 ms | 4.1–4.2 ms |
| Balanced | from behind | 3.6–3.7 ms | 3.9–4.0 ms |
| High | first person | 6.9–7.1 ms | 7.5–7.6 ms |
| High | from behind | 6.6–6.7 ms | 7.6–7.7 ms |

## Phase 4: the surroundings
The new surroundings are part of physical light, thus the Balanced and High levels have them. The Basic level keeps the simple ones. `js/land.js` contains the shapes and the positions, and `js/gfx-land.js` contains the materials.

- **Trees.** A tree model has 0.4–4 million triangles. `tools/land.mjs` makes one picture of each tree, with its color, its shape, the direction of each leaf and the open sky above it. The app turns the picture to the camera and calculates the light of the lamps and the sun on it.
- **Palms.** We cut four palms out of one photograph. Their light and shadow come from the photograph.
- **Landscape.** The hills, the bay, the valley and the city are panorama photographs without their sky. At night, the app makes them dark and adds small lights.
- **Houses.** The walls have real openings with frames and shutters. Behind each window, the shader calculates a room.
- **Ground.** A plan of each location mixes three materials. It also contains the shadows of the houses and the trees.
- **Adjacent courts.** The club has two more courts with their own floodlights.
- **Sea.** The water reflects the sky, and foam moves on the beach. The foam stops if the user selects reduced motion.

Each location downloads only its own files:

| Location | Landscape | Download |
|---|---|---|
| Club | A dry mountain range with olive trees | 4.2 MB |
| Beach | A bay with palms | 3.2 MB |
| Roof | A city | 3.1 MB |
| Mountains | A valley with fir trees | 4.4 MB |

Time for one frame at 1920 × 1080 in the club, in the first-person view, in two tests:

| Level | Night before | Night after | Day before | Day after |
|---|---|---|---|---|
| Balanced | 4.7–5.2 ms | 6.1 ms | 3.8–3.9 ms | 4.7–5.0 ms |
| High | 8.0–8.4 ms | 10.0–13.0 ms | 5.2 ms | 7.1–7.6 ms |

- **Without a graphics card**, one Balanced frame at 640 × 360 changed from 316 ms to 566 ms.
- **Change of the location.** A location that the user opened before appears after approximately 0.4 s. Before this phase, the first picture needed 6.5 s in the same test. The first change from day to night still needs 27 s on the test computer, because the graphics driver prepares the shaders. Before this phase it needed 23 s.
- **Ball.** At night, the smallest color difference between the ball and the background did not change. By day it increased in the club (0.13 to 0.17) and in the mountains (0.12 to 0.13). It decreased at the beach (0.12 to 0.11) and on the roof (0.16 to 0.15).
- **Shimmer.** In the club, the brightness changes increased by 3–15% when the camera moved slowly.
- **Missing file.** If a file does not load, the simple surroundings stay and the game continues.

## Phase 5: the ball, the first-person view and the markers
**Ball** (`js/ball.js`, Balanced and High levels). The felt comes from a scan, and the seam is the curve of a real tennis ball. Seven thin layers make the short fibers. Near the player, the ball has its real size. When it touches the floor or the glass, it becomes flat for some milliseconds.

More than approximately 4 m away, the ball has one bright color. Without this change, the felt looked dark and the ball was more difficult to see.

At a distance, the ball is larger than in reality, but it is not less than approximately 6 pixels wide:

| Distance | Before | Now, at 1440 × 900 |
|---|---|---|
| 5.6 m | 1.35 times | 1.06 times |
| 9 m | 2.15 times | 1.3 times |
| 15.8 m | 3.6 times | 2.1 times |

With the Basic graphics, the ball is always a minimum of 1.2 times larger than in reality, also near the player.

A smaller ball is more difficult to see. We compared the visible area of the ball and its tail with the old ball, in eight scenes at 1440 × 900. Usually 70–95% of the area stays. In the worst frames, approximately 50% stays.

**First-person view** (`js/head.js` and `js/lens.js`, all levels).
- The picture is 80° wide in portrait and 105° on a wide screen. No small shape becomes more than 1.35 times longer in one direction. Before, this value was 2.4 on a phone in portrait.
- While the user selects a place, the camera is 1.8 m behind the eyes and 0.4 m higher. It moves in 0.6 s. With reduced motion, it changes its place immediately.
- The head moves a maximum of 7 cm with the acceleration, and it turns a maximum of 1°. When the player stands, the head moves 4 mm with the breath.
- The racket follows the view with a small delay, and it moves with the steps.
- The free hand points at the ball before a forehand and a smash. In a backhand, it holds the racket and releases it before the hit. Only the Balanced and High levels show it.
- If the user selects reduced motion in the system, the head and the racket do not make these movements.

**Markers** (`js/marks.js`, all levels). They are a part of the interface, thus the Basic level has them too.
- The flight of the ball is a thin line with a dark edge. The part behind the ball is pale.
- Without this line, a tail shows the last 0.3 seconds of the flight.
- A ring shows each contact with the floor and the glass. In the review, a ring also shows your contact point. A ring becomes pale before the ball arrives, because a yellow ball on a yellow ring is difficult to see.
- The numbers, the target and the positions have thin rings with a smooth edge.

**Anti-aliasing.** The picture already had four samples for each pixel. The new line and the rings calculate their own smooth edge.

Time for one frame at 1920 × 1080 in the club, in the first-person view, in two tests:

| Level | Night before | Night after | Day before | Day after |
|---|---|---|---|---|
| Balanced | 5.6–6.3 ms | 6.0–6.3 ms | 5.2–7.6 ms | 5.0–5.2 ms |
| High | 9.5–9.6 ms | 10.0–11.0 ms | 6.2–6.7 ms | 6.5–6.7 ms |

- **Ball.** The smallest color difference between the ball and the background increased in seven of eight scenes. In the club at night it changed from 0.16 to 0.20. In the club by day it decreased from 0.17 to 0.16.
- **Comfort.** In 24 rallies, the speed of the view did not change, and the typical acceleration of the head changed from 0.6 to 0.8 m/s².
- **Hands.** In the same rallies, no hand was in the racket head.
- **Basic level.** Without the markers and the ball, the picture is the same as in `main`.

## Phase 6: speed and load time
**The cause of the stops.** The page stopped for some seconds at the start and at the first change from day to night. The graphics driver made approximately 90 programs in one frame. This was 70–90% of each stop. The upload of the images was most of the other time.

**Background preparation** (`js/warm.js`). A change of the location, the time or the quality has these steps:
1. The app loads the files, decodes the images and makes the programs. The previous picture stays on the screen, and the rally waits.
2. It draws each object one time into one pixel. Some drivers complete a program only at its first use.
3. It shows the new picture.

If the files need more than 1.8 s, the court shows the simple surroundings first. A thin line at the top shows a preparation that is longer than 0.35 s. In its free time, the app prepares the programs for the other time of day.

**Load time.** The sky photographs are not a part of the page start now. The first files of the page decreased from 0.8 MB to 0.5 MB (compressed). The sounds load after the picture.

**Less work in the mirrors.** The mirror images use two samples for each pixel, not four, and they have hard shadows. The picture is the same, because the reflection is weak.

**Ultra level** (`fine` in `js/gfx.js`). It has all effects of High with more detail: 32 samples for a soft shadow, larger shadow maps, sharper mirrors, eight samples for each edge and up to 8.3 million pixels. On a usual screen the difference is small. If the computer is too slow, Ultra becomes High first.

### Measurements of phase 6
We measured in Chrome for Windows without a window, with an empty profile, at 1804 × 977 in the club. Each value is from one test.

| Computer and level | Full picture before | after | Longest stop at the start before | after | Longest stop at the first night before | after |
|---|---|---|---|---|---|---|
| AMD 890M, Balanced | 3.8 s | 3.1 s | 0.8 s | 0.2 s | 1.9 s | 0.1 s |
| AMD 890M, High | 4.9 s | 3.7 s | 1.4 s | 0.3 s | 3.8 s | 0.1 s |
| RTX 5070, Balanced | 6.3 s | 5.0 s | 0.9 s | 0.7 s | 2.2 s | 0.2 s |
| RTX 5070, High | 8.9 s | 7.2 s | 2.0 s | 0.5 s | 5.7 s | 0.4 s |

- The court without the full surroundings was visible 0.5–1.2 s earlier before this change, but the page then stopped.
- The first change to the night still needs time: 1.2–3.7 s. The page operates during this time.
- The RTX 5070 needs approximately 2.5 s to start in this test before the page draws its first text. This is not a part of the app.

Time for one frame in the club:

| Level | AMD 890M night | AMD 890M day | RTX 5070 night | RTX 5070 day |
|---|---|---|---|---|
| Basic | 2.4 ms | 4.7 ms | 1.3 ms | 1.0 ms |
| Balanced | 7.0 ms | 8.9 ms | 2.9 ms | 3.2 ms |
| High | 12.9 ms | 13.2 ms | 5.9 ms | 6.6 ms |
| Ultra | 19.3 ms | 15.4 ms | 7.6 ms | 6.9 ms |

60 frames per second permit 16.7 ms. The values change by up to two times with the clock speed of the chip.

## Assets
| Asset | Source | License | Status |
|---|---|---|---|
| Dusk sky | [Aarfontein Dawn](https://polyhaven.com/a/aarfontein_dawn), Poly Haven | CC0 | in the app |
| Day sky | [Kloofendal 48d Partly Cloudy](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky), Poly Haven | CC0 | in the app |
| Players | Sports_Male_02, Sports_Male_03, Sports_Male_04 and Male_Adult_01, [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) | MIT | in the app |
| Racket surfaces | [Fabric004](https://ambientcg.com/view?id=Fabric004) (carbon), [Rubber004](https://ambientcg.com/view?id=Rubber004) (rough surface) and [Leather026](https://ambientcg.com/view?id=Leather026) (grip), ambientCG | CC0 | in the app |
| Turf | [Grass005](https://ambientcg.com/view?id=Grass005), ambientCG | CC0 | in the app |
| Dirt on the glass | [Fingerprints001](https://ambientcg.com/view?id=Fingerprints001), [SurfaceImperfections003](https://ambientcg.com/view?id=SurfaceImperfections003) and [SurfaceImperfections013](https://ambientcg.com/view?id=SurfaceImperfections013), ambientCG | CC0 | in the app |
| Tape of the net | [Fabric061](https://ambientcg.com/view?id=Fabric061), ambientCG | CC0 | in the app |
| Felt of the ball | [Fabric034](https://ambientcg.com/view?id=Fabric034), ambientCG | CC0 | in the app |
| Trees and bushes | [island_tree_01](https://polyhaven.com/a/island_tree_01), [island_tree_02](https://polyhaven.com/a/island_tree_02), [jacaranda_tree](https://polyhaven.com/a/jacaranda_tree), [fir_sapling_medium](https://polyhaven.com/a/fir_sapling_medium), [othonna_cerarioides](https://polyhaven.com/a/othonna_cerarioides), [searsia_lucida](https://polyhaven.com/a/searsia_lucida) and [potted_plant_01](https://polyhaven.com/a/potted_plant_01), Poly Haven | CC0 | in the app |
| Palms | [Oasis of Mara 05](https://commons.wikimedia.org/wiki/File:Oasis_of_Mara;_Twentynine_Palms,_CA_-_05.jpg), Robb Hannawacker, National Park Service | Public domain | in the app |
| Bench, table, chair and rocks | [Modular Street Bench](https://polyhaven.com/a/modular_street_seating), [outdoor_table_chair_set_01](https://polyhaven.com/a/outdoor_table_chair_set_01) and [namaqualand_boulder_02](https://polyhaven.com/a/namaqualand_boulder_02), Poly Haven | CC0 | in the app |
| Landscapes | [kiara_5_noon](https://polyhaven.com/a/kiara_5_noon), [spiaggia_di_mondello](https://polyhaven.com/a/spiaggia_di_mondello), [alps_field](https://polyhaven.com/a/alps_field) and [homecoming_center_rooftop](https://polyhaven.com/a/homecoming_center_rooftop), Poly Haven | CC0 | in the app |
| Ground, walls and roofs | [Ground079S](https://ambientcg.com/view?id=Ground079S), [Ground080](https://ambientcg.com/view?id=Ground080), [Ground037](https://ambientcg.com/view?id=Ground037), [Grass004](https://ambientcg.com/view?id=Grass004), [PavingStones136](https://ambientcg.com/view?id=PavingStones136), [PavingStones128](https://ambientcg.com/view?id=PavingStones128), [PaintedPlaster017](https://ambientcg.com/view?id=PaintedPlaster017), [RoofingTiles006](https://ambientcg.com/view?id=RoofingTiles006), [RoofingTiles003](https://ambientcg.com/view?id=RoofingTiles003), [Planks037A](https://ambientcg.com/view?id=Planks037A), [WoodSiding008](https://ambientcg.com/view?id=WoodSiding008), [ThatchedRoof001A](https://ambientcg.com/view?id=ThatchedRoof001A), [Facade018A](https://ambientcg.com/view?id=Facade018A) and [Facade019A](https://ambientcg.com/view?id=Facade019A), ambientCG | CC0 | in the app |

`tools/land.mjs` makes the files in `js/land/` from the original files. They are 8.7 MB in total.

`tools/court.mjs` makes `js/court-maps.js` from the original files of the turf, the dirt, the tape and the felt.

`tools/racket.mjs` makes `js/people/racket.js` from the original files of the racket surfaces.

`tools/people.mjs` makes the files in `js/people/` from the original files. The app loads them only when physical light is on.

`tools/skies.js` makes `js/skies.js` (light data) and `js/sky/` (0.5 MB of photographs) from the original files.

### Assets that we do not have
**Players.** We looked for models that a public repository can contain.

| Source | License | Result |
|---|---|---|
| [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) | MIT | Four models are in the app. They have 7440–9534 triangles, 80 bones and textures of 2048 × 2048 |
| [MakeHuman](https://static.makehumancommunity.org/about/license.html) | CC0 for exported models | The second option. An artist must make the clothes |
| Mixamo | Terms of Adobe | Not recommended. We did not find a clear permission to publish the files in a repository |
| A purchased model | Different for each shop | The best quality. Most licenses do not permit a public repository |

A purchased or ordered model must have these properties:
- glTF 2.0 or FBX, with a humanoid skeleton that includes the fingers.
- 15 000–30 000 triangles, and a second version with approximately 5 000 triangles.
- Color, normal and roughness textures of 2048 × 2048 for the body, the head and the clothes.
- Separate materials for the skin and the clothes, so that the team colors can change.
- A written permission to publish the files.

**Padel racket.** The shops CGTrader and TurboSquid sell models. The licenses that we saw do not permit a public repository. Poly Haven has no padel racket. A purchased or ordered model must have these properties:
- The dimensions in the table above, and the origin at the hand.
- 5 000–10 000 triangles, and a second version with approximately 1 000 triangles.
- Color, normal and roughness textures of 1024 × 1024, without a brand.
- A written permission to publish the files.

**Padel animation.** We did not find free motion capture of padel strokes in BVH or FBX format. The current movements know the contact point and the steps. Thus the plan is to move the new skeleton with them.

**Artificial turf.** Poly Haven and ambientCG gave no result for this material. The app uses a scan of short grass. A better source is a photograph of a real court, or a purchased material. The photograph must show approximately 1 × 1 m from above, in soft light.

**Palm.** We found no realistic palm model with a free license. The palms from the photograph always show the same side. A purchased model must have leaves with transparency and a written permission to publish the files.

**Padel bag.** Poly Haven has no sports bag. Thus the benches are empty. The model must have 2 000–5 000 triangles, textures of 1024 × 1024 and no brand.

## Limits
- The picture is not photorealistic. The trees do not move in the wind, and the trees turn to the camera.
- There are no people around the court.
- From high above the roof, the near city is simple.
- The app has only one dusk sky and one day sky for the four locations.
- The small lamps of the location do not make shadows.
- At night, the environment light is stronger than in the photograph. Without this change, the shadows were almost black.
- We examined only still pictures. We did not examine the soft shadows in motion.
- We did not do tests on a mid-range graphics card, on a phone or in Safari on a real device.
