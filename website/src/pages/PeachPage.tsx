import { useEffect, useState } from "react";
import { initializePaddle, type Paddle } from "@paddle/paddle-js";
import { Check, KeyRound, ShieldCheck } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import type { WebsiteRoute } from "@/pages/HomePage";

export type PeachTierId = "PEACH_1_DEVICE" | "PEACH_3_DEVICES" | "PEACH_5_DEVICES";

export interface TierDefinition {
  tier: PeachTierId;
  name: string;
  description: string;
  maxDevices: 1 | 3 | 5;
  features: string[];
}

export const PEACH_TIER_DEFINITIONS: TierDefinition[] = [
  {
    tier: "PEACH_1_DEVICE",
    name: "Atmos Peach — 1 Device",
    description: "One-time lifetime license for one active Windows PC.",
    maxDevices: 1,
    features: ["Lifetime access", "All Atmos Peach features", "One active Windows PC"],
  },
  {
    tier: "PEACH_3_DEVICES",
    name: "Atmos Peach — 3 Devices",
    description: "One-time lifetime license for up to three active Windows PCs.",
    maxDevices: 3,
    features: ["Lifetime access", "All Atmos Peach features", "Up to three active Windows PCs"],
  },
  {
    tier: "PEACH_5_DEVICES",
    name: "Atmos Peach — 5 Devices",
    description: "One-time lifetime license for up to five active Windows PCs.",
    maxDevices: 5,
    features: ["Lifetime access", "All Atmos Peach features", "Up to five active Windows PCs"],
  },
];

interface PeachTierConfig {
  tier: PeachTierId;
  label: string;
  maxDevices: number;
  subtitle: string;
  configured: boolean;
  priceId: string | null;
}

interface PeachConfigResponse {
  edition: string;
  environment: "sandbox" | "production" | null;
  paddleClientToken: string | null;
  deliveryConfigured?: boolean;
  checkoutEnabled?: boolean;
  countryCode: string | null;
  tiers: PeachTierConfig[];
}

interface PeachPageProps {
  onNavigate: (route: WebsiteRoute) => void;
}

export function PeachPage({ onNavigate }: PeachPageProps) {
  const { user, getIdToken } = useAuth();
  const [config, setConfig] = useState<PeachConfigResponse | null>(null);
  const [paddle, setPaddle] = useState<Paddle | null>(null);
  const [formattedPrices, setFormattedPrices] = useState<Record<string, string>>({});
  const [selectedTier, setSelectedTier] = useState<PeachTierId>("PEACH_3_DEVICES");
  const [checkoutState, setCheckoutState] = useState<
    | { kind: "idle" }
    | { kind: "loading" }
    | { kind: "failed"; message: string }
  >({ kind: "idle" });

  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        const res = await fetch("/api/peach/config");
        if (!res.ok) return;
        const data = (await res.json()) as PeachConfigResponse;
        if (cancelled) return;
        setConfig(data);

        if (!data.environment || !data.paddleClientToken) {
          return;
        }

        const hasPaymentLinkTxn =
          typeof window !== "undefined" &&
          new URLSearchParams(window.location.search).has("_ptxn");

        const paddleInstance = await initializePaddle({
          environment: data.environment,
          token: data.paddleClientToken,
          eventCallback: (event) => {
            if (event.name === "checkout.completed") {
              if (typeof window !== "undefined" && window.location.search.includes("_ptxn=")) {
                const url = new URL(window.location.href);
                url.searchParams.delete("_ptxn");
                window.history.replaceState({}, "", `${url.pathname}${url.search}`);
              }
              onNavigate("welcome");
            } else if (event.name === "checkout.closed") {
              if (typeof window !== "undefined" && window.location.search.includes("_ptxn=")) {
                const url = new URL(window.location.href);
                url.searchParams.delete("_ptxn");
                window.history.replaceState({}, "", `${url.pathname}${url.search}`);
              }
              setCheckoutState((prev) =>
                prev.kind === "loading" || hasPaymentLinkTxn
                  ? { kind: "failed", message: "Checkout closed before payment completion." }
                  : prev,
              );
            } else if (event.name === "checkout.error") {
              setCheckoutState({
                kind: "failed",
                message: "Payment could not be completed. No license was issued.",
              });
            }
          },
        });
        if (!paddleInstance || cancelled) return;
        setPaddle(paddleInstance);

        const priceItems = data.tiers
          .filter((t): t is PeachTierConfig & { priceId: string } => Boolean(t.priceId))
          .map((t) => ({ priceId: t.priceId, quantity: 1 }));

        if (priceItems.length > 0) {
          const preview = await paddleInstance.PricePreview({
            items: priceItems,
            ...(data.countryCode ? { address: { countryCode: data.countryCode } } : {}),
          });
          if (cancelled) return;
          const map: Record<string, string> = {};
          for (const detail of preview.data.details.lineItems) {
            map[detail.price.id] = detail.formattedTotals.total;
          }
          setFormattedPrices(map);
        }
      } catch {
        // Keep Price pending state if preview fails
      }
    }

    void init();
    return () => {
      cancelled = true;
    };
  }, [onNavigate]);

  const tiers = PEACH_TIER_DEFINITIONS.map((def) => {
    const serverTier = config?.tiers.find((t) => t.tier === def.tier);
    const priceId = serverTier?.priceId ?? null;
    const configured = Boolean(serverTier?.configured);
    const formattedTotal = priceId ? (formattedPrices[priceId] ?? null) : null;
    return {
      ...def,
      priceId,
      configured,
      formattedTotal,
    };
  });

  const activeTier = tiers.find((t) => t.tier === selectedTier) ?? tiers[0]!;
  const deliveryBlocked =
    config?.environment === "production" && config.deliveryConfigured === false;
  const canCheckout = activeTier.configured && !deliveryBlocked;

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onNavigate("login");
      return;
    }
    if (!user.emailVerified) {
      onNavigate("verify-email");
      return;
    }
    const idToken = await getIdToken(true);
    if (!idToken) {
      setCheckoutState({
        kind: "failed",
        message: "Your session expired. Please sign in again.",
      });
      return;
    }

    if (!config?.environment || !config?.paddleClientToken || !paddle) {
      setCheckoutState({
        kind: "failed",
        message: "Paddle environment or client token is not configured on the server.",
      });
      return;
    }

    setCheckoutState({ kind: "loading" });
    try {
      const res = await fetch("/api/peach/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ tier: activeTier.tier }),
      });
      const data = (await res.json()) as {
        transactionId?: string;
        error?: string;
      };
      if (!res.ok || !data.transactionId) {
        setCheckoutState({
          kind: "failed",
          message: data.error || "Checkout is currently unavailable.",
        });
        return;
      }

      paddle.Checkout.open({
        transactionId: data.transactionId,
        ...(user.email ? { customer: { email: user.email } } : {}),
        settings: {
          displayMode: "overlay",
          variant: "one-page",
          successUrl: `${window.location.origin}/welcome`,
        },
      });
    } catch (err) {
      setCheckoutState({
        kind: "failed",
        message: err instanceof Error ? err.message : "Unable to initiate checkout.",
      });
    }
  };

  return (
    <div className="space-y-10">
      <div className="max-w-3xl">
        <div className="text-xs font-medium tracking-wider text-[#B8A9FF] uppercase">
          Editions
        </div>
        <h1 className="mt-2 text-4xl font-semibold tracking-[-0.03em] text-white sm:text-5xl">
          Atmos Free & Atmos Peach.
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-white/65 sm:text-base">
          Atmos Free is free forever with no account required. Atmos Peach is a one-time lifetime
          purchase with identical premium features across 1, 3, or 5 Windows device options.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-4">
        <div className="atmos-stage flex flex-col justify-between rounded-3xl p-6">
          <div>
            <div className="text-base font-semibold text-white">Atmos Free</div>
            <div className="mt-1 text-xs text-white/60">Free forever · No account</div>
            <ul className="mt-5 space-y-2 text-xs text-white/75">
              {[
                "Essential scenes (Drift, Still, Focus)",
                "Basic Pulse WASAPI visualizer",
                "Windows media & .lrc lyrics",
                "Basic widgets & primary wallpaper",
                "Standard built-in themes",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#36D1B7]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("download")}
            className="mt-6 w-full rounded-xl border border-white/15 bg-white/6 px-4 py-2.5 text-xs font-medium text-white transition hover:bg-white/12"
          >
            Download Atmos
          </button>
        </div>

        {tiers.map((t) => {
          const isSelected = t.tier === activeTier.tier;
          const isRecommended = t.tier === "PEACH_3_DEVICES";
          return (
            <div
              key={t.tier}
              className={`relative flex flex-col justify-between rounded-3xl border p-6 transition ${
                isSelected
                  ? "border-[#7C5CFF]/60 bg-gradient-to-b from-[#7C5CFF]/14 to-[#0E0E13] shadow-[0_24px_60px_-24px_rgba(124,92,255,0.45)]"
                  : "border-white/10 bg-[#0E0E13]/85 hover:-translate-y-0.5 hover:border-white/20"
              }`}
            >
              {isRecommended && (
                <span className="absolute -top-2.5 right-5 rounded-full border border-[#B8A9FF]/40 bg-[#7C5CFF] px-2.5 py-0.5 text-[10px] font-semibold tracking-wide text-white uppercase">
                  Most Popular
                </span>
              )}
              <div>
                <div className="text-base font-semibold text-white">{t.name}</div>
                <div className="mt-1 text-xs text-[#B8A9FF]">
                  {t.formattedTotal
                    ? `${t.formattedTotal} · One-time lifetime`
                    : t.configured
                      ? "One-time lifetime"
                      : "Unavailable"}
                </div>
                <ul className="mt-5 space-y-2 text-xs text-white/80">
                  {t.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B8A9FF]" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTier(t.tier)}
                className={`mt-6 w-full rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
                  isSelected
                    ? "bg-[#7C5CFF] text-white"
                    : "border border-white/15 bg-white/5 text-white hover:bg-white/10"
                }`}
              >
                {isSelected
                  ? `Selected (${t.maxDevices} Device${t.maxDevices > 1 ? "s" : ""})`
                  : `Select ${t.maxDevices} Device${t.maxDevices > 1 ? "s" : ""}`}
              </button>
            </div>
          );
        })}
      </div>

      <div className="atmos-stage rounded-3xl p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-white">{activeTier.name}</div>
            <div className="mt-0.5 text-xs text-white/60">{activeTier.description}</div>
          </div>
          <div className="text-sm font-semibold text-[#B8A9FF]">
            {activeTier.formattedTotal ?? (activeTier.configured ? "Paddle Checkout" : "Price pending")}
          </div>
        </div>

        {!user ? (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/12 bg-black/40 p-4">
            <div className="text-xs text-white/75">
              Sign in with a verified Atmos Account to link your Atmos Peach license and device slots.
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate("login")}
                className="rounded-xl bg-[#7C5CFF] px-4 py-2 text-xs font-semibold text-white hover:brightness-110"
              >
                Sign In to Purchase
              </button>
              <button
                type="button"
                onClick={() => onNavigate("signup")}
                className="rounded-xl border border-white/15 bg-white/6 px-4 py-2 text-xs font-medium text-white hover:bg-white/12"
              >
                Create Account
              </button>
            </div>
          </div>
        ) : !user.emailVerified ? (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4">
            <div className="text-xs text-amber-100">
              Verify <strong>{user.email}</strong> before purchasing Atmos Peach.
            </div>
            <button
              type="button"
              onClick={() => onNavigate("verify-email")}
              className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-semibold text-black"
            >
              Verify Email
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleCheckout(e)} className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 rounded-xl border border-white/12 bg-black/40 px-4 py-2.5 text-xs text-white/80">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <span>Purchasing as <strong className="text-white">{user.email}</strong></span>
            </div>
            <button
              type="submit"
              disabled={!canCheckout || checkoutState.kind === "loading"}
              className="w-full rounded-xl bg-[#7C5CFF] px-6 py-2.5 text-sm font-semibold text-white shadow-[0_12px_30px_-10px_rgba(124,92,255,0.7)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {checkoutState.kind === "loading"
                ? "Opening Checkout..."
                : canCheckout
                  ? `Buy ${activeTier.name}`
                  : deliveryBlocked
                    ? "Checkout paused (delivery setup pending)"
                    : "Checkout unavailable"}
            </button>
          </form>
        )}

        {deliveryBlocked && (
          <div className="mt-4 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-100">
            Live purchases are temporarily disabled until verified email license delivery is active in Production.
          </div>
        )}

        {checkoutState.kind === "failed" && (
          <div className="mt-4 rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-200">
            {checkoutState.message}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 text-xs text-white/55">
          <button
            type="button"
            onClick={() => onNavigate("manage")}
            className="inline-flex items-center gap-1.5 text-[#B8A9FF] hover:underline"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Manage devices or recover key
          </button>
          <div className="flex gap-3">
            <button type="button" onClick={() => onNavigate("terms")} className="hover:text-white">
              Terms
            </button>
            <button type="button" onClick={() => onNavigate("refunds")} className="hover:text-white">
              Refund Policy
            </button>
            <button type="button" onClick={() => onNavigate("privacy")} className="hover:text-white">
              Privacy
            </button>
          </div>
        </div>
      </div>

      {/* Atmos Peach FAQ */}
      <div className="atmos-stage rounded-3xl p-6 sm:p-7">
        <h2 className="text-lg font-semibold text-white">Atmos Peach FAQ</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 text-xs leading-relaxed text-white/70 md:grid-cols-2">
          <div>
            <div className="font-semibold text-white">Do all 3 tiers include the same features?</div>
            <div>Yes. Every tier unlocks Aurora &amp; Pulse scenes, Beat-Orbit edge light, EQ bands, multi-monitor, advanced widgets, and Theme Studio. Only the active PC limit differs (1, 3, or 5).</div>
          </div>
          <div>
            <div className="font-semibold text-white">How do I receive &amp; activate my key?</div>
            <div>After payment settles, your key is emailed to the address entered above. Paste it in Atmos → Settings → License → Activate.</div>
          </div>
          <div>
            <div className="font-semibold text-white">What if I switch or reinstall my Windows PC?</div>
            <div>You can deactivate your old device inside Atmos or on the Manage License page and activate your replacement PC anytime.</div>
          </div>
          <div>
            <div className="font-semibold text-white">What is the refund policy?</div>
            <div>Full 14-day refund if Atmos Peach fails to activate or run on a supported Windows 10/11 PC.</div>
          </div>
        </div>
      </div>
    </div>
  );
}
