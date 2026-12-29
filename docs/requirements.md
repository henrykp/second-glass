# Requirements

These requirements come from the messages of the owner until 29 December 2026.

Do not add a row to the table. A newer request is in its [issue](https://github.com/henrykp/second-glass/issues). Refer to [issues.md](issues.md). Before, each pull request added the next number, and this caused conflicts.

## User
The user is a padel beginner. The first user is left-handed and uses a computer in full screen. The return of serve and the ball after two glass walls are the most difficult for this user. The user did not tell us the court side. The default is the right side.

## Purpose
The app teaches strategy and trains decisions. It includes individual skills: the return of serve, and the ball after one or two glass walls. It also includes play with a partner: movement, shots at the net, and shots near the glass. It uses only standard shots and standard movement.

| No. | Requirement | Status |
|---|---|---|
| 1 | Theory: diagrams and quiz questions | complete |
| 2 | First-person mode that shows the ball flight and the racket of the opponent | complete |
| 3 | In each rally, the user selects a position, a shot and a target | complete |
| 4 | Settings for the hand and the court side. The default is the left hand | complete |
| 5 | The user selects a point and does not move the player with keys | complete |
| 6 | The user selects one of three points quickly | complete |
| 7 | First drills: return of serve and two glass walls. No separate drill for the back glass | complete. Number 51 replaces the last sentence |
| 8 | The menu must operate correctly in full screen | complete. The menu is now on the left. The owner did not confirm it |
| 9 | A wider first-person view that shows the body, the ball and the court. Then a slightly smaller angle | complete. Number 55 replaces the angle |
| 10 | The view switch must not cover the court. An icon is better | complete |
| 11 | A new design with the quality of a commercial product, and a design review | complete, no feedback yet. Refer to [design.md](design.md) |
| 12 | Documents that let a different session continue the work | this folder |
| 13 | Color system: neutral base, graphite text, blue accent, one meaning for each color, WCAG 2.2 AA, two themes | complete, no feedback yet. Refer to [design.md](design.md) |
| 14 | Realistic player movement, correct second bounce, "100 times" more speed | complete, no feedback yet. Refer to [state.md](state.md) for the measured speed |
| 15 | The racket of a left-handed player must stay in the left hand. The free hand must move smoothly. Settings for the hand and side of each opponent | complete, no feedback yet |
| 16 | The opponent must not hit the ball behind their back | complete, no feedback yet |
| 17 | Serves with spin, which includes heavy spin | complete, no feedback yet |
| 18 | The "me" marker and the position numbers must not hide each other | complete, no feedback yet |
| 19 | More natural ball and racket sounds | complete, no feedback yet |
| 20 | Sounds that agree with the recording from the owner | complete, no feedback yet |
| 21 | English and Spanish, with a language control that is easy to see | complete, no feedback yet |
| 22 | Natural sounds. The owner did not accept synthetic sounds and gave a YouTube video as a reference | complete, no feedback yet |
| 23 | Stage 4: final check and a private link | complete |
| 24 | A memorable English name | complete: Second Glass |
| 25 | The ball path is on by default. "Easy" and "Hard" levels have a switch on the home screen | complete, no feedback yet |
| 26 | In Safari, one click must operate the settings | possible causes removed. The owner must do a check in Safari |
| 27 | A level switch adjacent to the view switch | complete, no feedback yet |
| 28 | No lines between numbers and points. A translucent "me" marker | complete, no feedback yet |
| 29 | Natural footwork that agrees with padel guides | complete, no feedback yet |
| 30 | More locations, daylight with sun, and night with floodlights | complete, no feedback yet |
| 31 | The code is in a GitHub repository | complete |
| 32 | Open-source documents, a CI/CD pipeline and automated code review | complete. Refer to [ci.md](ci.md) |
| 33 | All documents are in English and agree with ASD-STE100 | complete. Refer to [writing.md](writing.md) |
| 34 | In all strokes, the hand is in front of the elbow, and the free arm balances the body | complete |
| 35 | The repository is public, and the app is on GitHub Pages | complete |
| 36 | Better 3D graphics: settings, PBR textures, reflections, bloom, volumetric light and color correction | complete. The owner did not see it yet |
| 37 | A realistic picture that is near to modern sports games: light, court, players, surroundings, view and speed | phases 1–6 of 6 are complete. Phones and a mid-range graphics card are not tested. The owner saw a free hand in a racket, and we corrected it. Refer to [graphics.md](graphics.md) |
| 38 | Realistic spatial sound: events, mixer, impacts, reflections, steps, surroundings and modes for the user | all 7 phases complete. The owner accepted phases 2, 3, 5 and 6. Refer to [audio.md](audio.md) |
| 39 | A release pipeline that works with the protected `main` branch | complete. Refer to [ci.md](ci.md) |
| 40 | The user selects the part of the court for the target | complete, no feedback yet |
| 41 | A third display mode for the ball: direction, speed and spin. The path mode also shows the speed and the spin | complete, no feedback yet |
| 42 | Levels that include the tempo: easy, medium, hard, extra hard and realistic. A custom level in the settings | complete, no feedback yet |
| 43 | An interactive tour for new users that they can stop at any time | complete, no feedback yet |
| 44 | A public playground for release candidates | complete. Refer to [ci.md](ci.md) |
| 45 | In the tour, the screen is dark except for the control that the step names. Other controls do not operate | complete, no feedback yet |
| 46 | Agents use GitHub issues to show the current status | complete. Refer to [issues.md](issues.md) |
| 47 | A preview of each pull request on Cloudflare | complete. Refer to [ci.md](ci.md) |
| 48 | A skill for the full cycle of a pull request, also for the review comments | complete, not used for a full cycle yet. Refer to [the skill](../.claude/skills/pull-request/SKILL.md) |
| 49 | A new user can select the language at the start of the tour | complete, no feedback yet |
| 50 | A release without a pull request, from the files that the checks examined. Conventional Commits give the version | complete, not used for a release yet. Refer to [ci.md](ci.md) |
| 51 | More shots: topspin smash, bajada, chiquita and contrapared. A separate drill for the back glass | stages 1 to 6 of 6 are complete, no feedback yet. Refer to [the issue](https://github.com/henrykp/second-glass/issues/27) |
| 52 | A ball with a more realistic size, without a change of the drills | complete, no feedback yet. Refer to [the issue](https://github.com/henrykp/second-glass/issues/60) |
| 53 | A small tail behind the ball in the modes without a flight line | complete, no feedback yet |
| 54 | A drill with longer play: 4–5 hits from each side | complete, no feedback yet. Refer to [the issue](https://github.com/henrykp/second-glass/issues/55) |
| 55 | A natural first-person view, especially on phones, that still shows enough of the court | complete, no feedback yet. Refer to [the issue](https://github.com/henrykp/second-glass/issues/62) |

## How to work with the owner
- First make a plan and discuss it. Then do the work.
- Do one stage. Then stop and wait for feedback.
- Before a large change, write the documents.
