import { useCallback, useEffect, useState } from "react";
import {
  Check,
  Copy,
  CreditCard,
  KeyRound,
  Laptop,
  Link2,
  LogOut,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import type { WebsiteRoute } from "@/pages/HomePage";

interface AccountSummaryResponse {
  user: {
    uid: string;
    email: string;
    emailVerified: boolean;
    displayName: string | null;
    provider: string;
    createdAt: string | null;
  };
  purchases: Array<{
    orderId: string;
    tier: "PEACH_1_DEVICE" | "PEACH_3_DEVICES" | "PEACH_5_DEVICES";
    maxDevices: number;
    status: string;
    deliveryStatus: string;
    amount: string | null;
    currency: string | null;
    createdAt: string | null;
    claimedAt: string | null;
    hasLicense: boolean;
  }>;
  activeLicense: {
    licenseId: string;
    tier: "PEACH_1_DEVICE" | "PEACH_3_DEVICES" | "PEACH_5_DEVICES" | null;
    licenseKeyMasked: string;
    maxDevices: number;
    orderId: string;
    purchasedAt: string | null;
    devices: Array<{
      id: string;
      name: string;
      fingerprintShort: string;
      platform: string;
      activatedAt: string;
    }>;
  } | null;
}

export function AccountPage({ onNavigate }: { onNavigate: (route: WebsiteRoute) => void }) {
  const { user, loading, getIdToken, signOut } = useAuth();
  const [summary, setSummary] = useState<AccountSummaryResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [recoveredKey, setRecoveredKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [linkOrderId, setLinkOrderId] = useState("");

  const loadSummary = useCallback(async () => {
    const token = await getIdToken();
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/account/summary", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as AccountSummaryResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || "Unable to load account details.");
      setSummary(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load account.");
    } finally {
      setBusy(false);
    }
  }, [getIdToken]);

  useEffect(() => {
    if (!user) return;
    void loadSummary();
  }, [user, loadSummary]);

  // Confirm ?linkToken=... if user arrived from an existing-order link verification email
  useEffect(() => {
    if (!user || !user.emailVerified || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const linkToken = params.get("linkToken");
    if (!linkToken) return;

    void (async () => {
      const idToken = await getIdToken();
      if (!idToken) return;
      try {
        const res = await fetch("/api/account/link-order", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${idToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ action: "confirm", token: linkToken }),
        });
        const data = (await res.json()) as { orderId?: string; error?: string };
        const clean = new URL(window.location.href);
        clean.searchParams.delete("linkToken");
        window.history.replaceState({}, "", `${clean.pathname}${clean.search}`);
        if (!res.ok) {
          setError(data.error || "Unable to link order.");
          return;
        }
        setNotice(`Order ${data.orderId ?? ""} linked to your Atmos Account.`);
        await loadSummary();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to confirm order link.");
      }
    })();
  }, [user, getIdToken, loadSummary]);

  const handleRecoverLicense = async (orderId: string) => {
    const token = await getIdToken(true);
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/account/recover-license", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ orderId }),
      });
      const data = (await res.json()) as { licenseKey?: string; error?: string };
      if (!res.ok || !data.licenseKey) {
        throw new Error(data.error || "Unable to recover license key.");
      }
      setRecoveredKey(data.licenseKey);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to recover license key.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeactivateDevice = async (orderId: string, machineId: string) => {
    const token = await getIdToken(true);
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/account/devices", {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ orderId, machineId }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to deactivate device.");
      setNotice("Device deactivated. You can now activate Atmos Peach on another PC.");
      await loadSummary();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to deactivate device.");
    } finally {
      setBusy(false);
    }
  };

  const handleOpenPortal = async () => {
    const token = await getIdToken(true);
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/account/portal", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error || "Unable to open billing portal.");
      window.open(data.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to open billing portal.");
    } finally {
      setBusy(false);
    }
  };

  const handleRequestLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = await getIdToken(true);
    if (!token) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/account/link-order", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "request", orderId: linkOrderId.trim() }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) throw new Error(data.error || "Unable to send verification link.");
      setNotice("Verification email sent. Click the link in your inbox within 15 minutes to claim the order.");
      setLinkOrderId("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to request order link.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl py-10 text-sm text-white/60">
        Loading your Atmos Account...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <div className="atmos-stage rounded-3xl p-7 text-center">
          <h1 className="text-2xl font-semibold text-white">Sign in to view your Atmos Account</h1>
          <p className="mt-2 text-xs text-white/65 sm:text-sm">
            Only verified account owners can recover Atmos Peach keys or manage Windows devices.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate("login")}
              className="rounded-xl bg-[#7C5CFF] px-5 py-2.5 text-sm font-semibold text-white"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => onNavigate("signup")}
              className="rounded-xl border border-white/15 bg-white/6 px-5 py-2.5 text-sm font-medium text-white"
            >
              Create Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeLicense = summary?.activeLicense ?? null;
  const purchases = summary?.purchases ?? [];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-medium tracking-wider text-[#B8A9FF] uppercase">
            Atmos Account
          </div>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-white">
            {summary?.user.displayName || user.displayName || user.email}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => void signOut().then(() => onNavigate("login"))}
          className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-white/85 hover:bg-white/10"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>

      {!user.emailVerified && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-100">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-300" />
            <span>Verify your email address to unlock Atmos Peach purchases, license recovery, and device management.</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("verify-email")}
            className="rounded-lg bg-amber-400 px-3 py-1.5 font-semibold text-black"
          >
            Verify Email
          </button>
        </div>
      )}

      {notice && (
        <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-xs text-emerald-200">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Account Profile */}
      <div className="atmos-stage rounded-3xl p-6">
        <div className="text-sm font-semibold text-white">Account Profile</div>
        <div className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="text-white/45">Email</div>
            <div className="mt-1 font-medium text-white break-all">{user.email}</div>
          </div>
          <div>
            <div className="text-white/45">Provider</div>
            <div className="mt-1 font-medium text-white">
              {summary?.user.provider ?? user.providerData[0]?.providerId ?? "password"}
            </div>
          </div>
          <div>
            <div className="text-white/45">Verification</div>
            <div className="mt-1 inline-flex items-center gap-1.5 font-medium text-white">
              {user.emailVerified ? (
                <>
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  Verified
                </>
              ) : (
                "Unverified"
              )}
            </div>
          </div>
          <div>
            <div className="text-white/45">Member Since</div>
            <div className="mt-1 font-medium text-white">
              {summary?.user.createdAt
                ? new Date(summary.user.createdAt).toLocaleDateString()
                : user.metadata.creationTime
                  ? new Date(user.metadata.creationTime).toLocaleDateString()
                  : "Active"}
            </div>
          </div>
        </div>
      </div>

      {/* Atmos Peach License & Devices */}
      <div className="atmos-stage rounded-3xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-white">Atmos Peach License</div>
            <div className="mt-0.5 text-xs text-white/60">
              {activeLicense
                ? `${activeLicense.tier ?? "PEACH"} · ${activeLicense.devices.length} / ${activeLicense.maxDevices} active Windows devices`
                : "No Atmos Peach license is linked to this account yet."}
            </div>
          </div>
          {activeLicense ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy || !user.emailVerified}
                onClick={() => void handleRecoverLicense(activeLicense.orderId)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C5CFF] px-3.5 py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Recover License Key
              </button>
              <button
                type="button"
                disabled={busy || !user.emailVerified}
                onClick={() => void handleOpenPortal()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/6 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/12 disabled:opacity-50"
              >
                <CreditCard className="h-3.5 w-3.5" />
                Billing Receipt
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate("peach")}
              className="rounded-xl bg-[#7C5CFF] px-4 py-2 text-xs font-semibold text-white"
            >
              Upgrade to Atmos Peach
            </button>
          )}
        </div>

        {recoveredKey && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#B8A9FF]/35 bg-[#7C5CFF]/12 p-4">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#B8A9FF]">
                Recovered License Key (do not share)
              </div>
              <div className="mt-1 font-mono text-sm font-semibold text-white break-all">
                {recoveredKey}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(recoveredKey);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/40 px-3 py-1.5 text-xs text-white"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        )}

        {activeLicense && (
          <div className="space-y-2.5 border-t border-white/10 pt-4">
            <div className="text-xs font-medium text-white/75">Registered Windows Devices</div>
            {activeLicense.devices.length === 0 ? (
              <div className="rounded-xl border border-white/8 bg-black/30 p-3 text-xs text-white/55">
                No Windows PCs are currently activated with this key.
              </div>
            ) : (
              activeLicense.devices.map((dev) => (
                <div
                  key={dev.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/35 px-4 py-3 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <Laptop className="h-4 w-4 text-[#B8A9FF]" />
                    <div>
                      <div className="font-medium text-white">{dev.name}</div>
                      <div className="text-white/50">
                        {dev.platform} · {dev.fingerprintShort}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDeactivateDevice(activeLicense.orderId, dev.id)}
                    className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/20 disabled:opacity-50"
                  >
                    Deactivate
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Purchase History */}
      <div className="atmos-stage rounded-3xl p-6 space-y-4">
        <div className="text-sm font-semibold text-white">Purchase History</div>
        {purchases.length === 0 ? (
          <div className="text-xs text-white/55">No purchases associated with this account yet.</div>
        ) : (
          <div className="space-y-2">
            {purchases.map((p) => (
              <div
                key={p.orderId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/30 px-4 py-3 text-xs"
              >
                <div>
                  <div className="font-medium text-white">
                    Atmos Peach ({p.maxDevices} Device{p.maxDevices > 1 ? "s" : ""})
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-white/50">{p.orderId}</div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[11px] capitalize text-white/80">
                    {p.status}
                  </span>
                  <span className="text-white/50">
                    {p.createdAt ? new Date(p.createdAt).toLocaleDateString() : ""}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Existing Customer Order Linking */}
        <form onSubmit={(e) => void handleRequestLink(e)} className="border-t border-white/10 pt-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-medium text-white/85">
            <Link2 className="h-3.5 w-3.5 text-[#B8A9FF]" />
            Purchased Atmos Peach before creating an account?
          </div>
          <p className="text-[11px] text-white/55">
            Enter your Order Reference (`peach_...`) or Paddle Transaction ID (`txn_...`) matching your verified email. We will email a 15-minute confirmation link to prove ownership.
          </p>
          <div className="flex flex-wrap gap-2.5">
            <input
              type="text"
              value={linkOrderId}
              onChange={(e) => setLinkOrderId(e.target.value)}
              placeholder="peach_... or txn_..."
              className="min-w-[220px] flex-1 rounded-xl border border-white/14 bg-black/45 px-3.5 py-2 text-xs text-white outline-none placeholder:text-white/35 focus:border-[#7C5CFF]"
            />
            <button
              type="submit"
              disabled={busy || !user.emailVerified || !linkOrderId.trim()}
              className="rounded-xl border border-white/15 bg-white/8 px-4 py-2 text-xs font-medium text-white hover:bg-white/14 disabled:opacity-50"
            >
              Send Verification Link
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
