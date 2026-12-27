# Second Glass

[![CI](https://github.com/henrykp/second-glass/actions/workflows/ci.yml/badge.svg)](https://github.com/henrykp/second-glass/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**[Open the app](https://henrykp.github.io/second-glass/)**

Second Glass is a padel trainer for your browser. It trains decisions: where to stand, when to hit the ball, which shot to use and where to aim.

![A drill on the 3D court: the ball stops, and the player selects one of three positions](docs/images/court.jpg)

## Functions
- **Five drills on a 3D court:** return of serve, two glass walls, net play, overhead shots and play with a partner.
- **Theory:** 11 topics with animated diagrams and 51 quiz questions.
- **Five levels and a custom level.** The easy level shows the path of the ball and waits for you. The realistic level gives no hints and uses the real speed.
- **A tour for new users.** You play one real rally, and you can stop the tour at any time.
- **A review after each rally.** Physics calculates the correct answer.
- **Settings for left-handed and right-handed players,** and for each opponent.
- **Four locations,** by day and by night, with three levels of graphics quality.
- **Three languages:** English, Spanish and Russian.

## Start the app
Open https://henrykp.github.io/second-glass/. You do not have to install or build the app.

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
| [CHANGELOG.md](CHANGELOG.md) | Changes in each version |
| [docs/state.md](docs/state.md) | Code structure, tests and known limits |
| [docs/ci.md](docs/ci.md) | Pipeline, releases and automated code review |
| [docs/requirements.md](docs/requirements.md) | Requirements |
| [docs/decisions.md](docs/decisions.md) | Decisions and their reasons |
| [docs/roadmap.md](docs/roadmap.md) | Plans and open questions |
| [docs/design.md](docs/design.md) | Design direction and color system |
| [docs/writing.md](docs/writing.md) | Language rules for the documents |

## Limits
The app trains decisions, not technique. Some physical values are estimates, such as the glass bounce and the serve spin. A coach can give you better advice for your game.

## License
The code has the [MIT license](LICENSE). [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) gives the licenses of the other parts.
