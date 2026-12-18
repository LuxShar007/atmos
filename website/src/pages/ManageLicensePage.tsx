import { useEffect, useState } from "react";
import { Check, Copy, Download, KeyRound, Laptop, Mail, RefreshCw, ShieldAlert } from "lucide-react";
import { AtmosOtpInput } from "@/components/AtmosOtpInput";
import {
  AtmosBubbleButton,
  AtmosBubbleSurface,
  AtmosChromaticCta,
  AtmosStatusBadge,
} from "@/components/AtmosUI";

interface ManagedDevice {
  id: string;
  name: string;
  fingerprintShort: string;
  platform: string;
  activatedAt: string;
}

interface ManageSessionData {
  email: string;
  license: {
    licenseId: string;
    tier: "PEACH_1_DEVICE" | "PEACH_3_DEVICES" | "PEACH_5_DEVICES" | null;
    licenseKeyMasked: string;
    maxDevices: number;
    devices: ManagedDevice[];
  };
}

export function ManageLicensePage() {
  const [token, setToken] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    const url = new URL(window.location.href);
    const paramToken = url.searchParams.get("token") ?? "";
    if (paramToken) {
      url.searchParams.delete("token");
      window.history.replaceState({}, "", `${url.pathname}${url.search}`);
    }
    return paramToken;
  });
  const [email, setEmail] = useState("");
  const [requestStatus, setRequestStatus] = useState<string | null>(null);
  const [session, setSession] = useState<ManageSessionData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Recovery & Compromised Key Replacement state
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveryMethod, setRecoveryMethod] = useState<"otp" | "recovery_code">("otp");
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [recoveryChallengeId, setRecoveryChallengeId] = useState<string | null>(null);
  const [recoveryOtp, setRecoveryOtp] = useState("");
  const [recoveryCodeInput, setRecoveryCodeInput] = useState("");
  const [recoveryCooldown, setRecoveryCooldown] = useState(0);
  const [recoveryResult, setRecoveryResult] = useState<{
    replacementKey?: string;
    recoveryCode?: string;
    devices?: ManagedDevice[];
    maxDevices?: number;
    licenseKeyMasked?: string;
  } | null>(null);
  const [recoveryCopied, setRecoveryCopied] = useState(false);
  const [recoveryConfirmed, setRecoveryConfirmed] = useState(false);

  useEffect(() => {
    if (recoveryCooldown <= 0) return;
    const t = window.setTimeout(() => setRecoveryCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [recoveryCooldown]);

  useEffect(() => {
    if (!token) return;
    setBusy(true);
    setError(null);
    void fetch(`/api/peach/manage?token=${encodeURIComponent(token)}`)
      .then(async (r) => {
        const data = (await r.json()) as ManageSessionData & { error?: string };
        if (!r.ok) throw new Error(data.error || "Invalid or expired management link.");
        setSession(data);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Unable to load license session.");
      })
      .finally(() => setBusy(false));
  }, [token]);

  const handleRequestLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setRequestStatus(null);
    setError(null);
    try {
      const res = await fetch("/api/peach/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      if (!res.ok) {
        const d = (await res.json()) as { error?: string };
        throw new Error(d.error || "Unable to send management link.");
      }
      setRequestStatus(
        "If an Atmos Peach purchase exists for that email, a 30-minute management link has been sent.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeactivate = async (machineId: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/peach/manage", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, machineId }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        license?: ManageSessionData["license"];
        error?: string;
      };
      if (!res.ok || !data.license) {
        throw new Error(data.error || "Failed to deactivate device.");
      }
      setSession((prev) => (prev ? { ...prev, license: data.license! } : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to deactivate device.");
    } finally {
      setBusy(false);
    }
  };

  const handleOpenPortal = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/peach/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        throw new Error(data.error || "Unable to open billing portal.");
      }
      const portalUrl = new URL(data.url);
      if (
        portalUrl.protocol !== "https:" ||
        !(portalUrl.hostname === "paddle.com" || portalUrl.hostname.endsWith(".paddle.com"))
      ) {
        throw new Error("Invalid billing portal destination.");
      }
      window.location.href = portalUrl.toString();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to open billing portal.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-8 pb-12">
      <div className="space-y-3">
        <AtmosStatusBadge label="Atmos Peach · Device Management" finish="gold" />
        <h1 className="atmos-editorial-heading">Manage Activated Devices</h1>
        <p className="atmos-editorial-sub">
          View your active Windows device slots, deactivate a replaced PC, or recover access after
          reinstalling Windows.
        </p>
      </div>

      {!session ? (
        <AtmosBubbleSurface className="rounded-3xl p-6">
          <form onSubmit={(e) => void handleRequestLink(e)} className="space-y-4">
            <label className="block text-sm font-medium text-white">
              Purchase Email Address
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="email"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="min-w-[220px] flex-1 rounded-xl border border-white/14 bg-black/40 px-4 py-2.5 text-sm text-white outline-none focus:border-[#8065FF]"
              />
              <AtmosChromaticCta type="submit" disabled={busy} className="px-5 py-2.5 text-sm">
                <span className="inline-flex items-center gap-2">
                  <Mail className="h-4 w-4" />
                  {busy ? "Sending..." : "Send Access Link"}
                </span>
              </AtmosChromaticCta>
            </div>
            {requestStatus && <p className="text-xs text-emerald-300">{requestStatus}</p>}
            {error && <p className="text-xs text-rose-300">{error}</p>}
            <div className="border-t border-white/10 pt-3">
              <label className="block text-xs text-white/55">Have a verification token?</label>
              <input
                type="text"
                placeholder="Paste management token"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white outline-none"
              />
            </div>
          </form>
        </AtmosBubbleSurface>
      ) : (
        <AtmosBubbleSurface className="space-y-5 rounded-3xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-white">{session.email}</div>
              <div className="font-mono text-xs text-white/60">
                {session.license.licenseKeyMasked}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="text-xs font-medium text-[#D5CAFF]">
                {session.license.devices.length} of {session.license.maxDevices} Windows devices
              </div>
              <AtmosBubbleButton
                type="button"
                disabled={busy}
                onClick={() => void handleOpenPortal()}
                className="px-3.5 py-1.5 text-xs font-medium text-white"
              >
                Billing &amp; Invoices
              </AtmosBubbleButton>
            </div>
          </div>

          {session.license.devices.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 text-xs text-white/65">
              No devices are currently activated. Both slots are available.
            </div>
          ) : (
            <div className="space-y-3">
              {session.license.devices.map((dev) => (
                <div
                  key={dev.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4"
                >
                  <div className="flex items-center gap-3">
                    <Laptop className="h-4 w-4 text-[#D5CAFF]" />
                    <div>
                      <div className="text-sm font-medium text-white">{dev.name}</div>
                      <div className="font-mono text-xs text-white/55">
                        {dev.platform} · {dev.fingerprintShort}
                      </div>
                    </div>
                  </div>
                  <AtmosBubbleButton
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDeactivate(dev.id)}
                    className="px-3.5 py-1.5 text-xs font-medium text-white"
                  >
                    Deactivate
                  </AtmosBubbleButton>
                </div>
              ))}
            </div>
          )}
          {error && <p className="text-xs text-rose-300">{error}</p>}
        </AtmosBubbleSurface>
      )}

      {/* Recover or Replace Compromised Licence / Rotate Recovery Code */}
      <AtmosBubbleSurface className="space-y-4 rounded-3xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <ShieldAlert className="h-4 w-4 text-[#F3B6CF]" />
              Recover or Replace Licence
            </div>
            <p className="mt-1 text-xs text-white/60">
              Think your key was leaked or activated on an unknown PC? Verify with email OTP or
              your Atmos Recovery Code to inspect devices, revoke the compromised key, or rotate
              your Recovery Code.
            </p>
          </div>
          <AtmosBubbleButton
            type="button"
            onClick={() => {
              setRecoveryOpen((v) => !v);
              setError(null);
            }}
            className="px-3.5 py-1.5 text-xs font-medium text-white"
          >
            {recoveryOpen ? "Hide Recovery" : "My licence key is compromised"}
          </AtmosBubbleButton>
        </div>

        {recoveryOpen && (
          <div className="space-y-4 border-t border-white/10 pt-4">
            <div className="flex flex-wrap gap-2">
              <AtmosBubbleButton
                type="button"
                active={recoveryMethod === "otp"}
                onClick={() => setRecoveryMethod("otp")}
                className="px-3 py-1.5 text-xs text-white"
              >
                Verify with Email OTP
              </AtmosBubbleButton>
              <AtmosBubbleButton
                type="button"
                active={recoveryMethod === "recovery_code"}
                onClick={() => setRecoveryMethod("recovery_code")}
                className="px-3 py-1.5 text-xs text-white"
              >
                Use Atmos Recovery Code
              </AtmosBubbleButton>
            </div>

            <div className="space-y-3">
              <input
                type="email"
                placeholder="Original purchase email"
                value={recoveryEmail}
                onChange={(e) => setRecoveryEmail(e.target.value)}
                className="w-full rounded-xl border border-white/14 bg-black/40 px-4 py-2.5 text-sm text-white outline-none focus:border-[#8065FF]"
              />

              {recoveryMethod === "otp" ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <AtmosBubbleButton
                      type="button"
                      disabled={busy || recoveryCooldown > 0 || !recoveryEmail.trim()}
                      onClick={async () => {
                        setBusy(true);
                        setError(null);
                        try {
                          const res = await fetch("/api/peach/recovery", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              action: "request_otp",
                              purpose: "recover_key",
                              email: recoveryEmail.trim(),
                            }),
                          });
                          const d = (await res.json()) as {
                            challengeId?: string | null;
                            error?: string;
                          };
                          if (!res.ok) throw new Error(d.error || "Failed to send OTP.");
                          setRecoveryChallengeId(d.challengeId ?? null);
                          setRecoveryCooldown(60);
                          setRequestStatus(
                            "If an Atmos Peach purchase exists for that email, a 6-digit code was sent (expires in 10 minutes).",
                          );
                        } catch (err) {
                          setError(err instanceof Error ? err.message : "Failed to send OTP.");
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="px-4 py-2 text-xs font-medium text-white"
                    >
                      {recoveryCooldown > 0
                        ? `Resend in ${recoveryCooldown}s`
                        : "Send 6-Digit Code"}
                    </AtmosBubbleButton>
                    <span className="text-[11px] text-white/50">Expires in 10 minutes</span>
                  </div>
                  <AtmosOtpInput
                    value={recoveryOtp}
                    onChange={setRecoveryOtp}
                    disabled={busy}
                    error={Boolean(error)}
                  />
                </div>
              ) : (
                <input
                  type="text"
                  placeholder="ATMOS-REC-XXXX-XXXX-..."
                  value={recoveryCodeInput}
                  onChange={(e) => setRecoveryCodeInput(e.target.value)}
                  className="w-full rounded-xl border border-white/14 bg-black/40 px-4 py-2.5 font-mono text-xs text-white outline-none focus:border-[#8065FF]"
                />
              )}

              <div className="flex flex-wrap gap-2.5">
                <AtmosBubbleButton
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setError(null);
                    try {
                      const res = await fetch("/api/peach/recovery", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          action: "inspect",
                          email: recoveryEmail.trim(),
                          challengeId: recoveryMethod === "otp" ? recoveryChallengeId : undefined,
                          otp: recoveryMethod === "otp" ? recoveryOtp : undefined,
                          recoveryCode:
                            recoveryMethod === "recovery_code" ? recoveryCodeInput : undefined,
                        }),
                      });
                      const d = (await res.json()) as {
                        ok?: boolean;
                        error?: string;
                        license?: ManageSessionData["license"];
                      };
                      if (!res.ok || !d.ok || !d.license) {
                        throw new Error(d.error || "Verification failed.");
                      }
                      setRecoveryResult({
                        devices: d.license.devices,
                        maxDevices: d.license.maxDevices,
                        licenseKeyMasked: d.license.licenseKeyMasked,
                      });
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Inspection failed.");
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="px-4 py-2 text-xs font-medium text-white"
                >
                  Inspect Devices
                </AtmosBubbleButton>

                <AtmosChromaticCta
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setError(null);
                    try {
                      const res = await fetch("/api/peach/recovery", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          action: "replace_key",
                          email: recoveryEmail.trim(),
                          challengeId: recoveryMethod === "otp" ? recoveryChallengeId : undefined,
                          otp: recoveryMethod === "otp" ? recoveryOtp : undefined,
                          recoveryCode:
                            recoveryMethod === "recovery_code" ? recoveryCodeInput : undefined,
                        }),
                      });
                      const d = (await res.json()) as {
                        ok?: boolean;
                        error?: string;
                        replacementKey?: string;
                        recoveryCode?: string;
                      };
                      if (!res.ok || !d.ok || !d.replacementKey) {
                        throw new Error(d.error || "Key replacement failed.");
                      }
                      setRecoveryResult({
                        replacementKey: d.replacementKey,
                        recoveryCode: d.recoveryCode,
                      });
                      setRecoveryConfirmed(false);
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Key replacement failed.");
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="px-4 py-2 text-xs font-semibold"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <RefreshCw className="h-3.5 w-3.5" />
                    Revoke Compromised &amp; Issue Replacement Key
                  </span>
                </AtmosChromaticCta>
              </div>
            </div>

            {recoveryResult?.devices && (
              <div className="space-y-2 rounded-2xl border border-white/10 bg-black/30 p-4 text-xs">
                <div className="font-semibold text-white">
                  {recoveryResult.licenseKeyMasked} · {recoveryResult.devices.length} of{" "}
                  {recoveryResult.maxDevices} devices
                </div>
                {recoveryResult.devices.map((dev) => (
                  <div key={dev.id} className="flex items-center justify-between gap-2 text-white/75">
                    <span>
                      {dev.name} ({dev.platform} · {dev.fingerprintShort})
                    </span>
                  </div>
                ))}
              </div>
            )}

            {recoveryResult?.replacementKey && (
              <div className="space-y-3 rounded-2xl border border-[#8065FF]/45 bg-[#120F22] p-4 text-xs">
                <div className="flex items-center gap-2 font-semibold text-white">
                  <KeyRound className="h-4 w-4 text-[#D5CAFF]" />
                  Replacement Key &amp; New Recovery Code Issued
                </div>
                <div className="rounded-xl border border-white/10 bg-black/50 p-3 font-mono text-white">
                  <div>Replacement Key: {recoveryResult.replacementKey}</div>
                  {recoveryResult.recoveryCode && (
                    <div className="mt-2 text-[#F3B6CF]">
                      New Recovery Code (save now — shown once): {recoveryResult.recoveryCode}
                    </div>
                  )}
                </div>
                {recoveryResult.recoveryCode && (
                  <div className="flex flex-wrap items-center gap-2">
                    <AtmosBubbleButton
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(recoveryResult.recoveryCode!);
                        setRecoveryCopied(true);
                      }}
                      className="px-3 py-1.5 text-xs text-white"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        {recoveryCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {recoveryCopied ? "Copied" : "Copy Recovery Code"}
                      </span>
                    </AtmosBubbleButton>
                    <AtmosBubbleButton
                      type="button"
                      onClick={() => {
                        const blob = new Blob(
                          [
                            `Atmos Peach Recovery Code\n\nRecovery Code: ${recoveryResult.recoveryCode}\n\nKeep this code safe. It cannot be recovered from our database.\n`,
                          ],
                          { type: "text/plain;charset=utf-8" },
                        );
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = "atmos-peach-recovery-code.txt";
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      className="px-3 py-1.5 text-xs text-white"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Download className="h-3.5 w-3.5" />
                        Save .txt
                      </span>
                    </AtmosBubbleButton>
                    <label className="flex items-center gap-2 text-white/80">
                      <input
                        type="checkbox"
                        checked={recoveryConfirmed}
                        onChange={(e) => setRecoveryConfirmed(e.target.checked)}
                        className="accent-[#8065FF]"
                      />
                      I have saved my Recovery Code safely
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </AtmosBubbleSurface>

      <AtmosBubbleSurface className="rounded-3xl p-5 text-xs leading-relaxed text-white/65">
        <div className="font-semibold text-white">Data Deletion &amp; Privacy Rights</div>
        <p className="mt-1.5">
          Need to erase your stored purchase email, management tokens, or device activation records
          under the India DPDP Act, 2023?{" "}
          <a
            href="mailto:studioa5mos@gmail.com?subject=Atmos%20Data%20Deletion%20Request"
            className="text-[#D5CAFF] underline"
          >
            Request data deletion via email
          </a>
          .
        </p>
      </AtmosBubbleSurface>
    </div>
  );
}
