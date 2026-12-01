import { describe, expect, it } from "vitest";
import { classifyUpdateError } from "./updaterService";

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

  it("classifies unavailable manifests, download errors, and install errors", () => {
    const manifest = classifyUpdateError(new Error("HTTP 404 for latest.json"), "check", true);
    expect(manifest.kind).toBe("manifest-unavailable");

    const dl = classifyUpdateError(new Error("stream interrupted"), "download", true);
    expect(dl.kind).toBe("download-failed");

    const inst = classifyUpdateError(new Error("NSIS exit code 2"), "install", true);
    expect(inst.kind).toBe("install-failed");
  });
});
