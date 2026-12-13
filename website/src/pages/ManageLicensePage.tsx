import { useEffect, useState } from "react";
import { Laptop, Mail } from "lucide-react";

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
    return new URLSearchParams(window.location.search).get("token") ?? "";
  });
  const [email, setEmail] = useState("");
  const [requestStatus, setRequestStatus] = useState<string | null>(null);
  const [session, setSession] = useState<ManageSessionData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
      window.location.href = data.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to open billing portal.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="manage-v4 mx-auto max-w-2xl space-y-8">
      <div className="manage-v4-heading">
        <div className="text-xs font-medium tracking-wider text-[#B8A9FF] uppercase">
          Atmos Peach
        </div>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white">
          Manage Activated Devices
        </h1>
        <p className="mt-2 text-sm text-white/65">
          View your active Windows device slots, deactivate a replaced PC, or recover access after
          reinstalling Windows.
        </p>
      </div>

      {!session ? (
        <form onSubmit={(e) => void handleRequestLink(e)} className="atmos-stage manage-v4-panel space-y-4 rounded-3xl p-6">
          <label className="block text-sm font-medium text-white">
            Purchase Email Address
          </label>
          <div className="flex flex-wrap gap-3">
            <input
              type="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-w-[220px] flex-1 rounded-xl border border-white/14 bg-black/40 px-4 py-2.5 text-sm text-white outline-none focus:border-[#7C5CFF]"
            />
            <button
              type="submit"
              disabled={busy}
              className="atmos-chromatic-action inline-flex items-center gap-2 rounded-xl bg-[#7C5CFF] px-5 py-2.5 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-50"
            >
              <Mail className="h-4 w-4" />
              {busy ? "Sending..." : "Send Access Link"}
            </button>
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
      ) : (
        <div className="atmos-stage manage-v4-panel space-y-5 rounded-3xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-white">{session.email}</div>
              <div className="font-mono text-xs text-white/60">
                {session.license.licenseKeyMasked}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="text-xs font-medium text-[#B8A9FF]">
                {session.license.devices.length} of {session.license.maxDevices} Windows devices
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleOpenPortal()}
                className="manage-v4-action rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10 disabled:opacity-50"
              >
                Billing & Invoices
              </button>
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
                  className="manage-v4-device flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4"
                >
                  <div className="flex items-center gap-3">
                    <Laptop className="h-4 w-4 text-[#B8A9FF]" />
                    <div>
                      <div className="text-sm font-medium text-white">{dev.name}</div>
                      <div className="font-mono text-xs text-white/55">
                        {dev.platform} · {dev.fingerprintShort}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDeactivate(dev.id)}
                    className="manage-v4-action rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10 disabled:opacity-50"
                  >
                    Deactivate
                  </button>
                </div>
              ))}
            </div>
          )}
          {error && <p className="text-xs text-rose-300">{error}</p>}
        </div>
      )}
    </div>
  );
}
