// Release helper.
//
//   node scripts/release.mjs <version>        move the Unreleased changelog entries under <version>,
//                                             commit that, then `npm version` (commit + tag)
//   node scripts/release.mjs notes <version>  print <version>'s changelog section (the release notes)
//
// After the first form: `git push --follow-tags`.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const CHANGELOG = new URL("../CHANGELOG.md", import.meta.url);
const [cmd, arg] = process.argv.slice(2);
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const fail = (message) => {
  console.error(message);
  process.exit(1);
};

/** The lines between the `## [heading]` line and the next `## [` or the link definitions. */
function section(text, heading) {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => l.startsWith(`## [${heading}]`));
  if (start === -1) return null;
  let end = lines.findIndex((l, i) => i > start && (l.startsWith("## [") || /^\[[^\]]+\]: /.test(l)));
  if (end === -1) end = lines.length;
  return lines.slice(start + 1, end).join("\n").trim();
}

if (cmd === "notes") {
  const notes = arg && section(readFileSync(CHANGELOG, "utf8"), arg.replace(/^v/, ""));
  if (!notes) fail(`No changelog section for ${arg}`);
  console.log(notes);
} else {
  const version = cmd;
  if (!/^\d+\.\d+\.\d+$/.test(version ?? "")) fail("usage: node scripts/release.mjs <x.y.z> | notes <x.y.z>");
  if (git("status", "--porcelain")) fail("The working tree is not clean");
  if (git("branch", "--show-current") !== "main") fail("Release from main");

  const previous = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
  let text = readFileSync(CHANGELOG, "utf8");
  if (!section(text, "Unreleased")) fail("Nothing under Unreleased in CHANGELOG.md");
  if (section(text, version) !== null) fail(`CHANGELOG.md already has ${version}`);

  const today = new Date().toISOString().slice(0, 10);
  text = text.replace("## [Unreleased]\n", `## [Unreleased]\n\n## [${version}] - ${today}\n`);
  const unreleased = /^\[Unreleased\]: (.*)\/compare\/.*$/m.exec(text);
  if (!unreleased) fail("No [Unreleased] link at the bottom of CHANGELOG.md");
  const repo = unreleased[1];
  text = text.replace(
    unreleased[0],
    `[Unreleased]: ${repo}/compare/v${version}...HEAD\n[${version}]: ${repo}/compare/v${previous}...v${version}`,
  );
  writeFileSync(CHANGELOG, text);

  git("add", "CHANGELOG.md");
  git("commit", "-m", `Changelog: add ${version}`);
  execFileSync("npm", ["version", version], { stdio: "inherit" });
  console.log(`\nTagged v${version}. Push with: git push --follow-tags`);
}
