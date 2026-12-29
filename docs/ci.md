# Pipeline, releases and code review

The workflows are in `.github/workflows/`.

| Workflow | Start | Function |
|---|---|---|
| `ci.yml` | Each pull request and each push to `main` | Does all checks. On `main`, it also makes the release candidate and puts it on the playground |
| `checks.yml` | `ci.yml` calls it | Contains the checks |
| `title.yml` | Each pull request, also after a change of its title | Examines the [title](#the-title-of-a-pull-request) |
| `code-review.yml` | Each pull request that is ready for review | Claude reads the change and writes comments |
| `preview.yml` | Each pull request from a branch of this repository | Puts the pull request on the playground |
| `security.yml` | Pull request, push to `main`, each Monday | CodeQL and dependency review |
| `release.yml` | A person starts it | Calculates the version, waits for the approval of the owner and publishes the release candidate |
| `site.yml` | `release.yml` calls it, or a person starts it | Puts the files of a published release on the site |

Dependabot looks for new versions of the npm packages and the actions each month.

## Checks
| Job | Function |
|---|---|
| Code and documents | ESLint, the document check and `actionlint` for the workflow files |
| Unit tests | `npm test` |
| Site files | Puts the app files in one folder and gives them [one version](#one-version-for-all-files). All subsequent jobs use this folder |
| Browser (chromium, 1/4 to 4/4) | Opens the app, plays all drills and opens all theory topics in three languages. Each job does a different part of the steps |
| Browser (chromium, text) | Examines the text on all screens in three languages |
| Browser (webkit, 1/4 to 4/4) | Does the same four parts in the Safari engine |
| Checks passed | Shows one result for all checks |

ESLint shows its messages on the changed lines of the pull request.

### The parts of the browser check
`tests/browser/smoke.js` divides its steps. Each step is in exactly one part. The table `COST` in this file has the time of each slow step. If you add a step of more than 5 seconds, add it to `COST`. Then the parts stay equal.

Each step has a time limit of 120 seconds plus four times its value in `COST`. A step that does not end stops the job with its name. If a new step is slow, a correct value in `COST` also gives it more time.

If you change the quantity of parts, change all values of `part` in `checks.yml`. For five parts, they are `1/5` to `5/5`.

No browser job installs packages of Ubuntu, because the package server is sometimes very slow:
- The computer of GitHub has the libraries of Chromium.
- The WebKit jobs operate in the [image of Playwright](https://playwright.dev/docs/docker), which contains WebKit and its libraries. The job "Site files" reads the version of the image from `package-lock.json`. Thus an update of the npm package also updates the image.

The name of the image ends with `resolute`, the name of Ubuntu 26.04. If a new version of Playwright has no such image, the WebKit jobs cannot start. Then change this name in `checks.yml`.

## Automated code review
Claude reviews each pull request from a branch of this repository. It does not review pull requests from forks or from Dependabot, because GitHub does not give them the secrets. A person must review those.

The review cannot approve, change or merge code. It is not part of `Checks passed`. But an open conversation stops the merge, because the protection of `main` has the rule "Require conversation resolution".

The review uses the model Claude Sonnet 5.6 with medium effort. The options `--model` and `--effort` in `code-review.yml` set them.

The skill [pull-request](../.claude/skills/pull-request/SKILL.md) tells an agent how to answer the comments and how to take a pull request to the merge. `node tools/pr.js` shows the checks, the open conversations, the comments and the next step.

The review uses the Claude subscription of the owner. The secret `CLAUDE_CODE_OAUTH_TOKEN` contains the token. Each review uses a part of the usage limits of the subscription. The [monthly API credits](https://support.claude.com/en/articles/17154008-monthly-api-credits-for-max-ultra-and-team-plans) of the subscription do not pay for this action.

Only the owner can make the token, because it belongs to their account. Do not write it in a file, an issue or a chat. To replace it, do these steps:

1. Make a new token:

```bash
claude setup-token
```

2. Put it in the secret. The command asks for the value:

```bash
gh secret set CLAUDE_CODE_OAUTH_TOKEN --repo henrykp/second-glass
```

Do not add an API key or the inputs `anthropic_federation_rule_id` and `anthropic_organization_id` to the action. Those methods use the credits of the Claude Console.

If the job stops with `result is_error:true`, Claude did not complete the review. The step "Show the reason of the failure" shows the error. If the error is about a limit or the token, do these steps:

1. Look at the usage limits of the subscription in the [Claude settings](https://claude.ai/settings/usage). If a limit is full, wait until it resets.
2. If the limits are not full, replace the token.
3. Click "Re-run failed jobs".

## The title of a pull request
The title becomes the title of the merge commit on `main`. The release tool does not read the other commits of the branch. The title has the format of [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/): a type, a colon and a text, such as `fix: Correct the glass bounce`. A scope is possible, such as `fix(tour): Show the languages`.

The type tells the release tool how to change the version:

| Type | Use it for | Version |
|---|---|---|
| `feat` | A new function that a user can see | minor |
| `fix` | A correction that a user can see | patch |
| `perf` | The app is faster | patch |
| `revert` | The removal of an earlier change from the app | patch |
| `docs`, `test`, `ci`, `build`, `refactor`, `style`, `chore` | A change that a user cannot see | no change |
| Any type with `!`, such as `feat!` | A change that breaks the saved progress of a user | major |

The largest change after the last tag gives the version. If no commit changes the version, there is nothing to release.

The check "Pull request title" examines the format. To correct a title, change it on GitHub. The check then starts again, and a new commit is not necessary.

The release notes show the text of the title. For a longer text, add a file to [changes/](../changes/README.md).

## Make a release
The release publishes files that the checks already examined. It does not build them again, and it has no pull request.

1. Look at the [release candidate](https://next.second-glass.pages.dev). It is the newest commit of `main`.
2. Open [Release](https://github.com/henrykp/second-glass/actions/workflows/release.yml) and click "Run workflow". Do not write a version.
3. Open the run and read the version and the notes in its summary.
4. Click "Review deployments", select `production` and click "Approve and deploy".

To stop the release, click "Reject". Nothing is published before the approval.

You can also start it from a terminal:

```bash
gh workflow run release.yml --repo henrykp/second-glass --ref main
```

If the calculated version is incorrect, give a version yourself. It must be higher than the last release:

```bash
gh workflow run release.yml --repo henrykp/second-glass --ref main -f version=1.2.3
```

### The release agent
Claude Code has a release agent in [.claude/agents/release.md](../.claude/agents/release.md). It examines if a release is ready, starts it, verifies it and finds the cause of problems. It cannot approve for you. Example: "Use the release agent to make a release".

If you change the pipeline, change this file also.

### What the pipeline does
1. After each push to `main`, `ci.yml` builds the site files one time and does all checks on them.
2. It puts these files in one zip file and signs it with an [attestation](https://docs.github.com/en/actions/concepts/security/artifact-attestations). GitHub keeps this release candidate for 90 days.
3. It puts the same files on the playground.
4. `release.yml` calculates the version and the notes from the commits after the last tag.
5. It gets the candidate of the same commit. It makes sure that `ci.yml` made the file from this commit of `main`.
6. After the approval, it publishes the tag, the zip file, `SHA256SUMS` and the notes at the same time.
7. `site.yml` gets the zip file from the release and puts its files on the site.

The tag is the only location of the release version. `package.json` does not contain it. [CHANGELOG.md](../CHANGELOG.md) shows only the versions until 1.0.2, and the [releases page](https://github.com/henrykp/second-glass/releases) shows all versions.

### Go back to an earlier release
This command puts the files of an earlier release on the site again. It does not change the tags or the releases:

```bash
gh workflow run site.yml --repo henrykp/second-glass --ref main -f tag=v1.0.1
```

### Prepare the repository one time
The owner does these steps before the first release.

1. Make the environment `production`. It accepts only `main`, and the owner must approve each deployment. The number is the GitHub account `henrykp`:

```bash
gh api -X PUT repos/henrykp/second-glass/environments/production --input - <<< '{"reviewers":[{"type":"User","id":26636958}],"prevent_self_review":false,"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}' && gh api -X POST repos/henrykp/second-glass/environments/production/deployment-branch-policies -f name=main -f type=branch
```

2. Permit only "Create a merge commit", with the title and the text of the pull request. Let GitHub delete the branch after the merge. Then the next pull request of a chain gets the base `main`:

```bash
gh api -X PATCH repos/henrykp/second-glass -F allow_merge_commit=true -F allow_squash_merge=false -F allow_rebase_merge=false -f merge_commit_title=PR_TITLE -f merge_commit_message=PR_BODY -F delete_branch_on_merge=true
```

3. Make the published releases immutable. Then no person can change their files or move their tags:

```bash
gh api -X PUT repos/henrykp/second-glass/immutable-releases
```

4. Add the check of the title to the rules of `main`. Then an incorrect title stops the merge:

```bash
gh api repos/henrykp/second-glass/rulesets/30628345 --jq '{rules: [.rules[] | if .type == "required_status_checks" then .parameters.required_status_checks |= (map(select(.context != "Pull request title")) + [{context: "Pull request title"}]) else . end]}' | gh api -X PUT repos/henrykp/second-glass/rulesets/30628345 --input -
```

Without step 1, the release stops with an error before it publishes a file. Without step 2, the title of the merge commit has no type, so the release notes do not contain the change. Without step 4, an incorrect title shows a failed check but does not stop the merge.

### Try the tool on your computer
These commands show the next version and its notes. They change no file:

```bash
git fetch --tags && npm run -s release -- next
```

```bash
npm run -s release -- notes
```

### If there is a problem
| Problem | Solution |
|---|---|
| "No release candidate" | Wait for the CI run of the newest commit on `main`. If a check failed because of a temporary error, click "Re-run failed jobs" in that run |
| "There is nothing to release" | No commit after the last tag changes the version. Refer to [the title of a pull request](#the-title-of-a-pull-request) |
| "No approval" | The environment `production` has no required reviewer. Do the steps in [Prepare the repository one time](#prepare-the-repository-one-time) |
| "A commit without a type" | The commit is not in the notes and does not change the version. If this is incorrect, start the release with an exact version and correct the notes on the releases page |
| A new release waits and does not start | A different release waits for an approval. Approve or reject it |
| `main` changed before the approval | The release still publishes the commit of its plan. To release the newest commit, reject this run and start a new one |
| The release job cannot make the tag, and `main` has newer workflow files | Reject or cancel the run, then start a new one |
| The release exists, but the site did not change | Click "Re-run failed jobs", or start `site.yml` with the tag |

A tag that a person pushes does not start a workflow.

## One version for all files
A browser or a server can have files of an earlier version in its cache for some minutes after a deployment. `npm run site` prevents a page with files of different versions:

1. It calculates a version from the contents of all site files. The same files always give the same version. This is not the version of the release.
2. It adds this version to the address of each script and style in `index.html`, such as `js/main.js?v=60a453f2364e`. The app also adds it to the files that it loads later.
3. It writes the version into each script and style.
4. It adds a short script to the page. Each file must have the version of the page. If not, the app does not start. The page gets these files from the server again and loads again, one time.

If the files still have different versions after the second attempt, the app starts, and the console shows a message. If the browser storage is closed, there is no second attempt.

The files in the repository do not change. Thus a double click on `index.html` opens the app without a build. A page that is open during a deployment can get a newer picture or sound file. It does not load again, because a new load stops a rally.

`tools/site.js` does this work. `tests/site.test.js` and one step of the browser test examine it.

## The playground
The playground is a group of public addresses on Cloudflare Pages for versions that are not released. All persons with the link can open it, and search engines do not show it.

| Version | Address |
|---|---|
| Release candidate | `next.<project>.pages.dev`. It shows the newest commit of `main` that passed the checks |
| Pull request | `pr-<number>.<project>.pages.dev`, such as `pr-12.<project>.pages.dev`. Each new commit replaces the previous one |

The name of the project is `second-glass`. A failure of the playground does not stop a merge or a release.

### The preview of a pull request
`preview.yml` puts each pull request on the playground, also a draft. It writes the address in one comment, and each new commit updates this comment.

The preview does not wait for the checks. Thus you can try a change that has a failed check. Look at `Checks passed` before you merge.

Pull requests from forks and from Dependabot have no preview, because GitHub does not give them the secrets.

The address continues to operate after the merge. Cloudflare keeps the 100 newest deployments and deletes the others after 30 days.

### Release candidates
`ci.yml` puts a commit of `main` on the playground only after all checks pass. Each address of the playground is a separate domain. The browser keeps the progress of a player separately for each domain. Thus an error in a candidate cannot damage the progress on the public site. A new address starts without progress.

To try a branch, open a draft pull request. Its preview shows the branch.

### Secrets
`ci.yml` and `preview.yml` use two secrets, `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`. The token must have only the permission "Account, Cloudflare Pages, Edit". If the token has an end date, make a new token before that date.

## Deploy the site
The site is https://henrykp.github.io/second-glass/. All persons can open it.

The deployment operates only when the repository variable `DEPLOY_PAGES` is `true`. To stop the deployment, use this command:

```bash
gh variable set DEPLOY_PAGES --body false --repo henrykp/second-glass
```

The site shows the newest release, or the release that a person selected in `site.yml`. A merge into `main` does not change the site. Versions such as `1.2.0-beta.1` are not possible, thus each release is a stable version.

The environment `github-pages` accepts deployments only from `main`.

## Rules for workflow files
- Use the full commit hash of each action, and write the version in a comment.
- Give each job only the permissions that it must have.
- Do not use `pull_request_target`.
