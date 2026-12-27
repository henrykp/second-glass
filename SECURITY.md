# Security

## Versions that get corrections
Only the newest release and the `main` branch get security corrections.

## Report a problem
Do not open a public issue for a security problem.

1. Open the [private report form](https://github.com/henrykp/second-glass/security/advisories/new).
2. Tell us which version, browser and operating system you use.
3. Give the steps that show the problem, and tell us its effect.

We will try to answer in seven days. We will tell you when a correction is available. If you agree, we will include your name in the release notes.

## Scope
Second Glass is a static page. It has no server, no accounts and no analytics. It keeps settings and scores only in the browser. It loads fonts from Google Fonts.

These subjects are important to us:
- Script injection in the page.
- A changed file in `vendor/` or a changed development package.
- A problem in the GitHub workflows, such as access to a secret.
