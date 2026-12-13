import { useEffect, useState } from "react";
import { initializePaddle, type Paddle } from "@paddle/paddle-js";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Check, KeyRound, LoaderCircle, ShieldCheck } from "lucide-react";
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

const PEACH_TIER_IDS: readonly PeachTierId[] = [
  "PEACH_1_DEVICE",
  "PEACH_3_DEVICES",
  "PEACH_5_DEVICES",
];

export function getInitialPeachTier(search: string): PeachTierId {
  const requested = new URLSearchParams(search).get("tier");
  return PEACH_TIER_IDS.find((tier) => tier === requested) ?? "PEACH_3_DEVICES";
}

export function isPeachCheckoutAvailable(
  config: Pick<PeachConfigResponse, "checkoutEnabled"> | null,
  tier: Pick<PeachTierConfig, "configured"> | null | undefined,
): boolean {
  return config?.checkoutEnabled === true && tier?.configured === true;
}

interface PeachPageProps {
  onNavigate: (route: WebsiteRoute) => void;
}

export function PeachPage({ onNavigate }: PeachPageProps) {
  const [config, setConfig] = useState<PeachConfigResponse | null>(null);
  const [paddle, setPaddle] = useState<Paddle | null>(null);
  const [formattedPrices, setFormattedPrices] = useState<Record<string, string>>({});
  const [selectedTier, setSelectedTier] = useState<PeachTierId>(() =>
    typeof window !== "undefined" ? getInitialPeachTier(window.location.search) : "PEACH_3_DEVICES",
  );
  const [email, setEmail] = useState("");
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
  const canCheckout = isPeachCheckoutAvailable(config, activeTier) && !deliveryBlocked;
  const configurationPaused = Boolean(config && !config.checkoutEnabled && !deliveryBlocked);

  const handleSelectTier = (tier: PeachTierId) => {
    setSelectedTier(tier);
    if (checkoutState.kind === "failed") setCheckoutState({ kind: "idle" });
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setCheckoutState({
        kind: "failed",
        message: "Enter a valid email address for license delivery.",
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
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmedEmail, tier: activeTier.tier }),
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
        customer: { email: trimmedEmail },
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
    <div className="peach-page mx-auto w-full max-w-[1440px] space-y-12 xl:space-y-16">
      <div className="peach-hero relative max-w-5xl">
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
        <div className="peach-tier peach-free-card atmos-stage flex flex-col justify-between rounded-3xl p-6 sm:p-7">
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
            <motion.div
              key={t.tier}
              layout
              transition={{ type: "spring", stiffness: 330, damping: 30 }}
              className={`peach-tier relative flex flex-col justify-between rounded-3xl border p-6 sm:p-7 transition ${
                isSelected
                  ? "border-[#B8A9FF]/65 bg-gradient-to-b from-[#7C5CFF]/16 to-[#0E0E13] shadow-[0_24px_60px_-24px_rgba(124,92,255,0.45)]"
                  : "border-white/10 bg-[#0E0E13]/85 hover:-translate-y-0.5 hover:border-white/20"
              }`}
            >
              {isSelected && (
                <motion.div
                  layoutId="peach-plan-selected-surface"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-3xl border border-[#B8A9FF]/35 bg-gradient-to-b from-[#7C5CFF]/[0.055] to-transparent"
                  transition={{ type: "spring", stiffness: 330, damping: 30 }}
                />
              )}
              {isRecommended && (
                <span className="absolute -top-2.5 right-5 z-10 rounded-full border border-[#B8A9FF]/40 bg-[#7C5CFF] px-2.5 py-0.5 text-[10px] font-semibold tracking-wide text-white uppercase">
                  Most Popular
                </span>
              )}
              <div className="relative z-10">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-base font-semibold text-white">{t.name}</div>
                  {isSelected && (
                    <motion.span
                      layoutId="peach-plan-selected-check"
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#B8A9FF]/15 text-[#D4C9FF]"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </motion.span>
                  )}
                </div>
                <div className="mt-1 text-xs text-[#C6B8FF]">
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
                aria-pressed={isSelected}
                onClick={() => handleSelectTier(t.tier)}
                className={`relative z-10 mt-6 w-full rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
                  isSelected
                    ? "bg-[#7C5CFF] text-white shadow-[0_8px_24px_-10px_rgba(124,92,255,.75)]"
                    : "border border-white/15 bg-white/5 text-white hover:bg-white/10"
                }`}
              >
                {isSelected
                  ? `Selected · ${t.maxDevices} device${t.maxDevices > 1 ? "s" : ""}`
                  : `Choose ${t.maxDevices} device${t.maxDevices > 1 ? "s" : ""}`}
              </button>
            </motion.div>
          );
        })}
      </div>

      <motion.div layout className="peach-checkout atmos-stage rounded-3xl p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeTier.tier}
              initial={{ opacity: 0, y: 8, filter: "blur(5px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -5, filter: "blur(4px)" }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="text-sm font-semibold text-white">{activeTier.name}</div>
              <div className="mt-0.5 text-xs text-white/60">{activeTier.description}</div>
            </motion.div>
          </AnimatePresence>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeTier.formattedTotal ?? activeTier.tier}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              transition={{ duration: 0.2 }}
              className="text-sm font-semibold tabular-nums text-[#C6B8FF]"
            >
              {activeTier.formattedTotal ?? (activeTier.configured ? "Paddle Checkout" : "Price pending")}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t border-white/10 pt-4 text-[10px] text-white/45">
          <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-[#B8A9FF]" /> Secure Paddle checkout</span>
          <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-[#B8A9FF]" /> One-time lifetime license</span>
          <span className="inline-flex items-center gap-1.5"><KeyRound className="h-3.5 w-3.5 text-[#B8A9FF]" /> Key delivered after payment confirmation</span>
        </div>

        <form onSubmit={(e) => void handleCheckout(e)} className="mt-5 flex flex-wrap gap-3">
          <input
            id="peach-checkout-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            aria-label="Email for Atmos Peach license delivery"
            placeholder="Email address for license key delivery"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (checkoutState.kind === "failed") setCheckoutState({ kind: "idle" });
            }}
            className="min-w-[240px] flex-1 rounded-xl border border-white/14 bg-black/40 px-4 py-2.5 text-sm text-white outline-none placeholder:text-white/40 focus:border-[#7C5CFF]"
          />
          <motion.button
            type="submit"
            whileHover={canCheckout && checkoutState.kind !== "loading" ? { y: -1, scale: 1.01 } : undefined}
            whileTap={canCheckout && checkoutState.kind !== "loading" ? { scale: 0.985 } : undefined}
            disabled={!canCheckout || checkoutState.kind === "loading"}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#7C5CFF] to-[#9A7CFF] px-6 py-2.5 text-sm font-semibold text-white shadow-[0_12px_30px_-10px_rgba(124,92,255,0.7)] transition disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={checkoutState.kind === "loading" ? "loading" : canCheckout ? "ready" : "blocked"}
                initial={{ opacity: 0, y: 5, filter: "blur(3px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: -4, filter: "blur(3px)" }}
                transition={{ duration: 0.16 }}
                className="inline-flex items-center gap-2"
              >
                {checkoutState.kind === "loading" ? (
                  <>
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                    Preparing secure checkout…
                  </>
                ) : canCheckout ? (
                  <>
                    Continue with Paddle <ArrowRight className="h-4 w-4" />
                  </>
                ) : deliveryBlocked ? (
                  "Checkout paused · Email delivery setup"
                ) : (
                  "Checkout unavailable"
                )}
              </motion.span>
            </AnimatePresence>
          </motion.button>
        </form>

        {deliveryBlocked && (
          <div role="status" className="mt-4 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-100">
            Live purchases are temporarily disabled until verified email license delivery is active in Production.
          </div>
        )}

        {configurationPaused && (
          <div role="status" className="mt-4 rounded-2xl border border-white/10 bg-white/[0.035] p-4 text-xs text-white/60">
            Peach checkout is being configured. Purchasing will become available when all device plans and payment delivery settings are ready.
          </div>
        )}

        <AnimatePresence>
          {checkoutState.kind === "failed" && (
            <motion.div
              key="peach-checkout-error"
              role="alert"
              initial={{ opacity: 0, y: 8, height: 0 }}
              animate={{ opacity: 1, y: 0, height: "auto" }}
              exit={{ opacity: 0, y: -5, height: 0 }}
              transition={{ duration: 0.2 }}
              className="mt-4 overflow-hidden rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-200"
            >
              {checkoutState.message}
            </motion.div>
          )}
        </AnimatePresence>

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
      </motion.div>
    </div>
  );
}
