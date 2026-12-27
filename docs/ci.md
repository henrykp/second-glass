# Pipeline, releases and code review

The workflows are in `.github/workflows/`.

| Workflow | Start | Function |
|---|---|---|
| `ci.yml` | Each pull request and each push to `main` | Does all checks. It can also deploy the site |
| `checks.yml` | `ci.yml`, `prepare-release.yml` and `release.yml` call it | Contains the checks |
| `code-review.yml` | Each pull request that is ready for review | Claude reads the change and writes comments |
| `security.yml` | Pull request, push to `main`, each Monday | CodeQL and dependency review |
| `prepare-release.yml` | A person starts it | Changes the version and opens the release pull request |
| `release.yml` | The merge of a release pull request, or a tag such as `v1.0.0` | Does all checks, makes the tag and publishes the GitHub release |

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
You start the release and you merge one pull request. The pipeline does all other work.

1. Open [Prepare release](https://github.com/henrykp/second-glass/actions/workflows/prepare-release.yml) and click "Run workflow".
2. Select `patch`, `minor` or `major`. For a specific version, select `exact` and write the version.
3. Wait for the pull request "Release 1.2.3" and read the release notes in it.
4. When `Checks passed` is green, merge the pull request.

You can also start it from a terminal. For the first release, use the version 1.0.0:

```bash
gh workflow run prepare-release.yml --repo henrykp/second-glass -f change=exact -f version=1.0.0
```

To stop a release, close its pull request. You can then prepare the release again.

### Prepare the repository one time
GitHub does not let a workflow open a pull request until you change one setting:

1. Open [Settings, Actions, General](https://github.com/henrykp/second-glass/settings/actions).
2. Below "Workflow permissions", select "Allow GitHub Actions to create and approve pull requests".
3. Keep "Read repository contents and packages permissions" and click "Save".

This command does the same:

```bash
gh api -X PUT repos/henrykp/second-glass/actions/permissions/workflow -f default_workflow_permissions=read -F can_approve_pull_request_reviews=true
```

The setting also lets a workflow approve a pull request. The rule for `main` does not use approvals, thus this has no effect here.

Without the setting, the workflow pushes the release branch and stops with an error. The error has a link that opens the pull request in your name. The subsequent steps are the same.

### What the pipeline does
1. `tools/release.js` moves the "Unreleased" part of `CHANGELOG.md` to the new version and adds the date.
2. The script writes the version in `package.json` and `package-lock.json`.
3. The workflow pushes the branch `release/v1.2.3`, opens the pull request and does all checks.
4. After the merge, `release.yml` finds the version that has a new date in `CHANGELOG.md`.
5. It does all checks on the merged commit. Then it publishes the zip file, `SHA256SUMS` and the tag at the same time.

The release notes are the part of `CHANGELOG.md` for that version. A commit that gives no version a date does not make a release.

A version without a date in `CHANGELOG.md` is not released. Thus the first release can be 1.0.0, although `package.json` already has this version. The script then puts the "Unreleased" part and the 1.0.0 part together.

### The status of the release pull request
GitHub does not start workflows for a pull request from a workflow until a person approves them. Thus `prepare-release.yml` does the checks itself. It writes the result as the commit status `Checks passed`, which the rule for `main` accepts.

GitHub can also show "Approve workflows to run". You do not have to click it. If you click it, that result must also be green.

### Try the script on your computer
This command shows the release notes and changes no file:

```bash
npm run release -- prepare 1.0.0 --dry-run
```

### If there is a problem
| Problem | Solution |
|---|---|
| A check in "Prepare release" fails because of a temporary error | Open the run and click "Re-run failed jobs" |
| The release pull request has a conflict, or its checks are more than seven days old | Close it and prepare the release again |
| The release run fails after the merge | Open the run and click "Re-run failed jobs". A second run does not make a second release |
| You cannot start the release run again | Push the tag yourself, as shown below |
| A new line is in the part of a released version | Move the line to "Unreleased". This can occur when a pull request is older than the release |

A tag that you push starts the same workflow. The tag must agree with `package.json` and `CHANGELOG.md`, and its commit must be on `main`. Use the commit of the merged release pull request in the place of `<commit>`:

```bash
git fetch origin && git tag v1.2.3 <commit> && git push origin v1.2.3
```

## Deploy the site
The site is https://henrykp.github.io/second-glass/. All persons can open it.

The deployment operates only when the repository variable `DEPLOY_PAGES` is `true`. To stop the deployment, use this command:

```bash
gh variable set DEPLOY_PAGES --body false --repo henrykp/second-glass
```

Each push to `main` that passes the checks updates the site. The Claude artifact is separate, and the pipeline does not update it.

## Rules for workflow files
- Use the full commit hash of each action, and write the version in a comment.
- Give each job only the permissions that it must have.
- Do not use `pull_request_target`.
