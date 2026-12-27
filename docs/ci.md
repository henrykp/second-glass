# Pipeline, releases and code review

The workflows are in `.github/workflows/`.

| Workflow | Start | Function |
|---|---|---|
| `ci.yml` | Each pull request and each push to `main` | Does all checks |
| `checks.yml` | `ci.yml`, `release-checks.yml` and `release.yml` call it | Contains the checks |
| `code-review.yml` | Each pull request that is ready for review | Claude reads the change and writes comments |
| `preview.yml` | Each pull request from a branch of this repository | Puts the pull request on the playground |
| `security.yml` | Pull request, push to `main`, each Monday | CodeQL and dependency review |
| `prepare-release.yml` | A person starts it | Changes the version and opens the release pull request |
| `release-checks.yml` | `prepare-release.yml` starts it on the release branch | Does all checks, reports `Checks passed` and puts the candidate on the playground |
| `release.yml` | The merge of a release pull request, or a tag such as `v1.0.0` | Does all checks, makes the tag, publishes the GitHub release and updates the site |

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
Claude reviews each pull request from a branch of this repository. It does not review pull requests from forks or from Dependabot, because GitHub does not give them an identity token. A person must review those.

The review cannot approve, change or merge code. It is not part of `Checks passed`. But an open conversation stops the merge, because the protection of `main` has the rule "Require conversation resolution".

The skill [pull-request](../.claude/skills/pull-request/SKILL.md) tells an agent how to answer the comments and how to take a pull request to the merge. `node tools/pr.js 14` shows the checks, the open conversations, the comments and the next step.

The review does not use a stored key. GitHub gives the job an identity token, and the action exchanges it for a short access token of the [Claude Console](https://platform.claude.com/). The name of this method is [Workload Identity Federation](https://platform.claude.com/docs/en/manage-claude/wif-providers/github-actions). Each review uses the credits of the Console organization. A Claude Max plan includes [monthly API credits](https://support.claude.com/en/articles/17154008-monthly-api-credits-for-max-ultra-and-team-plans).

- The four identifiers in `code-review.yml` are not secrets. They have no value without the identity token.
- The job must have the permission `id-token: write`.
- Do not add the secret `ANTHROPIC_API_KEY` or `CLAUDE_CODE_OAUTH_TOKEN` to the action. The action then uses that key and not the identity token.

The federation rule in the Console must accept the subject of a pull request in this repository. GitHub puts numbers in it:

```text
repo:henrykp@26636958/second-glass@1513729043:pull_request
```

The rule also has two claims: `repository_owner` is `henrykp`, and `workflow` is `Code review`. If you change the name of the workflow, change the rule also. Do not add the claim `ref`, because each pull request has a different value.

If the job stops with `Authentication failed`, open the [authentication history](https://platform.claude.com/keys/workload-identity?tab=history) in the Console. It shows the reason. The reason `match_subject_prefix` tells you that the rule has a different subject. The reason `match_claim_value_mismatch` tells you that a claim has a different value.

## Make a release
You start the release and you merge one pull request. The pipeline does all other work.

1. Open [Prepare release](https://github.com/henrykp/second-glass/actions/workflows/prepare-release.yml) and click "Run workflow".
2. Select `patch`, `minor` or `major`. For a specific version, select `exact` and write the version.
3. Wait for the pull request "Release 1.2.3" and read the release notes in it.
4. Try the version on the [playground](#the-playground).
5. When `Checks passed` is green, merge the pull request.

You can also start it from a terminal. For the first release, use the version 1.0.0:

```bash
gh workflow run prepare-release.yml --repo henrykp/second-glass -f change=exact -f version=1.0.0
```

To stop a release, close its pull request. You can then prepare the release again.

### The release agent
Claude Code has a release agent in [.claude/agents/release.md](../.claude/agents/release.md). It examines if a release is ready, prepares it, verifies it and finds the cause of problems. It cannot merge for you. Example: "Use the release agent to examine if we can release".

If you change the pipeline, change this file also.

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
3. The workflow pushes the branch `release/v1.2.3`, starts `release-checks.yml` on it and opens the pull request.
4. After the merge, `release.yml` finds the version that has a new date in `CHANGELOG.md`.
5. It does all checks on the merged commit. Then it publishes the zip file, `SHA256SUMS` and the tag at the same time.
6. It puts the same files on the site.

The release notes are the part of `CHANGELOG.md` for that version. A commit that gives no version a date does not make a release.

A version without a date in `CHANGELOG.md` is not released. Thus the first release can be 1.0.0, although `package.json` already has this version. The script then puts the "Unreleased" part and the 1.0.0 part together.

### The status of the release pull request
GitHub does not start workflows for a pull request from a workflow until a person approves them. Thus `prepare-release.yml` starts `release-checks.yml` on the release branch. That workflow writes the result as the commit status `Checks passed`, which the rule for `main` accepts.

The checks run on the release branch, not on `main`. Thus they cannot change the cache that `main` uses.

GitHub can also show "Approve workflows to run". You do not have to click it. If you click it, that result must also be green.

### Try the script on your computer
This command shows the release notes and changes no file:

```bash
npm run release -- prepare 1.0.0 --dry-run
```

### If there is a problem
| Problem | Solution |
|---|---|
| A check in "Release checks" fails because of a temporary error | Open the run and click "Re-run failed jobs" |
| The release pull request has a conflict, or its checks are more than seven days old | Close it and prepare the release again |
| The release run fails after the merge | Open the run and click "Re-run failed jobs". A second run does not make a second release |
| You cannot start the release run again | Push the tag yourself, as shown below |
| A new line is in the part of a released version | Move the line to "Unreleased". This can occur when a pull request is older than the release |

A tag that you push starts the same workflow. The tag must agree with `package.json` and `CHANGELOG.md`, and its commit must be on `main`. Use the commit of the merged release pull request in the place of `<commit>`:

```bash
git fetch origin && git tag v1.2.3 <commit> && git push origin v1.2.3
```

## The playground
The playground is a group of public addresses on Cloudflare Pages for versions that are not released. All persons with the link can open it, and search engines do not show it.

| Version | Address |
|---|---|
| Release candidate | `next.<project>.pages.dev`. Each new candidate replaces the previous one |
| Pull request | `pr-<number>.<project>.pages.dev`, such as `pr-12.<project>.pages.dev`. Each new commit replaces the previous one |
| A different branch | The branch name, such as `my-branch.<project>.pages.dev` |

The name of the project is `second-glass`. A failure of the playground does not stop a merge or a release.

### The preview of a pull request
`preview.yml` puts each pull request on the playground, also a draft. It writes the address in one comment, and each new commit updates this comment.

The preview does not wait for the checks. Thus you can try a change that has a failed check. Look at `Checks passed` before you merge.

Pull requests from forks and from Dependabot have no preview, because GitHub does not give them the secrets. A release pull request uses the address `next`.

The address continues to operate after the merge. Cloudflare keeps the 100 newest deployments and deletes the others after 30 days.

### Release candidates and other branches
`release-checks.yml` puts a version on the playground only after all checks pass. The pull request shows the full address as the deployment `playground`.

Each address of the playground is a separate domain. The browser keeps the progress of a player separately for each domain. Thus an error in a candidate cannot damage the progress on the public site. A new address starts without progress.

To try a branch without a pull request, start the same workflow on it:

```bash
gh workflow run release-checks.yml --repo henrykp/second-glass --ref my-branch
```

### Secrets
The two workflows use two secrets, `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`. The token must have only the permission "Account, Cloudflare Pages, Edit". If the token has an end date, make a new token before that date.

## Deploy the site
The site is https://henrykp.github.io/second-glass/. All persons can open it.

The deployment operates only when the repository variable `DEPLOY_PAGES` is `true`. To stop the deployment, use this command:

```bash
gh variable set DEPLOY_PAGES --body false --repo henrykp/second-glass
```

The site shows only the newest release. A merge into `main` without a release does not change the site. Versions such as `1.2.0-beta.1` are not possible, thus each release is a stable version.

If you release an older version, the site does not change.

The environment `github-pages` accepts deployments only from `main`. This is sufficient for the usual release. If you push a tag yourself, the pipeline publishes the release, but GitHub stops the deployment. To permit deployments from tags, do this command one time:

```bash
gh api -X POST repos/henrykp/second-glass/environments/github-pages/deployment-branch-policies -f name='v*' -f type=tag
```

## Rules for workflow files
- Use the full commit hash of each action, and write the version in a comment.
- Give each job only the permissions that it must have.
- Do not use `pull_request_target`.
