import { afterEach, describe, expect, it, vi } from "vitest";
import { LiveKeygenAdminGateway } from "../api/_lib/vercelAdapters";

const policies = {
  PEACH_1_DEVICE: "policy-one",
  PEACH_3_DEVICES: "policy-three",
  PEACH_5_DEVICES: "policy-five",
};

describe("Peach Keygen policy authentication", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("repairs TOKEN policies to MIXED and leaves LICENSE/MIXED policies unchanged", async () => {
    const strategy = new Map([
      ["policy-one", "TOKEN"],
      ["policy-three", "LICENSE"],
      ["policy-five", "MIXED"],
    ]);
    const calls: Array<{ url: string; method: string; body?: string }> = [];

    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      calls.push({ url, method, body: typeof init?.body === "string" ? init.body : undefined });
      const policyId = url.split("/").pop()!;
      if (method === "GET") {
        return new Response(
          JSON.stringify({
            data: {
              id: policyId,
              attributes: { authenticationStrategy: strategy.get(policyId) },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/vnd.api+json" } },
        );
      }

      const body = JSON.parse(String(init?.body)) as {
        data?: { attributes?: { authenticationStrategy?: string } };
      };
      const next = body.data?.attributes?.authenticationStrategy ?? "";
      strategy.set(policyId, next);
      return new Response(
        JSON.stringify({
          data: { id: policyId, attributes: { authenticationStrategy: next } },
        }),
        { status: 200, headers: { "Content-Type": "application/vnd.api+json" } },
      );
    }));

    const gateway = new LiveKeygenAdminGateway("account-id", "admin-token", policies);
    await gateway.ensurePeachPoliciesLicenseAuthentication();

    expect(strategy.get("policy-one")).toBe("MIXED");
    expect(strategy.get("policy-three")).toBe("LICENSE");
    expect(strategy.get("policy-five")).toBe("MIXED");
    expect(calls.filter((call) => call.method === "PATCH")).toHaveLength(1);
    expect(calls.find((call) => call.method === "PATCH")?.body).toContain('"authenticationStrategy":"MIXED"');
  });

  it("explains that Keygen policy.update permission is required when a policy cannot be repaired", async () => {
    vi.stubGlobal("fetch", vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if ((init?.method ?? "GET") === "PATCH") {
        return new Response(
          JSON.stringify({ errors: [{ code: "FORBIDDEN" }] }),
          { status: 403, headers: { "Content-Type": "application/vnd.api+json" } },
        );
      }
      return new Response(
        JSON.stringify({
          data: { id: "policy-one", attributes: { authenticationStrategy: "TOKEN" } },
        }),
        { status: 200, headers: { "Content-Type": "application/vnd.api+json" } },
      );
    }));

    const gateway = new LiveKeygenAdminGateway("account-id", "read-only-token", policies);
    await expect(gateway.ensurePeachPoliciesLicenseAuthentication()).rejects.toThrow(
      /policy\.update permission/,
    );
  });
});
