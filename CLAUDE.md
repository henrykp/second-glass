# Second Glass: padel trainer

A web app in Russian, English and Spanish for a padel beginner. It has theory with quizzes, and it trains decisions on a 3D court.

## Read before you start
1. [docs/state.md](docs/state.md): current status, code structure and tests.
2. [docs/requirements.md](docs/requirements.md): the requests of the owner.
3. [docs/decisions.md](docs/decisions.md): decisions and their reasons. Do not change them without a reason.
4. [docs/roadmap.md](docs/roadmap.md): the next steps.
5. [docs/design.md](docs/design.md): the design brief and the color system.
6. [docs/writing.md](docs/writing.md): the language rules for the documents.
7. [CONTRIBUTING.md](CONTRIBUTING.md): the rules for code and texts.

## Language
- **Write all documentation in English and use ASD-STE100 Simplified Technical English.** This rule applies to all Markdown files, the GitHub templates and the release notes. Obey [docs/writing.md](docs/writing.md) and run `npm run lint:docs` after each change.
- Legal texts keep their official words.
- Answer the owner in the language of their message.
- The source language of the interface is Russian. In Russian texts, write «падл».

## Rules
- Work in stages. After each stage, stop. Tell the owner what you verified and what you did not verify. Then wait for feedback.
- Discuss large changes of the plan with the owner first.
- Do not publish the app, commit or push without a request from the owner.
- The repository is `henrykp/second-glass`. Make a branch and a pull request for each change. Do not push to `main`.
- Theory and drills must give the same advice. If you change a score in `js/drills.js`, run `tests/theory.test.js`.
- Write a new interface text in Russian as `$t('…')`. Add the translations to `js/lang/en.js` and `js/lang/es.js`. Then run `tests/lang.test.js`.
- Use plain scripts without a build and without modules. A double click on `index.html` must open the app.
- After each stage, update `docs/state.md`, `docs/roadmap.md` and `CHANGELOG.md`. Add new decisions to `docs/decisions.md`.

## Commands
- Start the server: `npm start`. Then open http://localhost:8123.
- Unit tests: `npm test`. Browser test: `npm run test:smoke`.
- Code check: `npm run lint`. Document check: `npm run lint:docs`.
- On the computer of the owner, Node.js is in `~/.nvm/versions/node/v24.14.1/bin/`.
- More browser scripts: refer to "Tests" in [docs/state.md](docs/state.md).
