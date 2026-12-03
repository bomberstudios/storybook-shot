# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.0.2] - 2026-12-03

### Changed

- README: image URLs are absolute, so the pictures render on the Storybook addon catalog.
- Releases are staged on npm when a `v*` tag is pushed, instead of when a GitHub release is
  published.

## [1.0.1] - 2026-12-02

### Changed

- README: an introduction saying what the addon is for, and title-case headings.
- Catalog icon: Phosphor's camera, thin weight, on orange.

## [1.0.0] - 2026-12-02

### Added

- Toolbar button that copies the current story's canvas to the clipboard as a PNG, without
  Storybook's interface. Alt/Option-click downloads it instead; Shift-click leaves the background
  out.
- Tight crop around what the story draws, with a margin, widened to fit box-shadows, and including
  dialogs and popovers the story portals into `<body>`.
- `shot` story parameter: `margin`, `scale`, `transparent`, `disable`.
- Support for Storybook 8, 9, 10 and 11, with any framework.
- End-to-end tests against every supported Storybook version.

[Unreleased]: https://github.com/bomberstudios/storybook-shot/compare/v1.0.2...HEAD
[1.0.2]: https://github.com/bomberstudios/storybook-shot/compare/v1.0.1...v1.0.2
[1.0.1]: https://github.com/bomberstudios/storybook-shot/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/bomberstudios/storybook-shot/releases/tag/v1.0.0
