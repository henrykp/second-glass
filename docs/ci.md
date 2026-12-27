# Pipeline, releases and code review

The workflows are in `.github/workflows/`.

| Workflow | Start | Function |
|---|---|---|
| `ci.yml` | Each pull request and each push to `main` | Does all checks. It can also deploy the site |
| `checks.yml` | `ci.yml` and `release.yml` call it | Contains the checks |
| `code-review.yml` | Each pull request that is ready for review | Claude reads the change and writes comments |
| `security.yml` | Pull request, push to `main`, each Monday | CodeQL and dependency review. It operates only in a public repository |
| `release.yml` | A tag such as `v1.0.0` | Does all checks and makes a GitHub release |

Dependabot looks for new versions of the npm packages and the actions each month.

## Checks
| Job | Function |
|---|---|
| Code and documents | ESLint, the document check and `actionlint` for the workflow files |
| Unit tests | `npm test` |
| Site files | Puts the app files in one folder. All subsequent jobs use this folder |
| Browser (chromium, webkit) | Opens the app, plays all drills and opens all theory topics in three languages |
| Checks passed | Shows one result for all checks |

ESLint shows its messages on the changed lines of the pull request.

## Automated code review
Claude reviews each pull request from a branch of this repository. It does not review pull requests from forks or from Dependabot, because GitHub does not give them the secret. A person must review those.

The review cannot approve, change or merge code. It is not part of `Checks passed`.

The review must have a secret. Without the secret, the job shows a notice and stops without an error. To add the secret:

1. If you have a Claude Pro or Max plan, run `claude setup-token` in a terminal. It gives you a token.
2. If you do not have such a plan, make an API key in the [Claude Console](https://platform.claude.com/). Each review then has a cost.
3. Add one secret with the applicable command. The command asks for the value.

```bash
gh secret set CLAUDE_CODE_OAUTH_TOKEN --repo henrykp/second-glass
```

```bash
gh secret set ANTHROPIC_API_KEY --repo henrykp/second-glass
```

Do not write the value in a file, an issue or a chat.

## Make a release
1. In `CHANGELOG.md`, move the lines from "Unreleased" to the new version and add the date.
2. Change `version` in `package.json` and `package-lock.json` with `npm version --no-git-tag-version <version>`.
3. Merge this change into `main` through a pull request.
4. Make a tag with the same version on `main` and push it.

```bash
git tag v1.0.0 && git push origin v1.0.0
```

The workflow makes sure that the tag agrees with `package.json`. Then it does all checks and adds a zip file and its checksum to the release.

## Deploy the site
The deployment to GitHub Pages is off. A site on GitHub Pages is public, also when the repository is private. A private repository must have a paid GitHub plan for this function.

1. In the repository settings, open "Pages" and select "GitHub Actions" as the source.
2. Set the variable with this command:

```bash
gh variable set DEPLOY_PAGES --body true --repo henrykp/second-glass
```

Each push to `main` that passes the checks then updates the site. The Claude artifact is separate, and the pipeline does not update it.

## Rules for workflow files
- Use the full commit hash of each action, and write the version in a comment.
- Give each job only the permissions that it must have.
- Do not use `pull_request_target`.
