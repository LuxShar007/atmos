import { describe, expect, it } from "vitest";
import {
  TRUSTED_RELEASE_ASSET_PREFIX,
  classifyUpdateError,
  compareSemver,
  resolveUpdaterChannel,
  validateUpdateCandidate,
} from "./updaterService";

const stableManifest =
  TRUSTED_RELEASE_ASSET_PREFIX + "v1.0.1/latest.json";
const betaManifest =
  TRUSTED_RELEASE_ASSET_PREFIX + "v1.0.1-rc.2/latest-beta.json";

describe("classifyUpdateError", () => {
  it("detects offline state and network failures", () => {
    const offline = classifyUpdateError(new Error("Request failed"), "check", false);
    expect(offline.kind).toBe("offline");

    const dns = classifyUpdateError(new Error("dns lookup failed"), "check", true);
    expect(dns.kind).toBe("offline");
  });

  it("blocks and classifies invalid cryptographic signatures", () => {
    const sigErr = classifyUpdateError(
      new Error("minisign signature verification failed"),
      "download",
      true,
    );
    expect(sigErr.kind).toBe("invalid-signature");
  });

  it("classifies missing release manifests and download/install failures", () => {
    const manifest = classifyUpdateError(
      new Error("HTTP 404: latest.json was not found"),
      "check",
      true,
    );
    expect(manifest.kind).toBe("manifest-unavailable");

    const dl = classifyUpdateError(new Error("corrupted archive stream interrupted"), "download", true);
    expect(dl.kind).toBe("download-failed");

    const inst = classifyUpdateError(new Error("NSIS exit code 2"), "install", true);
    expect(inst.kind).toBe("install-failed");
  });
});

describe("compareSemver", () => {
  it("distinguishes newer, equal and older installed versions", () => {
    expect(compareSemver("1.0.2", "1.0.1")).toBe(1);
    expect(compareSemver("1.0.1", "1.0.1")).toBe(0);
    expect(compareSemver("1.0.0", "1.0.1")).toBe(-1);
    expect(compareSemver("not-a-version", "1.0.1")).toBeNull();
  });
});

describe("validateUpdateCandidate", () => {
  it("allows a published signed stable update from the stable manifest", () => {
    expect(resolveUpdaterChannel("1.0.0")).toBe("stable");
    expect(
      validateUpdateCandidate({
        channel: "stable",
        currentVersion: "1.0.0",
        targetVersion: "1.0.1",
        endpointUrl: stableManifest,
        signaturePresent: true,
        platform: "windows-x86_64",
      }),
    ).toEqual({ ok: true });
  });

  it("allows a published signed beta update from the beta manifest", () => {
    expect(resolveUpdaterChannel("1.0.1-rc.1")).toBe("beta");
    expect(
      validateUpdateCandidate({
        channel: "beta",
        currentVersion: "1.0.1-rc.1",
        targetVersion: "1.0.1-rc.2",
        endpointUrl: betaManifest,
        signaturePresent: true,
        platform: "windows-x86_64",
      }),
    ).toEqual({ ok: true });
  });

  it("rejects beta manifests and prerelease versions on stable builds", () => {
    expect(
      validateUpdateCandidate({
        channel: "stable",
        currentVersion: "1.0.0",
        targetVersion: "1.0.1-rc.1",
        endpointUrl: stableManifest,
        signaturePresent: true,
        platform: "windows-x86_64",
      }).ok,
    ).toBe(false);

    expect(
      validateUpdateCandidate({
        channel: "stable",
        currentVersion: "1.0.0",
        targetVersion: "1.0.1",
        endpointUrl: betaManifest,
        signaturePresent: true,
        platform: "windows-x86_64",
      }).ok,
    ).toBe(false);
  });

  it("rejects unsigned updates, untrusted URLs, wrong platforms, invalid versions, and downgrades", () => {
    const base = {
      channel: "stable" as const,
      currentVersion: "1.0.0",
      targetVersion: "1.0.1",
      endpointUrl: stableManifest,
      signaturePresent: true,
      platform: "windows-x86_64",
    };

    expect(validateUpdateCandidate({ ...base, signaturePresent: false }).ok).toBe(false);
    expect(
      validateUpdateCandidate({
        ...base,
        endpointUrl: "https://evil.example/releases/latest.json",
      }).ok,
    ).toBe(false);
    expect(validateUpdateCandidate({ ...base, platform: "linux-x86_64" }).ok).toBe(false);
    expect(
      validateUpdateCandidate({ ...base, currentVersion: "1.0.2", targetVersion: "1.0.1" }).ok,
    ).toBe(false);
    expect(
      validateUpdateCandidate({ ...base, targetVersion: "not-a-version" }).ok,
    ).toBe(false);
  });
});
