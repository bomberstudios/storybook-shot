# Contributing

## Layout

- `src/manager.js`: registers the toolbar button (manager side; everything runs there).
- `src/capture.js`: finds what the story draws, renders it with modern-screenshot, crops it, writes
  the clipboard or starts a download.
- `manager.js`: entry for Storybook versions that resolve an addon's manager by path instead of by
  `exports`.
- `test/`: the end-to-end test and its fixture Storybook.
- `docs/`: the README's pictures and the catalog icon (not published to npm).

There is no build step: Storybook bundles the addon's manager entry itself.

## Tests

```sh
npm install
npx playwright install chromium
npm test            # Storybook 8, 9, 10 and 11, in turn
node test/run.mjs 11  # one version
```

For each version, `test/run.mjs` packs this package (exactly what npm would publish), installs it into
a copy of `test/fixture` with that Storybook, builds it, and runs `test/e2e.mjs`. That serves the
build, clicks the toolbar button in headless Chromium, and checks what reached the clipboard (size of
the crop, pixels inside and around the story, transparency with Shift), the download with Alt, a
dialog portalled outside the story's root, and `shot: { disable: true }`. Set `KEEP_FIXTURE=1` to keep
the built fixture for a look. The tests run in Chromium; Firefox and Safari have been checked by hand.

CI runs the same on every push and pull request, and weekly, so a new Storybook release that breaks the
addon shows up without a commit. A new major version of Storybook goes in `SUPPORTED` in
`test/run.mjs` and in the matrix in `.github/workflows/test.yml`.

## Releasing

Releases are staged on npm by `.github/workflows/publish.yml` when a `v*` tag is pushed,
through npm's trusted publishing (no token; provenance attached), and go live once a maintainer
approves them with 2FA.

1. Move the Unreleased entries in `CHANGELOG.md` under the new version, and update the links at the
   bottom. Commit and push to `main`, and wait for the Test workflow to pass.
2. Bump the version, which commits and tags it: `npm version 1.1.0`.
3. Push the commit and the tag: `git push --follow-tags`. The workflow waits for the Test run on
   that commit, checks the tag matches `package.json`, and stages the version (`npm stage publish`).
4. Optionally publish a GitHub release for the tag, for the notes: `gh release create v1.1.0 --notes-file <notes>`.
5. Approve the staged version on npmjs.com, or with `npm stage list` and `npm stage approve <id>`.
   Until then it is not installable.

### First release only

Trusted publishing is set up on the package's page on npmjs.com, so the package has to exist first:

1. `npm login`, then `npm publish --access public` from a clean checkout of the release commit.
2. On npmjs.com, the package's Settings, Trusted Publisher: GitHub Actions, owner `bomberstudios`,
   repository `storybook-shot`, workflow `publish.yml`, no environment. Leave "Allow npm publish"
   unchecked: the workflow only stages. It must see its first publish within two days.
3. From then on, releases go through the workflow. Provenance needs the repository to be public.
