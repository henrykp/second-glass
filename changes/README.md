# Release notes of the next changes

The title of a pull request is its line in the release notes. If one line is not sufficient, add a file to this folder in the same pull request. The text of the file then replaces the title.

- Give the file the name of the change, such as `tour-language.md`.
- Write a list. Each line starts with `- ` and describes one change that a user can see.
- Do not write a section title, a version or a date. The type in the title selects the part of the notes.
- The type must be `feat`, `fix`, `perf` or `revert`, or have a `!`. The notes do not show the other types.

```markdown
- A new user can select the language on the first card of the tour.
```

The files stay here after a release. You can delete the files of released versions at any time. Refer to [docs/ci.md](../docs/ci.md).
