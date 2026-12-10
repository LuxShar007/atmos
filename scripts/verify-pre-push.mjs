import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function run(label, command, args, cwd = root) {
  console.log("\n" + "=".repeat(72));
  console.log("VERIFY: " + label);
  console.log("=".repeat(72));

  const result = spawnSync(command, args, {
    cwd,
    stdio: "inherit",
    shell: process.platform === "win32",
  });

  if (result.error) {
    console.error(result.error);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error("\nFAILED: " + label + " (exit " + result.status + ")");
    console.error("Push stopped. Fix the failure and run npm run verify:pre-push again.");
    process.exit(result.status ?? 1);
  }
}

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const cargo = "cargo";

const projects = [
  { name: "desktop", cwd: root, install: true, audit: true, scripts: ["check:versions", "typecheck", "lint", "test", "build"] },
  { name: "website", cwd: path.join(root, "website"), install: true, audit: true, scripts: ["typecheck", "test", "build"] },
  { name: "installer frontend", cwd: path.join(root, "installer"), install: true, audit: false, scripts: ["typecheck", "build"] },
];

for (const project of projects) {
  if (project.install) run(project.name + " dependency install (lockfile)", npm, ["ci"], project.cwd);
  if (project.audit) run(project.name + " production dependency audit", npm, ["audit", "--omit=dev"], project.cwd);
  for (const scriptName of project.scripts) {
    run(project.name + " npm run " + scriptName, npm, ["run", scriptName], project.cwd);
  }
}

const rustProjects = [
  { name: "desktop Rust", manifest: "src-tauri/Cargo.toml" },
  { name: "installer Rust", manifest: "installer/src-tauri/Cargo.toml" },
];

for (const project of rustProjects) {
  run(project.name + " formatting", cargo, ["fmt", "--manifest-path", project.manifest, "--check"]);
  run(project.name + " Clippy (warnings are errors)", cargo, ["clippy", "--manifest-path", project.manifest, "--all-targets", "--", "-D", "warnings"]);
  run(project.name + " tests", cargo, ["test", "--manifest-path", project.manifest]);
}

console.log("\nALL LOCAL PRE-PUSH CHECKS PASSED.");
console.log("The Windows Tauri packaging and installer smoke tests still run as mandatory GitHub Actions CI checks.");
