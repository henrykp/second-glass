# Changelog

This file has the format of [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). The version numbers obey [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- A drill for the back glass. A normal ball drops near the glass. A ball that bounces close to the glass comes out further forward.
- A theory topic about the back glass, with five questions.

### Changed
- The skill map has a circle for the new drill. The circles for the glass and the serve are further apart, and their names are smaller on a phone.

## [1.0.2] - 2026-12-28

### Fixed
- A new user can select the language on the first card of the tour. Before this change, the language button did not operate until the last steps.

## [1.0.1] - 2026-12-27

### Added
- A public playground for release candidates, on a different domain than the public site.
- A release agent for Claude Code.
- A public preview of each pull request, and rules for the status of the work in GitHub issues.
- A skill for Claude Code that takes a pull request through its checks and review comments. `node tools/pr.js` shows the state.

### Changed
- The tour makes the screen dark except for the control that it describes, and the other controls do not operate. On a phone, the card does not cover the diagram or the replay control.
- The automated code review signs in with an identity token of GitHub. It does not use a stored key.

## [1.0.0] - 2026-12-27

The first full version.

### Added
- Five drills on a 3D court with three tempos and two levels.
- Theory with 11 topics and 51 questions.
- A skill map, sets of 10 rallies and a review of each rally.
- Serves with five types of spin.
- Settings for the hand and the side of each player.
- Four locations, by day and by night.
- English, Spanish and Russian.
- Five levels: easy, medium, hard, extra hard and realistic. Each level has a hint about the ball and a tempo. You can make a custom level in the settings.
- A new hint about the ball: an arrow with the direction, the speed and the spin. The full path also shows the speed and the spin.
- The choice of the target: six parts of the opponents' half, with buttons or keys. You can still click an exact point.
- A tour for new users. You play one real rally, and you can stop the tour at any time.
- Open-source documents: license, contribution rules, code of conduct, security rules and templates.
- A pipeline with code checks, tests in two browser engines, releases and automated code review.
- A release pipeline. One action prepares a release pull request, and its merge publishes the release.
- The public site shows only stable releases.
- A public site on GitHub Pages: https://henrykp.github.io/second-glass/
- Physical light: real floodlight positions, a photographed sky, soft shadows, corner shadows and a film tone curve.
- Real models for all four players at the Balanced and High levels. Their fingers close around the handle, and no hand goes into the racket head.
- A new racket at the Balanced and High levels, with the dimensions of the FIP rules, real holes, a wrapped grip and a wrist cord.
- A real arm in the first-person view at the Balanced and High levels.
- A felt ball with a real seam at the Balanced and High levels.
- In the first-person view, the free hand points at the ball or holds the racket, and the head moves a little with the body.
- The flight of the ball is a line with rings at each contact. The positions and the target have thinner rings.
- New surroundings at the Balanced and High levels: real trees and palms, photographed landscapes, houses with rooms behind the windows, a sea with foam and two adjacent courts at the club.
- A detailed court at the Balanced and High levels: turf from a scan with sand, glass with real reflections and fittings, and a mesh and a net that make shadows.
- Graphics settings with four quality levels and a switch for each effect. Ultra has finer shadows, reflections and edges.
- Graphics effects: artificial grass, PBR surfaces, mirror images in the glass, bloom, visible light and color correction.
- Volume settings for the rackets, the ball, the court echo and the signals.
- You hear the quiet steps of all players and your own breath. The steps and the breath have their own volume.
- Six exercises for the ear, with the court hidden. Open them from the skill map.
- A "Focus" sound mode with a clearer ball and quieter surroundings.
- A sound panel for developers with 12 fixed scenarios.
- Each place has its own quiet surroundings by day and by night. You can change their volume and stop the far rallies.
- Sounds come from the position of the ball. There is a setting for headphones or speakers.

### Changed
- The level now sets the tempo. If you used a different pair, it is now your custom level.
- The shot and the target are two steps.
- Sounds start at the exact time of the contact and do not depend on the frame rate.
- A replay has the same sounds as the rally.
- The force, the spin, the contact quality and the position change the sound of each contact.
- The glass walls return the sound, and the general echo is shorter.
- New racket sounds and floor bounces from a padel court, without their echo.
- The page does not stop for seconds at the start or at a change of the location or the time. The app prepares the new picture in the background.
- English is the default language. Before this change, the app used the language of the browser.
- All documents are in English and use Simplified Technical English.
- The code comments, logs, error messages, test names and developer pages are in English.

### Fixed
- The floodlight panels point at the court. In the replay from above, they do not hide the court.
- The ground is level at the edge of the court.
- Backhand after a bounce: the racket goes forward and up, and the free arm stays low behind the body.
- All backhands: the elbows stay below the shoulders, also when the arms go back to the ready position.
- In a backhand, the racket arm goes in front of the body. Before this change, it went through the shirt.
- In all strokes, each hand stays in front of its elbow. Before this change, some elbows were up to 27 cm in front of the hand.
- In a backhand, the free arm opens to the side and balances the racket.
- The forehand ends in front of the body. Before this change, the arm folded over the shoulder.
- On the run and before a forehand, the free arm stays low. Before this change, its elbow went out to the side or its hand went up near the head.
- The backhand low ball has a short, low finish. Before this change, it was the same as the drive.

[Unreleased]: https://github.com/henrykp/second-glass/compare/v1.0.2...HEAD
[1.0.2]: https://github.com/henrykp/second-glass/releases/tag/v1.0.2
[1.0.1]: https://github.com/henrykp/second-glass/releases/tag/v1.0.1
[1.0.0]: https://github.com/henrykp/second-glass/releases/tag/v1.0.0
