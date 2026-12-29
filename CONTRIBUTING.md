# How to contribute

Thank you for your help. You can report a problem, correct padel advice, improve a translation or change the code. All contributors must obey the [Code of Conduct](CODE_OF_CONDUCT.md).

## Report a problem or an idea
1. Search the [open issues](https://github.com/henrykp/second-glass/issues).
2. If there is no such issue, open a new issue and use a template.
3. For a security problem, do not open an issue. Obey [SECURITY.md](SECURITY.md).

Discuss a large change in an issue before you write the code.

## Prepare your computer
You must have Git and Node.js 22 or a later version. `npm start` also uses Python 3.

```bash
git clone https://github.com/henrykp/second-glass.git
```

```bash
npm ci
```

```bash
npx playwright install chromium webkit
```

```bash
npm start
```

Then open http://localhost:8123.

## Make a change
1. Make a branch from `main`.
2. Make a small change that has one purpose.
3. Add or change a test if the behavior changes.
4. Do the checks from the table below.
5. Open a pull request and complete the template. Start its title with a type, such as `fix: Correct the glass bounce`. The [table of types](docs/ci.md#the-title-of-a-pull-request) helps you.
6. If users must know more than the title tells, add a file to [changes/](changes/README.md).

| Command | Check |
|---|---|
| `npm run lint` | Errors in the code |
| `npm run lint:docs` | Language and links of the documents |
| `npm test` | Physics, drills, theory, translations and colors |
| `npm run test:smoke` | The full app in a browser |

The [pipeline](docs/ci.md) does the same checks on each pull request. If your branch is in this repository, a comment shows the address of a preview. A maintainer then reads the change and merges it.

## Rules for the code
- The app uses plain scripts without a build and without modules. A double click on `index.html` must open it.
- Do not add a package to the app. npm packages are only for development.
- Theory and drills must give the same advice. If you change a score in `js/drills.js`, do the test `tests/theory.test.js`.
- Use only the color variables from `css/app.css`. Refer to [docs/design.md](docs/design.md).
- Write comments, logs, error messages and test names in English. `npm run lint` finds Russian comments.
- Do not break the data that users saved in the browser.
- Do not add sounds, pictures or text without a clear free license. Write the source in [docs/sounds.md](docs/sounds.md) or [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

[docs/state.md](docs/state.md) shows the code structure.

Do not write a number of tests or a date of the last change in a document. Such a line causes a conflict in all other open pull requests.

## Rules for the texts
- The Russian text in the code is the source and the translation key. Write a new text as `$t('…')`.
- Add the English text to `js/lang/en.js` and the Spanish text to `js/lang/es.js`. Then do the test `tests/lang.test.js`.
- If you do not know one of the languages, tell us in the pull request. We can help you.
- Write all documents in Simplified Technical English. Refer to [docs/writing.md](docs/writing.md).

## License of your contribution
When you send a contribution, you agree that it has the [MIT license](LICENSE) of this project.
