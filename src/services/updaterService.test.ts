import { describe, expect, it } from "vitest";
import {
  BETA_UPDATE_ENDPOINT,
  STABLE_UPDATE_ENDPOINT,
  classifyUpdateError,
  resolveUpdaterChannel,
  updaterService,
  validateUpdateCandidate,
} from "./updaterService";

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

  it("classifies unavailable manifests, corrupted archive downloads, and install errors", () => {
    const manifest = classifyUpdateError(new Error("HTTP 404 for latest.json"), "check", true);
    expect(manifest.kind).toBe("manifest-unavailable");

    const dl = classifyUpdateError(new Error("corrupted archive stream interrupted"), "download", true);
    expect(dl.kind).toBe("download-failed");

    const inst = classifyUpdateError(new Error("NSIS exit code 2"), "install", true);
    expect(inst.kind).toBe("install-failed");
  });
});

describe("validateUpdateCandidate", () => {
  it("allows valid stable-to-stable HTTPS signed updates", () => {
    expect(resolveUpdaterChannel("0.1.0")).toBe("stable");
    const res = validateUpdateCandidate({
      channel: "stable",
      currentVersion: "0.1.0",
      targetVersion: "0.1.1",
      endpointUrl: STABLE_UPDATE_ENDPOINT,
      signaturePresent: true,
      platform: "windows-x86_64",
    });
    expect(res).toEqual({ ok: true });
  });

  it("allows valid beta-to-beta updates on the persistent beta endpoint", () => {
    expect(resolveUpdaterChannel("0.1.1-rc.1")).toBe("beta");
    const res = validateUpdateCandidate({
      channel: "beta",
      currentVersion: "0.1.1-rc.1",
      targetVersion: "0.1.1-rc.2",
      endpointUrl: BETA_UPDATE_ENDPOINT,
      signaturePresent: true,
      platform: "windows-x86_64",
    });
    expect(res).toEqual({ ok: true });
  });

  it("rejects beta/prerelease manifests on stable builds", () => {
    const betaVersion = validateUpdateCandidate({
      channel: "stable",
      currentVersion: "0.1.0",
      targetVersion: "0.1.1-rc.1",
      endpointUrl: STABLE_UPDATE_ENDPOINT,
      signaturePresent: true,
      platform: "windows-x86_64",
    });
    expect(betaVersion.ok).toBe(false);

    const betaEndpoint = validateUpdateCandidate({
      channel: "stable",
      currentVersion: "0.1.0",
      targetVersion: "0.1.1",
      endpointUrl: BETA_UPDATE_ENDPOINT,
      signaturePresent: true,
      platform: "windows-x86_64",
    });
    expect(betaEndpoint.ok).toBe(false);
  });

  it("rejects unsigned updates, non-HTTPS sources, wrong platforms, invalid versions, and downgrades", () => {
    expect(
      validateUpdateCandidate({
        channel: "stable",
        currentVersion: "0.1.0",
        targetVersion: "0.1.1",
        endpointUrl: STABLE_UPDATE_ENDPOINT,
        signaturePresent: false,
        platform: "windows-x86_64",
      }).ok,
    ).toBe(false);

    expect(
      validateUpdateCandidate({
        channel: "stable",
        currentVersion: "0.1.0",
        targetVersion: "0.1.1",
        endpointUrl: "http://github.com/LuxShar007/atmos-releases/releases/latest/download/latest.json",
        signaturePresent: true,
        platform: "windows-x86_64",
      }).ok,
    ).toBe(false);

    expect(
      validateUpdateCandidate({
        channel: "stable",
        currentVersion: "0.1.0",
        targetVersion: "0.1.1",
        endpointUrl: STABLE_UPDATE_ENDPOINT,
        signaturePresent: true,
        platform: "linux-x86_64",
      }).ok,
    ).toBe(false);

    expect(
      validateUpdateCandidate({
        channel: "stable",
        currentVersion: "0.1.1",
        targetVersion: "0.1.0",
        endpointUrl: STABLE_UPDATE_ENDPOINT,
        signaturePresent: true,
        platform: "windows-x86_64",
      }).ok,
    ).toBe(false);

    expect(
      validateUpdateCandidate({
        channel: "stable",
        currentVersion: "0.1.0",
        targetVersion: "not-a-version",
        endpointUrl: STABLE_UPDATE_ENDPOINT,
        signaturePresent: true,
        platform: "windows-x86_64",
      }).ok,
    ).toBe(false);
  });

  it("disables self-updater checks when distributionChannel is msix", async () => {
    updaterService.setDistributionChannel("msix");
    await updaterService.checkForUpdates(false);
    expect(updaterService.getSnapshot().status).toBe("up-to-date");
    expect(updaterService.getSnapshot().errorMessage).toBeNull();
    updaterService.setDistributionChannel("direct");
  });
});
