// Builds the fixture Storybook at a given major version with this package installed from its packed
// tarball (exactly what npm would publish), then runs the end-to-end test against it.
//
//   node test/run.mjs 10        one version
//   node test/run.mjs           every supported version, in turn
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SUPPORTED = ["8", "9", "10", "11"];
const repo = join(dirname(fileURLToPath(import.meta.url)), "..");
const versions = process.argv.slice(2).length ? process.argv.slice(2) : SUPPORTED;
const keep = process.env.KEEP_FIXTURE === "1";

const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: "inherit", env: { ...process.env, STORYBOOK_DISABLE_TELEMETRY: "1" } });

const failed = [];
for (const version of versions) {
  console.log(`\n=== Storybook ${version} ===`);
  const work = mkdtempSync(join(tmpdir(), `storybook-shot-sb${version}-`));
  try {
    cpSync(join(repo, "test", "fixture"), work, { recursive: true });
    writeFileSync(join(work, "package.json"), JSON.stringify({ name: `fixture-sb${version}`, private: true, type: "module" }, null, 2));
    run("npm", ["pack", "--silent", "--pack-destination", work], repo);
    const tarball = readdirSync(work).find((f) => f.endsWith(".tgz"));
    // react is there for Storybook 8, whose core imports it even in an HTML project.
    run("npm", ["install", "--no-audit", "--no-fund", "--loglevel=error", `storybook@${version}`, `@storybook/html-vite@${version}`, "react@18", "react-dom@18", `./${tarball}`], work);
    run("npx", ["storybook", "build", "--quiet", "-o", "storybook-static"], work);
    run("node", [join(repo, "test", "e2e.mjs"), join(work, "storybook-static")], repo);
  } catch {
    failed.push(version);
  } finally {
    if (keep) console.log(`fixture kept at ${work}`);
    else rmSync(work, { recursive: true, force: true });
  }
}

if (failed.length) {
  console.error(`\nFailed on Storybook ${failed.join(", ")}`);
  process.exit(1);
}
console.log(`\nPassed on Storybook ${versions.join(", ")}`);
