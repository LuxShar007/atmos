import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const git = spawnSync("git", ["rev-parse", "--git-path", "hooks/pre-push"], {
  cwd: root,
  encoding: "utf8",
  shell: process.platform === "win32",
});

if (git.status !== 0 || !git.stdout.trim()) {
  console.error("Could not locate this repository's Git hooks directory.");
  process.exit(git.status || 1);
}

const hookPath = path.isAbsolute(git.stdout.trim())
  ? git.stdout.trim()
  : path.resolve(root, git.stdout.trim());

const hook = [
  "#!/bin/sh",
  "set -eu",
  'ROOT="$(git rev-parse --show-toplevel)"',
  'cd "$ROOT"',
  'echo "Atmos pre-push verification: running full desktop, website, installer, and Rust checks..."',
  "npm run verify:pre-push",
  "",
].join("\n");

mkdirSync(path.dirname(hookPath), { recursive: true });
writeFileSync(hookPath, hook, "utf8");
try {
  chmodSync(hookPath, 0o755);
} catch {
  // Windows uses the file association / Git Bash to execute the hook.
}

console.log("Installed Atmos pre-push guard at:");
console.log(hookPath);
console.log("Every git push will now run npm run verify:pre-push first.");
