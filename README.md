# Second Glass

[![CI](https://github.com/henrykp/second-glass/actions/workflows/ci.yml/badge.svg)](https://github.com/henrykp/second-glass/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**[Open the app](https://henrykp.github.io/second-glass/)**

Second Glass is a padel trainer for your browser. It trains decisions: where to stand, when to hit the ball, which shot to use and where to aim.

![The ball stops in the drill "Double glass", and the player selects one of three positions](docs/images/court.jpg)

## How a rally operates
1. The opponent hits the ball. On the easy level, the ball then stops and shows its path, speed and spin.
2. You select where to stand, when to hit the ball, which shot to use and where to aim.
3. Your player does the shot, and the opponents reply.
4. The review gives points for each decision, tells the reasons and shows a replay.

| **Aim from the eyes of the player.** The rooftop at night | **Learn from the review.** A serve with a heavy slice |
|---|---|
| ![The view from the eyes of the player on a roof at night, with six parts of the court as targets](docs/images/shot.jpg) | ![The review of a return of serve, with points for each decision and a replay](docs/images/review.jpg) |
| **Follow your progress on the skill map.** The results are an example | **Read the theory.** Each topic has a diagram that moves |
| ![The skill map with the results of the drills, the levels and the rallies of the week](docs/images/map.jpg) | ![The theory topic "Double glass" with a diagram from above and from the side](docs/images/theory.jpg) |

The pictures show the High graphics level.

## Functions
### Practice
- **Seven drills on a 3D court:** return of serve, back glass, two glass walls, net play, overhead shots, play with a partner and a long rally.
- **Long rallies** of up to five hits for your pair, against weak, medium or strong opponents who answer each of your shots.
- **Five levels and a custom level.** The easy level shows the path of the ball and waits for you. The realistic level gives no hints and uses the real speed.
- **Serves with five types of spin,** from almost no spin to a heavy slice.
- **A review after each rally.** Physics calculates the correct answer.
- **Settings for left-handed and right-handed players,** and for each opponent.

### Theory and progress
- **Theory:** 15 topics with animated diagrams and 72 quiz questions. The quiz repeats the questions that you did not answer correctly.
- **A skill map** with your result in each drill and the next recommended step.
- **A tour for new users.** You play one real rally. The screen is dark except for the control that the tour describes, and you can stop the tour at any time.

### Sound
- **The sound comes from the position of the ball.** You hear the glass, the fence, the turf and the steps of the players.
- **Six exercises for the ear.** The court is hidden, and you find out what occurred from the sound only.
- **A "Focus" mode** with a clearer ball and quieter surroundings.

### Picture and language
- **Four locations:** club, beach, rooftop and mountains, by day and by night.
- **Four graphics levels:** Basic, Balanced, High and Ultra. You can also set each effect. If the computer is too slow, the app stops effects.
- **Three languages:** English, Spanish and Russian.

## Start the app
Open https://henrykp.github.io/second-glass/. You do not have to install or build the app, and you do not need an account. The browser keeps your progress on your computer.

Use a computer for the best results. The app also opens on a phone, but the layout for small screens is not complete. Refer to [issue 16](https://github.com/henrykp/second-glass/issues/16).

To use the app without a network, download the repository and open `index.html` with a double click.

You can also use a local server:

```bash
npm start
```

Then open http://localhost:8123.

## Do the tests
You must have Node.js 22 or a later version.

```bash
npm ci
```

```bash
npm test
```

## Documents
| Document | Contents |
|---|---|
| [CONTRIBUTING.md](CONTRIBUTING.md) | How to report a problem and send a change |
| [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) | Rules for the community |
| [SECURITY.md](SECURITY.md) | How to report a security problem |
| [SUPPORT.md](SUPPORT.md) | Where to get help |
| [Releases](https://github.com/henrykp/second-glass/releases) | Changes in each version |
| [docs/state.md](docs/state.md) | Code structure, tests and known limits |
| [docs/issues.md](docs/issues.md) | How the GitHub issues show the status of the work |
| [docs/ci.md](docs/ci.md) | Pipeline, releases, previews and automated code review |
| [docs/graphics.md](docs/graphics.md) | Light, court, players and surroundings |
| [docs/audio.md](docs/audio.md) | Sound of the court and the exercises for the ear |
| [docs/footwork.md](docs/footwork.md) | Rules for the steps, and their sources |
| [docs/requirements.md](docs/requirements.md) | Requirements |
| [docs/decisions.md](docs/decisions.md) | Decisions and their reasons |
| [docs/roadmap.md](docs/roadmap.md) | Plans and open questions |
| [docs/design.md](docs/design.md) | Design direction and color system |
| [docs/writing.md](docs/writing.md) | Language rules for the documents |

## Limits
The app trains decisions, not technique. Some physical values are estimates, such as the glass bounce and the serve spin. Some sounds are temporary, until we record them on a real court. A coach can give you better advice for your game.

## License
The code has the [MIT license](LICENSE). [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) gives the licenses of the other parts.
