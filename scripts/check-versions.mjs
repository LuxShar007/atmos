import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

function readJsonVersion(relPath) {
  const full = path.join(root, relPath);
  const data = JSON.parse(fs.readFileSync(full, "utf8"));
  return String(data.version ?? "").trim();
}

function readCargoVersion(relPath) {
  const full = path.join(root, relPath);
  const text = fs.readFileSync(full, "utf8");
  const match = /^version\s*=\s*"([^"]+)"/m.exec(text);
  return match ? match[1].trim() : "";
}

function readWebsiteTargetVersion(relPath) {
  const full = path.join(root, relPath);
  const text = fs.readFileSync(full, "utf8");
  const match = /UPCOMING_APP_VERSION\s*=\s*"([^"]+)"/.exec(text)
    ?? /STABLE_FALLBACK_RELEASE[\s\S]*?version:\s*"([^"]+)"/.exec(text);
  return match ? match[1].trim() : "";
}

const versions = [
  ["package.json", readJsonVersion("package.json")],
  ["src-tauri/Cargo.toml", readCargoVersion("src-tauri/Cargo.toml")],
  ["src-tauri/tauri.conf.json", readJsonVersion("src-tauri/tauri.conf.json")],
  ["installer/package.json", readJsonVersion("installer/package.json")],
  ["installer/src-tauri/Cargo.toml", readCargoVersion("installer/src-tauri/Cargo.toml")],
  ["installer/src-tauri/tauri.conf.json", readJsonVersion("installer/src-tauri/tauri.conf.json")],
  ["website/src/config/release.ts", readWebsiteTargetVersion("website/src/config/release.ts")],
];

const expected = versions[0][1];
const mismatches = versions.filter(([, version]) => !version || version !== expected);

if (!expected || mismatches.length > 0) {
  console.error("Version mismatch detected across Atmos manifests:");
  for (const [file, version] of versions) {
    console.error(`  - ${file}: ${version || "<missing>"}`);
  }
  process.exit(1);
}

console.log(`All ${versions.length} Atmos manifests match version ${expected}.`);
