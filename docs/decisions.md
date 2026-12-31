# Decisions

Do not change these decisions without a reason. Add new decisions to this document.

## Decisions of the owner
| Decision | Reason |
|---|---|
| Four stages, with a stop after each stage | It is expensive to change the controls at the end |
| A computer is the primary device | The keyboard and the mouse are more important than the phone |
| The left hand is the default, and a setting can change it | The hand changes the best position, the middle forehand and the texts |
| The user selects a point and does not move the player with keys | The app trains the decision, not the speed of the fingers |
| Three points with keys | A free click was slow |
| A separate drill for the back glass. On 28 December 2026 this replaced the opposite decision | The bajada and the contrapared start from the back glass |
| Contrapared has no aim and no new controls. Its result is random | In a real game this shot is an emergency, and nobody can aim it well |
| A first-person view that looks natural. On 29 December 2026 this replaced the wide view (140°, then 125°) | The wide view looked like a camera lens, most of all on a phone |
| The view switch is an icon and is not on the court | It covered the top of the screen in full screen |
| A new design from a brief | Refer to [design.md](design.md) |
| A light neutral base, graphite text, a blue accent and soft score colors | The material must get the attention, not the interface |
| The easy level with the ball path is the default | A beginner sees where the ball goes |
| Five levels join the hint and the tempo, and there is a custom level | The levels increase the difficulty in small steps |
| Numbers stay on their points, and "me" is translucent | Numbers at a distance from their points were not clear |
| A long rally has a maximum of five hits for each side. A winner or a fault can end it early | On 28 December 2026 the owner asked for longer play |
| In a long rally, a short mark after each hit and the full review at the end | The review does not stop the rally |
| In a long rally, approximately 3 of 4 balls come to the user | The user makes many decisions, but the partner also plays |
| In a long rally, the opponents adapt to repeated lobs. The scores in the other drills do not change | Without this rule, the lob is almost always the best shot from the back |
| The strength of the opponents is a separate setting of the long rally | A level changes only the hint and the tempo |
| All documents are in English and use ASD-STE100 | Refer to [writing.md](writing.md) |

The owner did not give an opinion on these subjects: the court side, the accuracy of the scores, the glass bounce, the better view and the "Real time" tempo.

## Decisions of the developers

### Technology
- **Static files without a build.** The app uses plain `<script>` tags, and three.js r160 is in `vendor/`. A double click on `index.html` opens the app.
- **The app calculates the full rally before it starts.** The scene uses only the time. Thus the replay can move back, and the tests do not use a browser.
- **Physics.** The step is 1/240 s. The model includes air drag, spin and friction. The floor bounce obeys the FIP standard. The glass value (0.78) is an estimate, because we did not find measurements.
- **Court dimensions and serve rules** come from the 2017 regulations. We could not get the text of the 2026 edition.
- **Panorama** (`js/lens.js`). A usual camera stretches the edges at more than 100°. The vertex shader calculates a different projection, so one camera is sufficient. The view from behind uses the Panini projection, which corrects only the sides. The first-person view also corrects the top and the bottom, because a phone in portrait has a high picture. The formula is also in the shaders of `js/scene.js`, `js/gfx-ao.js` and `js/gfx-light.js`. Change them together.
- **The render target** uses the `isXRRenderTarget` flag and the `RGBA8` format, so that three.js writes sRGB. Examine this code when you update three.js.
- **The app decreases the sharpness** when the frames are slow (`World.adapt`).
- **Full screen.** The app compares the window with the screen, because the browser does not report the F11 key.

### Game
- **Three tempos.** "With pauses" stops the ball two times. The second stop has two steps: the shot and the target. "Slow motion" uses 0.4 of the real speed. "Real time" uses the real speed.
- **Physics gives the correct answer.** The score is the contact quality multiplied by the value of the position. If the difference between two options is 0.07 or less, the two options are correct.
- **The user always selects from three shots.** The situation selects the set (`SITUATIONS` in `drills.js`). A fourth button is too much for a beginner and for a phone.
- **A shot can have its own rules for the contact** (`fit` in `SHOTS`). A high ball after the glass is bad for a low ball, but good for a bajada. The lob, the low ball, the drive and the bajada use such rules.
- **A test keeps the advice on one fixed ball of each type** (`tests/shots.test.js`). Thus a new shot cannot change the other situations by accident.
- **Incorrect points** look possible, but they are a minimum of 20% worse than the best point. Their sequence is random.
- **The body is an obstacle.** The player cannot hit a ball that goes through the body.
- **In defense, it is better to let the ball touch the glass.** An early shot gets a factor of 0.82. The LTA calls an early shot a usual error.
- **At the net, a deep ball has more value than a short ball.** The theory showed that the initial model was incorrect.
- **"Back glass" has four balls. For the normal ball and the close ball, the depth of the bounce makes the difference.** The physics gives this result: the best position for a ball at the foot of the glass is approximately 1.4 m nearer to the net. We found no measurements. The LTA only tells the player to stand nearer to the glass for a slower ball.
- **The high ball of the drill comes from an overhead of the opponent.** We first tried a slow, high ball. It stayed near the glass, and a lob or a low ball was better than the bajada. A hard overhead comes off the glass at the height of the shoulder and approximately 5 to 7 m from the net. There the bajada is the best answer.
- **Off the glass, the contact score has two good heights: the waist and the shoulder.** Before this change, it had only the waist, and the app told the player to hit a high ball before the glass. The second height is only for the bajada. The other shots keep their old rule (`GROUND`).
- **The bajada replaces the drive in the set, and only for a high ball off the glass.** For a lower ball, the set does not change. In the drills with a lob, the bajada also appears if the ball comes off the glass high.
- **Without pauses, the buttons show the shot that a press gives.** The buttons first show the shot for the best contact that is still ahead. From 0.2 seconds before that contact, the app calculates the contact of a press at this moment. A much earlier press can give a different shot. We accept this, because names that change four times in one second are worse. The first version used only the height of the ball. Then the button showed the bajada, but the player hit a drive after a lob.
- **The speed, the error and the best height of the bajada are estimates.** [PadelBrowser](https://www.padelbrowser.com/blog/how-to-play-off-the-back-wall-in-padel) recommends a height from the waist to the shoulder, a contact in front of the player and a compact swing. It also recommends the middle or the feet as the target. We found no measurements.
- **Before the bounce, the buttons do not show the bajada or the contrapared.** Without pauses, the name of the bajada told the user too early that the ball comes off the glass high. The drill trains the user to read the ball.
- **The target of the bajada is low, between the opponents.** The review does not compare targets near the side fence. With 100 hits for each target, the fence and the middle have almost the same value (0.66 and 0.63). The review uses only 24 hits, so luck frequently selected the fence, and the theory looked incorrect.
- **The contrapared appears only for a ball that is behind the player and near the glass.** It then replaces the drive (`late` in `SITUATIONS`). The score of such a contact is less than half of the score of a good contact. Thus the contrapared never wins if a normal hit is possible.
- **The contrapared has no target step.** The player hits immediately after the selection of the shot. The target controls do nothing, and the court shows no target. The score is for the decision, not for the result of the hit.
- **We examined the values of the contrapared with 200 hits for each ball.** The review in the app uses 24 hits, and this number was too small to select the values. With 200 hits, the first values were not better than a lob. The current values are better than a lob in all 30 rallies of the sample. Approximately 1 of 8 hits is a fault, and the opponents smash approximately 1 of 4 hits.
- **In the drill, the player hits a contrapared approximately 2.5 m from the glass.** [Padel Rules](https://padel-rules.pages.dev/techniques/contrapared) says to stand 30 to 50 cm from the glass, but it writes about deep balls that keep the player at the glass. In our drill, the player is forward and runs after a fast ball. The player reaches a point 2.5 m from the glass 0.1 s after the ball, so a hit behind the body is possible. The player reaches a point 0.5 m from the glass 0.27 s after the ball, which is too late. The ball has approximately the same height, 0.65 to 0.8 m, which agrees with the source (the height of the waist).
- **The own glass is permitted, but not the own fence.** [Padel Rules](https://padel-rules.pages.dev/techniques/contrapared) gives this rule and refers to rule 13 of the FIP. We could not open the text of the FIP. The page recommends an open racket, a short swing and controlled power. A different page recommends a low, soft hit. We follow the first page, because in our physics a soft hit does not reach the net. The speed and the error of the shot are estimates.
- **The topspin smash appears only for an overhead less than 4.5 m from the net** (`near` in `SITUATIONS`). There it replaces the vibora, also in its position on the screen. Thus a user who selected the smash early still hits a smash. The other overheads keep their set, and all other balls keep their scores.
- **Until the highest point of a lob, the buttons do not show the topspin smash.** Its name shows that the lob is short. The user must read the depth.
- **The theory recommends the topspin smash straight ahead for a short lob.** In our physics, a hit across the court touches the side glass and often goes to the opponents. Thus the review does not recommend this target (`dir` in `SHOTS`), also in the few rallies in which it has a good score. If the user selects this target, the score is for the real flight of the ball. The quiz accepts the flat smash also, because it is simpler.
- **The theory gives no distance for the selection between a flat smash and a topspin smash.** [PadelBrowser](https://www.padelbrowser.com/blog/how-to-hit-a-smash-in-padel) recommends the flat smash for the shortest lobs. Other pages do not agree with each other. In our physics, the distance has no effect on the selection. A rule that the drill does not confirm is bad advice.
- **The speed, the spin and the error of the topspin smash are estimates.** The sources say that it is slower and more difficult than a flat smash. We found no measurements.
- **A bandeja and a vibora are best at a height of 1.8 m, between the eyes and the forehead** (`EYES` in `js/drills.js`). [LTA Padel](https://www.ltapadel.org.uk/play/padel-tips-and-techniques/overheads-bandeja-and-the-smash/) says "approximately eye height". [The Padel School](https://thepadelschool.com/post/how-to-fix-your-bandeja) says "forehead or eye level". Before, all overheads were best at 2.3 m, so the drill did not agree with the lesson. A smash keeps the height of 2.3 m.
- **The distance from the net selects the best height of an overhead** (`NEAR`). Less than 4.5 m from the net, the player attacks at the highest point. Farther back, the player lets the ball drop to the height of the eyes.
- **A lob in the air is an overhead down to 1.3 m, and other balls down to 1.65 m** (`LOW` and `OVER`). A lob falls approximately 0.4 m in 60 ms. Without this rule, a press at the best moment gave a volley, but the button showed a bandeja. A hit at this low height has a low score. If the user presses more than approximately 20 ms after the best moment, the app can still give a volley or a miss.
- **The fastest flat smash is 31 m/s (112 km/h).** Before, it was 28 m/s, and a smash between the opponents had a score of only 0.5. [A study of 44 players](https://hrcak.srce.hr/en/227742) measured 104.5 ± 10 km/h for amateurs with opponents and 124.6 ± 9 km/h without them. The abstract does not say if these smashes were flat. We read only the abstract.
- **The flat smash and the topspin smash have almost the same score for a short lob.** The flat smash goes between the opponents, and the topspin smash goes straight ahead. The review accepts the two shots, as the quiz does. It does not call one of them the safest choice.
- **The fastest vibora is 19 m/s (68 km/h).** Before, it was 22 m/s, and with 200 hits for each shot the review never accepted it for a medium lob. But the quiz accepts the bandeja and the vibora for this ball. [Padel Rules](https://padel-rules.pages.dev/techniques/vibora) says that the vibora is a shot with spin and not with power. [Pelotista](https://pelotista.com/blog/padel-vibora-shot-explained) recommends it for a lob that is short enough to attack, but not behind the service line. Now, in the drill "Overhead", it is an equal answer in front of the service line, and the bandeja is better behind it. With 200 hits, the vibora is never better than the bandeja, at 18 m/s and at 19 m/s. With the 24 hits of the review, luck sometimes makes it the best answer. This occurs less frequently at 19 m/s (3 of 24 balls) than at 18 m/s (8 of 24 balls), so we selected 19 m/s. We read only the text that a search showed from these pages. The speed is an estimate.
- **In the drill, the vibora is an equal answer, not a better one.** The sources call the bandeja the usual shot, and the vibora the shot for a player with good balance. In a long rally this is different: the vibora was the best answer for all 26 overheads of 120 rallies, and the review accepted the bandeja for only 8 of them. There the opponents are not at the back glass. The lesson does not say this, so issue [#75](https://github.com/henrykp/second-glass/issues/75) examines the difference.
- **The review does not compare short targets for the vibora.** In our physics, the vibora and the bandeja have a higher score for a target 4.5 to 5.5 m from the net. But the sources recommend a deep target near the side wall.
- **The hard volley keeps its score.** [LTA Padel](https://www.ltapadel.org.uk/play/padel-tips-and-techniques/volleys/) and [PadelBrowser](https://www.padelbrowser.com/blog/how-to-hit-a-volley-in-padel) recommend a block for a fast ball. For a slow ball at a comfortable height, they recommend a firm volley, an angle or a short ball. The scores agree: for such a slow ball, the hard volley is an equal answer. But the balls in the drill "At the net" have a speed of 10 to 15 m/s, so there the deep volley is better.
- **The drive keeps its score.** The sources call the lob the usual answer to a pair at the net. They recommend a drive if the opponents come to the net slowly, or for a weak serve. In the drills with a drive, the opponents are at the net or on their way to it. For a weak serve, the chiquita is better. The drive stays in the set, because the user must learn when not to use it.
- **The chiquita appears only less than 7.4 m from the net, and only if the opponents are at the net** (`step` in `SITUATIONS`). There it replaces the low ball. The three shots are then clear: over the opponents, at their feet, or hard.
- **There is no chiquita after two walls.** The theory recommends the lob from the corner, and the two sources recommend the chiquita only for a comfortable ball.
- **The score of a ball at the feet includes the move to the net** (`FORWARD` in `js/drills.js`). An opponent must lift this ball. The score is higher if our pair can walk most of the distance before the opponent touches the ball. A slow ball gives more time than a fast ball.
- **Only the shots after which the pair goes forward get this part of the score** (`go` in `SHOTS`). The hit must be less than 7.4 m from the net. Thus the score agrees with the movement on the court, and the other shots keep their old scores.
- **The review recommends a chiquita only across the court or to the middle** (`dir` in `SHOTS`), as the theory says. The targets down the line have almost the same score, and with 24 hits, chance selected them in some rallies.
- **After a chiquita, the two players go forward.** The sources do not agree. One source recommends an immediate move, and a different source warns about it. The theory tells the user to go forward and to stop before the opponent hits.
- **The speed and the error of the chiquita are estimates.** [PadelBrowser](https://www.padelbrowser.com/blog/how-to-hit-a-chiquita-in-padel) and [Padel Rules](https://padel-rules.pages.dev/techniques/chiquita) give no speed.
- **After a lob over the head, the opponents go to the net** (`up` and `COME` in `js/drills.js`). The lesson about the lob tells our pair to do the same. Before, the opponents stayed at the back glass. The review then accepted no lob as the answer to a lob behind the partner, but the lesson recommends it. The start after 1.2 s and the speed of 3 m/s are estimates. The drill does not offer a chiquita after this lob, because our pair lost its places.
- **While the partners change sides, a ball that the opponents touch early is worth up to 25% less** (`swap` and `SWAP`). A part of the court is open until the partners are in their new places, after approximately 1.5 s. Thus the lob is the best answer to a lob behind the partner, as the lesson says. The two values are estimates.
- **The ball for the lob behind the partner is best after the glass** (`best: 'glass1'`). The lesson lets the ball bounce, because the two partners must have time to change sides.
- **The timing advice for a set depends on its balls** (`timing` in `js/coach.js`). It uses only the balls with a weak timing score. The most frequent best moment of these balls selects the text.
- **The tip for a wide volley does not name a foot.** [LTA Padel](https://www.ltapadel.org.uk/play/padel-tips-and-techniques/volleys/) recommends the opposite foot for a volley, but it does not write about a wide volley.
- **The lesson does not promise more time after two walls.** In our physics, the ball is as slow as after one wall. [PadelBrowser](https://www.padelbrowser.com/blog/how-to-play-off-the-back-wall-in-padel) does not write about its speed.
- **A medium lob and a first volley are only balls that the player can hit in the air** (`best: 'air'`). Before, 30 of 100 medium lobs came too fast and too deep. The best position was then near the glass, but the lesson says to keep the net. The drill has a different ball for this: the lob behind the player.
- **In two balls, a hit after the bounce or the glass is worth 45% less** (`hold` and `LEAVE` in `js/drills.js`). The reason is that the opponents get the net. These balls are the medium lob and the first volley. With 25%, the review still praised some of these hits. The other balls do not use this rule. For example, the lessons let the ball bounce for a deep lob and for a lob behind the partner. We selected this value ourselves.
- **"Back glass" uses only rallies that agree with its advice** (`best`, `stand` and `ball` in `BACKS`). Without this rule, the review tip and the best position did not agree in some rallies.
- **A long rally is a chain of exchanges, and each exchange is a rally of the old type.** Thus the positions, the scores, the tips and the review are the same as in the other drills. This is an exception to "The app calculates the full rally before it starts": the next ball depends on the shot of the user. The app calculates it in small parts while the ball flies.
- **The opponents use the balls of the other drills** (`BALLS` in `js/long.js`). The places of the two pairs select the possible balls. A ball must be possible for the user or for the partner. If the app does not find one, it uses a simple ball. The fast ball behind the back is not in the table, because almost no place of the pair permits a good hit of it.
- **The serve of the opponents always starts the rally.** The app does not have a serve of the user. The opponents do not make a fault on the return, because then there is no rally.
- **A pair at the net stays at the net after its hit.** From the back, the pair goes forward after a good lob or chiquita. It also goes forward after a ball that sends the opponents to their glass (`after` in `js/long.js`).
- **After each lob, the opponents wait 0.7 m deeper, and the next deep lob is worth 0.15 less** (`waitZ` and `READY`). Two lobs are the maximum. Each other shot removes half of a lob from their memory. We selected these values by trial.
- **The strength of the opponents changes their reaction, their speed, their reach, their faults and their choice of balls** (`FOES`). Medium opponents have the limits of the other drills. The other values are estimates.
- **In a long rally, a fault gets a second attempt with a different scatter** (`hitBall`). With one attempt, a good shot was a fault in approximately 1 of 8 rallies of the test, and the rally ended early. The review shows the chance for one attempt, as in the other drills.
- **The score of a long rally has two parts.** The mean of its hits is 90%. The other 10% is the part of the hits after which the pair had the net. Who wins the point does not change the score. A rally with one hit has no score for the net.
- **The tour does not use the long rally.** The steps of the tour explain one ball and a set of ten. During the tour, the skill map recommends a different drill.
- **"Double glass"** uses only rallies in which the best shot is after the second wall.
- **The partner** is always right-handed. In fast tempos the partner plays without your input.
- **The camera** points at the net. It turns only when the ball is near the edge of the frame. During a pause it points at the ball.
- **On a phone in landscape, the decision is at the side of the court.** A panel below the ball covered the places, the opponents and frequently the ball. Now the panel is at the right, near the thumb. The menu is a narrow column at the left, and the map and the score are adjacent to it. As in portrait, the menu has no button for the location, because there is no space for it. The condition is a maximum height of 500 px, not a width, because many phones are wider than 860 px in landscape. It is in `css/app.css`, `js/main.js` (`LOW`) and `js/tour.js`. Change them together.
- **In a window from 861 to 1180 px wide, the panel uses all the space beside the map.** In the middle of the court, its buttons were too narrow, and some choices were behind other buttons. The panel does not move between two balls, because the side of the map is a setting ([#80](https://github.com/henrykp/second-glass/issues/80)).
- **The first-person view is 80° wide in portrait and 105° on a wide screen.** Before, it was 115–127° wide, and the owner said that it did not look natural. The wide view also did not help: 69% of the places to stand are beside the player or behind.
- **The camera goes 1.8 m back while the user selects a place** (`BACK` in `js/lens.js`). It returns to the eyes before the hit, because from behind the arm becomes much too long. In slow motion it returns after the selection, or before the first moment when the user can hit the ball. In a long rally it does this again for each ball, if there is sufficient time. In real time it stays at the eyes: the flight takes approximately 1.4 s, and one more camera movement does not help.

### Interface
- **A set has 10 rallies.** Thus the practice has a goal, a result and a comparison. A set of long rallies has 3, because ten long rallies can have 50 decisions.
- **A repeated ball does not change the score.** If it did, users could learn the ball and get a high score.
- **The review opens only the weakest part.** It is easier to remember one correction than four.
- **The menu is on the left.** The browser bar at the top does not cover it in full screen.
- **The court diagram is opposite the player,** because the ball comes from the side of the player.

### Color
- **Each color has one meaning.** Before this change, yellow had four meanings.
- **The blue accent is only in the interface.** The court is a different, muted blue.
- **The court colors are the same** in the diagrams, on the map and on the 3D court. The theme does not change them.
- **An error is pink.** Red is too strong, and orange is the color of the opponents.
- **The dark theme does not change the time of day.** It only makes the picture slightly darker.
- **Each theme has its own contrast and saturation settings.** The system settings are the default.

### Ball, movement and speed
- **The floor removes 75% of the ball slip** (`grip` in `physics.js`). Before this change, too much backspin stayed after the glass, and the second bounce was incorrect. We adjusted the value by behavior, because we did not find measurements.
- **The app calculates the contact in the step.** Thus the ball does not become slow near a surface.
- **A ball far away is larger than in reality, but only as much as necessary** (`scale` in `js/ball.js`). Before, it was 9–12 pixels wide from 5 m to 16 m, and the owner found it too big. A real ball is only 2–3 pixels wide at the other end of the court. Now the ball has its real size until it is approximately 6 pixels wide. In the review and in a small window it keeps the old size. Near the floor and the glass, the app moves it into the court so that it does not sink.
- **The feet do not slide.** The app knows all steps before the rally starts.
- **At the hit, the racket points at the target.** The user reads this signal. Do not remove it.
- **The shot calculation gives the side of the swing** (`fh`). The ball position in each frame does not change it.
- **A late swing is faster, but it is always complete** (`phaseOf` in `figures.js`). Without pauses, the player moves the racket back early (`getReady` in `main.js`).
- **The backhand after a bounce ends in front of the body.** The free arm stays low and behind. Before this change, the forearm went up at the hit and the racket crossed the face.
- **A hand is always in front of its elbow.** The owner gave this rule. The front is the direction of the chest. The function `elbow` in `figures.js` turns the elbow back until the rule is true. The smoke test measures 72 strokes.
- **The free arm balances the racket.** In a backhand, the free hand releases the racket before the hit, and the arm opens to the side. [Padel Addict](https://www.padeladdict.com/consejos-para-hacer-la-volea-de-reves/) also tells the player to extend the free arm for balance. The arm leans with the body. Thus the elbow does not go in front of the chest when the body leans to a low ball.
- **The arms do not go through the body.** In a backhand, the racket goes back in front of the stomach. The smoke test measures 36 swings.
- **On the run and in all backhands, the elbows point down** (`drop` in `figures.js`). The owner saw that they were too high at the end of the swing. The lob ends high, the drive ends to the side, and the low ball ends in front of the body.
- **The opponent keeps the ball in front and to the side** (`replyFrom` in `drills.js`). This changes only the picture, not your score.
- **`Figure.update` limits the speed** of the free hand, the elbow and the racket. The limit is off when the user moves the replay.
- **Settings identify the opponents by position:** left of you and right of you. The diagonal opponent always serves. The hand changes the position of the opponent and the racket, but not the power or the accuracy.
- **Materials and shadows are simple,** because this makes the frames faster.

### Serve spin
- **Only the drills have spin.** The theory uses a plain serve.
- **The spin values come from tennis:** 30–38 rev/s for a heavy slice and 28–38 rev/s for sidespin. We did not find measurements for padel.
- **Direction of sidespin.** A right-handed server moves the ball to their left. A left-handed server moves it to their right. The physics gives this result, but the sources do not agree. Thus the review tells only about the current ball.
- **The review compares the ball with the same serve without spin.**
- **The name of the spin shows only with a hint about the ball.** Without a hint, the user must read the racket.

### Markers and locations
- **The "me" marker is not larger than the partner marker, and it is transparent.** The owner did not accept a large light circle.
- **The court is blue in all locations.** Thus the ball is easy to see, and the court agrees with the diagrams.
- **At night, two lights make shadows, not four.** Four lights make the frame too slow.
- **The location and the time of day do not depend on the theme.**
- **The steps come from padel guides.** Refer to [footwork.md](footwork.md).

### Graphics
- **The effects do not hide the ball.** We compared the ball with the background in all locations, by day and by night. On the court, the ball stays as easy to see as before.
- **Only light sources and the ball have bloom.** White lines, shirts and numbers do not have it. The owner asked for "SO emissive bloom", and we read this as selective bloom.
- **The court floor does not have a mirror image.** A real court is not a mirror. The floor has only a weak shine from the lamps or the sun.
- **A maximum of two glass walls show a mirror image.** The app selects the walls that you see best.
- **Physical light uses the positions of the visible lamps.** Four lamps make shadows at the Balanced and High levels. The Basic level keeps two lights, because it must be fast on a slow computer.
- **The materials change only while the effect is on.** Thus the Basic level gives the same picture as before.
- **The tone curve is in the material shader and not at the end of the frame.** Thus the edges stay smooth, and the markers can keep their exact colors.
- **The ball does not use the tone curve.** With the curve, its yellow became pale and the ball was more difficult to see.
- **The paint of the court is darker in physical light.** The tone curve makes blue pale. This change keeps the court near the color of the diagrams.
- **The sunset is at the side of the court.** A bright sky behind the opponents makes the ball more difficult to see.
- **The sky photographs are base64 text in a js file.** The reason is the same as for the sounds. The same rule applies to the player models.
- **The player models use the pose of the simple figure.** That pose knows the contact point, and the tests examine it. We did not find free motion capture of padel strokes.
- **The Basic level keeps the simple figures.** A slow computer does not load the model.
- **The hand holds the end of the handle.** Padel players hold the racket in this position, and the arm can reach the ball without a stretch.
- **The free hand holds the top of the handle.** The throat of the racket is small, and a finger in it looks like an error.
- **The detailed court is a second court, not a change of the first.** The Basic level must keep its picture and its speed.
- **A formula draws the mesh and the net, not a picture.** A picture of a thin wire makes a moiré pattern when it is far.
- **The turf keeps the blue of the diagrams.** The first version had more sand and became pale purple. Then the court did not agree with the diagrams.
- **The dirt on the glass is weak.** The user must see the ball and the players behind the glass.
- **The ball is felt near the player and one bright color far away.** The user must see the ball first. The felt is dark at a distance.
- **The markers are the same at all levels.** They are a part of the interface, not of the graphics. The Basic level keeps its old court, ball and arm.
- **The flight of the ball is a line, not points.** A line is easier to follow, and rings show where the ball touches the floor and the glass. The points also showed the speed, and the line does not. During the rally the line is approximately 30% thinner than in the review, because the ball must be wider than its line. On a phone the ball and the line keep their old size.
- **Without the flight line, the ball has a tail** (`comet` in `js/scene.js`). The owner asked for it. It shows the last 0.3 seconds of the flight. It does not show the next bounce, because the user must read the ball. It also makes the smaller ball easier to find.
- **The head moves only a small distance.** Large movements can make the user feel sick. The app obeys the reduced motion setting of the system.
- **The free hand is out of view in the ready position.** The racket is at the side of the picture so that it does not hide the court, and the free hand cannot reach it there.
- **Trees are pictures with real light, not models.** They stand more than 10 m from the player. A tree model has millions of triangles, and the browser cannot draw them.
- **The landscape is a photograph without its sky.** The app keeps its own sky, because the light of the court comes from it.
- **The surroundings are a second set, as the court is.** The Basic level keeps its picture. If a file does not load, the user still sees a location.
- **Each location has its own files.** The user downloads only the locations that they open.
- **The app keeps the shaders when the location changes.** The graphics driver needs seconds to prepare them again.
- **The app calculates the racket shape.** We did not find a model with a free license. A racket is a hard object with known dimensions, and a test compares them with the rules of the FIP.
- **The first-person arm is a part of the player model.** Thus the hand is the same in the two views. Only the upper arm becomes longer, because the racket is farther away than a real arm can reach.
- **The opponents have half-size textures.** They are always behind the net, and the download becomes smaller.
- **The picture for the effects uses screen colors.** Thus the glass, the wire and the fog look the same with the effects and without them.
- **An effect that fails stops, and the game continues.** The settings then show a message.
- **The floodlight panels point at the court.** Before this change, they pointed away from it.
- **The floodlights do not show from above, and they have no shadows.** In the replay, their panels hid the court. Their shadows were large dark rectangles.
- **The court surface is artificial grass.** The owner did not accept the first texture. Each blade is 7–17 mm long and has a dark root and a light tip. Near the camera, the shader goes into the grass and shows the sides of the blades. The court stays blue, because the ball is easy to see on it.
- **The ground goes down 0.8 m before the court edge.** The ground mesh has cells of 0.5 m. With a smaller distance, the slope shows at the edge.

### Sounds
- **The app plays real recordings.** The owner did not accept synthetic sounds two times. A [study of padel noise](https://journals.francoangeli.it/index.php/ria/article/download/21012/3801/103345) gives the target tone: most energy is at 800–1000 Hz.
- **Only CC0 recordings are in the app.** The recording and the video from the owner were references.
- **The recordings are base64 text in a js file.** A page from a double click cannot read audio files.
- **The glass sound is a mixture.** Refer to [sounds.md](sounds.md).
- **The contact force changes the volume and the tone.** A distant hit is less clear and slightly late.

- **The audio clock starts the sounds, not the frame.** The app knows the contacts before they occur. A pause or a new shot cancels the sounds that did not start.
- **The replay sounds the same as the rally.** The rally number selects the recordings. Random numbers are only for the examples in the settings.
- **The mixer keeps the volume of the version before.** Thus the owner can compare the versions.
- **The physics selects the sound, not the name of the shot.** The name does not know the force, the spin or the contact quality.
- **Only sounds that a person identified are padel recordings.** Measurements alone selected a turf bounce as a racket hit.
- **Headphones are the default mode.** Only headphones give front, rear and height. The browser does not tell the app what the user has.
- **The direction differences are stronger than in reality.** The owner confused front and rear with the standard HRTF of the browser. The user must hear clear directions to learn from them.
- **The ears are at the head of the player in the two views.** The user learns the position from there, not from the camera.
- **The distance changes the volume less than in the open air.** With the real value, the opponents are too quiet, and the user cannot learn from them.
- **Only the glass makes reflections.** The mesh is almost open, and there is no roof. Thus the user hears the distance to the glass.
- **The echo is weaker than the calculation.** The user must hear the direct sound clearly.
- **The steps come from the feet of the figures, not from a timer.** You hear the step that you see, also in a replay.
- **The steps are almost not audible, and a swing has no sound.** The owner plays padel and hears it this way.
- **You hear only your own breath.** The breath of the others is too quiet in reality. They only breathe out at some strong hits.
- **A late step does not play.** The user does not notice an absent step, but notices a step at the wrong time.
- **The surroundings are almost not noticeable.** The user must hear the ball. The owner said that the real court is quieter than our first version of the steps.
- **The far rallies are only in the club.** The other places have no space for more courts.
- **The exercises for the ear have a separate screen.** If the court is hidden during a rally, the user cannot make decisions.
- **The exercises have no special sounds.** The user must learn the sounds of the game.
- **The app does not ask if an opponent is near or far.** The difference is too small for a fair question.
- **Focus does not change your own racket.** Thus the force of your hit stays clear.
- **The surroundings do not repeat in a replay.** They are not a part of the rally.
- **The recordings are dry.** The app adds the echo of the court. An echo in a recording comes from an incorrect direction.
- **The settings show only the groups that have sounds.** A control without an effect is an error.
- **100 is the natural balance and the maximum.** A user can only make a group quieter. Thus a setting cannot make the sound too loud for the output.
- **We do not copy the echo of the reference video.** It is an indoor recording, and the court is outdoors.

### Languages
- **The Russian text is the source and the translation key.** If there is no translation, the screen shows Russian and `tests/lang.test.js` fails.
- **The language changes without a new page load.** The rally, the review and the quiz continue.
- **English is the default language.** The owner decided this on 27 December 2026. The app does not use the browser language. A person who used the app before keeps their saved language.
- **The language button is on all screens.** Each language name is in its own language.
- **Terms.** Spanish uses the words of Spain (pared, resto, globo, reja). English is British.

### Name
- **Second Glass** is the name in all languages. It refers to the second glass wall and to a second drink. The alternatives were Read the Glass and Off the Glass.
- **The storage key stays `padel.v1`,** so that users keep their scores.

### Artifact
- **The Claude artifact is not in use.** The public site and the previews replace it. The owner decided this on 27 December 2026.
- **The theme in the app settings has priority** over the theme of a page that contains the app.

### Levels
- **The app ignores the old "off" value of the ball path,** because it was the default for all users.
- **The app compares the sets of each level separately.** Old sets are hard sets. A custom level with the same hint and tempo as a level uses the history of that level. The map shows one average score.
- **The user can change the level during a rally.** The hint changes immediately. The tempo changes from the next ball, because the pauses of the rally are already planned. The set counts at its easiest hint and its easiest tempo.
- **A level sets the tempo.** The owner decided this on 27 December 2026. An old save with a different pair becomes the custom level, so the user sees no change.
- **The label with the speed changes six times a second.** A person cannot read faster numbers.

### Target
- **The shot and the target are two steps.** One panel with nine buttons is too much for a beginner.
- **There are six parts, and the service line divides them.** The user sees this line on the court.
- **The app selects the best point in the part.** Thus a correct part gets the full score.
- **The keys A, S, D, Z, X and C have the shape of the court.** The top row is deep, and the bottom row is near the net.

### Tour
- **The user plays a real rally in the tour.** A step ends when the user does the action. A text without an action is easy to forget.
- **The tour makes the screen dark and blocks what the step does not name.** The owner asked for this. Before, the tour blocked nothing, and a new user could leave the step by accident.
- **The first card of the tour has the languages.** The tour blocks the language button, and a new user must be able to read the tour. The buttons are on the card, because they are easier to see there than in the menu.
- **The court stays bright when the user must read the ball.** In these steps the court does not operate. In the steps with a decision, only the panel and the diagram are bright.
- **The shortcuts obey the same rule as the mouse.** The Tab key moves only between the permitted controls and the card. The Esc key always stops the tour, but it closes an open menu first.
- **A step back and the next rally are blocked in the tour.** After them, the rally does not agree with the text on the card.
- **Users from before the tour do not see it.** They know the app, and the settings can start the tour.
- **The tour does not start when a script drives the browser** (`navigator.webdriver`). The browser tests use an empty storage, but they are not new users.

### Speed and load time
- **The rally waits while the app prepares a new picture.** If the rally continued, the ball could pass behind a picture that does not move.
- **The old picture stays until the new picture is ready.** The app does not show parts one at a time.
- **After 1.8 s without all files, the court opens with simple surroundings.** A user with a slow connection can start to train.
- **Ultra is one more effect, not a different renderer.** Thus a slow computer goes from Ultra to High automatically.
- **Balanced stays the default.** An integrated graphics chip draws it with more than 60 frames per second.

### Settings window and Safari
- **The settings window does not use `showModal`.** It uses a dark layer and `inert`. The switch is directly below the pointer, and hover styles are only for a mouse. These changes remove the possible causes of the Safari problem.
- **A script closes the window.** In a sandbox without forms, `method=dialog` does not operate.

### Theory
- **There are 15 topics and 72 questions.**
- **Position questions use new rallies.** Thus they are always different.
- **Some questions have more than one correct answer.** The explanation gives the reason.
- **An incorrect answer returns at the end of the quiz.** Two correct answers in sequence remove it from the error list.
- **The topic about the long rally tells the user to change the shot after a lob.** The review gives the same advice, because the opponents then wait deeper. We found no source that says this directly. We know the pages of the LTA about match tactics and of HEAD only from search results. They recommend patience, a lob to get time, and a good moment for the move to the net.
- **Sources.** We read the LTA Padel pages, but not the page about match tactics. We read the PadelBrowser page about the back wall. We know the other pages of PadelBrowser and The Padel School only from search results. The LTA does not tell who plays the middle ball or when to change sides.

### Repository and open source
- **The repository is public.** The owner decided this on 27 December 2026. The history shows the name `henrykp` and the no-reply address of GitHub, because the owner did not want to show their name and email. Use this address for new commits.
- **GitHub Pages is the public site.** It shows only stable releases. The owner decided this on 27 December 2026. The pipeline puts the tested files of the newest release there.
- **A release agent has the knowledge of the releases.** It uses Sonnet 5.6 with medium effort, because the work is a fixed procedure. The owner decided this on 27 December 2026.
- **Release candidates are on Cloudflare Pages.** GitHub Pages has one domain for all projects of an account, and the browser keeps the progress for each domain. Thus a candidate on the same domain can damage the progress of a player.
- **The status of the work is in GitHub issues.** Several agents can work at the same time, and a file in git shows the status only after a merge. The owner asked for this on 27 December 2026. Refer to [issues.md](issues.md).
- **The assumptions about padel are in one issue, not in a file.** Players and coaches can answer there without git, in English or Spanish. The owner asked for this on 28 December 2026. Refer to [issues.md](issues.md#assumptions-about-padel).
- **A skill, not an agent, takes a pull request to the merge.** The corrections need the conversation about the change, and an agent does not have it. The owner asked for the skill on 27 December 2026.
- **An agent can push to an open pull request without a new request.** The owner decided this on 29 December 2026. Before, an agent stopped after three pushes with corrections and waited for the owner. The owner still merges each pull request.
- **A script finds the next step of a pull request.** GitHub has the comments in three locations, and a green check does not show an open conversation. `tools/pr.js` reads all of them and has tests.
- **A branch that needs an open pull request starts from the branch of that pull request.** The owner asked for this on 28 December 2026. The pull request then shows only its own change. After the merge of the first one, GitHub changes the base of the next one to `main`.
- **A pull request goes into `main` with a merge commit, not with a squash merge.** A squash merge makes a new commit that the next branch of a chain does not contain. In the history until 29 December 2026, this caused a conflict in 12 of 13 chained pull requests. With merge commits, the same history has none. `git log --first-parent` shows one line for each pull request, and the release tool uses it.
- **No document has a line that each pull request must change.** Such lines were in most of the conflicts between independent pull requests: a number of tests, a date and the next number of a requirement. The command `npm test`, git and the issues have this information. `npm run lint:docs` finds these lines.
- **The preview of a pull request does not wait for the checks.** The checks take approximately 3 minutes, and the owner wants to try the change. The preview is not a release.
- **A comment shows the address of a preview, not a GitHub environment.** In one environment, a new deployment makes the deployments of the other pull requests inactive.
- **`drafts/` and the test screenshots are not in git.** They are local copies.
- **The license is MIT.** It is short and compatible with three.js and the CC0 recordings. The developers selected it.
- **npm installs only development tools.** The app has no build and no npm packages.
- **The pipeline does tests on the same files that it releases.** Refer to [ci.md](ci.md).
- **A release publishes the tested files and has no pull request.** The owner asked for this on 28 December 2026. Before, each release built the files again and did the same checks four times. The version is not in the app, so the files of `main` are ready for a release. Refer to [ci.md](ci.md).
- **All files of the site have one version, and a page with different versions loads again one time.** The owner selected this on 29 December 2026. A version only in the addresses is not sufficient, because a cache can keep the old page or an old file. The version comes from the contents, so `main` stays ready for a release. The disadvantage: after each release, a browser downloads the large files again, also if they did not change.
- **The approval of a release is a protected environment.** The owner reads the version and the notes, then approves the environment `production`. If the environment has no protection, the release stops.
- **Conventional Commits give the version.** The owner decided this on 28 December 2026. The tag is the only location of the version. Thus no commit is necessary for a release, and no workflow must write to the protected `main`.
- **The title of the pull request is the title of its merge commit.** A check examines only this title, because the release tool does not read the other commits of the branch. A longer text for the notes is a file in `changes/`. Thus two pull requests do not change the same lines.
- **The release pipeline uses no personal token.** A personal token has more permissions and an end date.
- **The candidate has an attestation.** The release accepts only a file that `ci.yml` made from the same commit of `main`.
- **The site gets its files from the published release.** Thus the first deployment and a return to an earlier release use the same procedure.
- **The code review uses the Claude subscription of the owner.** The secret `CLAUDE_CODE_OAUTH_TOKEN` contains the token. The owner selected this on 28 December 2026, when the credits of the Claude Console were empty. The credits of the Max plan do not pay for this action. Before that, the review used the identity token of GitHub and no stored key.
- **The code review uses Claude Sonnet 5.6 with medium effort.** The owner selected this on 28 December 2026. Before that, the action selected its default model.
- **The browser check has four parts, and each part uses two browsers.** The time goes to the geometry of the 3D picture, so a smaller picture is not faster. The renderer of Mesa was slower than SwiftShader. One browser uses approximately two processors, and a computer of GitHub has four.
- **The WebKit jobs use the image of Playwright.** The installation of the packages of Ubuntu took more than 12 minutes in some runs. The image has a size of 1.1 GB, but it does not come from the package server of Ubuntu.
- **Workflows use actions with a full commit hash.** Dependabot gives the updates. Thus a moved tag cannot change the pipeline.
- **Only the text that a user of the app sees stays in Russian.** It is the translation key. Comments, logs, error messages, test names and developer pages are in English. The owner decided this on 27 December 2026. ESLint finds Russian comments.
- **The measurements from videos use one camera, the planes of the court and the physics of the flight.** The usual match video has only one camera. The velocity before and after each bounce is free, so the result does not repeat the bounce values of the app. The tools reject a doubtful flight. The error of a fast ball is larger along its path than across it, because the ball is a line in the picture. Without this rule, 31% of the flights in a real match had a solution, and with it 76%.
- **A professional match completes only the physics items of the assumptions.** The app is for a beginner, so the speeds and the places of professional players show only a limit.
- **Videos, their pictures and their tracks are not in the repository.** They have owners. The repository has the tools, and the tests use synthetic matches.
