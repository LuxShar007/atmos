import { useCallback, useEffect, useRef, useState } from "react";
import {
  getPaddleInstance,
  initializePaddle,
  type Paddle,
  type PaddleEventData,
} from "@paddle/paddle-js";
import { Check, KeyRound, RefreshCw } from "lucide-react";
import {
  AtmosBubbleButton,
  AtmosBubbleSurface,
  AtmosChromaticCta,
  AtmosSlowMeltLogo,
  AtmosStatusBadge,
} from "@/components/AtmosUI";
import { RefractedText } from "@/components/reactdrops/refracted-text";
import { WINDOWS_INSTALL_CONFIG } from "@/config/atmosMedia";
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

type AsyncLoadStatus = "loading" | "ready" | "error";
type SubLoadStatus = "idle" | "loading" | "ready" | "error";

let activeCheckoutEventHandler: ((event: PaddleEventData) => void) | null = null;
let pendingPaddleInit: { key: string; promise: ReturnType<typeof initializePaddle> } | null = null;

function getOrStartPaddleInit(
  environment: "sandbox" | "production",
  token: string,
): ReturnType<typeof initializePaddle> {
  const key = `${environment}:${token}`;
  if (pendingPaddleInit && pendingPaddleInit.key === key) {
    return pendingPaddleInit.promise;
  }

  const startedPromise = initializePaddle({
    environment,
    token,
    eventCallback: (event) => {
      activeCheckoutEventHandler?.(event);
    },
  });
  pendingPaddleInit = { key, promise: startedPromise };
  const clearPending = () => {
    if (pendingPaddleInit?.promise === startedPromise) {
      pendingPaddleInit = null;
    }
  };
  startedPromise.then(clearPending, clearPending);
  return startedPromise;
}

export const paddlePageNavigation = {
  reloadPage(): void {
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  },
};

export function PeachPage({ onNavigate }: PeachPageProps) {
  const [config, setConfig] = useState<PeachConfigResponse | null>(null);
  const [configStatus, setConfigStatus] = useState<AsyncLoadStatus>("loading");
  const [configAttempt, setConfigAttempt] = useState(0);
  const [paddle, setPaddle] = useState<Paddle | null>(null);
  const [paddleStatus, setPaddleStatus] = useState<SubLoadStatus>("idle");
  const [pricePreviewStatus, setPricePreviewStatus] = useState<SubLoadStatus>("idle");
  const onNavigateRef = useRef(onNavigate);
  onNavigateRef.current = onNavigate;
  const [previewCurrency, setPreviewCurrency] = useState<string | null>(null);
  const [formattedPrices, setFormattedPrices] = useState<Record<string, string>>({});
  const [selectedTier, setSelectedTier] = useState<PeachTierId>("PEACH_3_DEVICES");
  const [email, setEmail] = useState("");
  const [ageAndPolicyConsent, setAgeAndPolicyConsent] = useState(false);
  const [checkoutState, setCheckoutState] = useState<
    | { kind: "idle" }
    | { kind: "loading" }
    | { kind: "failed"; message: string }
  >({ kind: "idle" });

  const handlePaddleEvent = useCallback((event: PaddleEventData) => {
    const hasPaymentLinkTxn =
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).has("_ptxn");

    if (event.name === "checkout.completed") {
      if (typeof window !== "undefined" && window.location.search.includes("_ptxn=")) {
        const url = new URL(window.location.href);
        url.searchParams.delete("_ptxn");
        window.history.replaceState({}, "", `${url.pathname}${url.search}`);
      }
      onNavigateRef.current("welcome");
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
  }, []);

  useEffect(() => {
    activeCheckoutEventHandler = handlePaddleEvent;
    return () => {
      if (activeCheckoutEventHandler === handlePaddleEvent) {
        activeCheckoutEventHandler = null;
      }
    };
  }, [handlePaddleEvent]);

  useEffect(() => {
    let cancelled = false;
    if (configAttempt > 0) {
      setConfigStatus("loading");
    }

    async function loadConfig() {
      let data: PeachConfigResponse;
      try {
        const res = await fetch("/api/peach/config");
        if (!res.ok) {
          if (!cancelled) setConfigStatus("error");
          return;
        }
        data = (await res.json()) as PeachConfigResponse;
      } catch {
        if (!cancelled) setConfigStatus("error");
        return;
      }
      if (cancelled) return;

      setConfig(data);
      setConfigStatus("ready");
    }

    void loadConfig();
    return () => {
      cancelled = true;
    };
  }, [configAttempt]);

  useEffect(() => {
    if (configStatus !== "ready" || !config) {
      if (configStatus === "error") {
        setPaddle(null);
        setPaddleStatus("idle");
      }
      return;
    }

    const paddleEnv = config.environment;
    const paddleToken = config.paddleClientToken;
    if (!paddleEnv || !paddleToken) {
      setPaddle(null);
      setPaddleStatus("idle");
      return;
    }

    const existingInstance = getPaddleInstance();
    if (existingInstance?.Initialized) {
      setPaddle(existingInstance);
      setPaddleStatus("ready");
      return;
    }

    let cancelled = false;
    setPaddle(null);
    setPaddleStatus("loading");

    async function initPaddleSdk() {
      try {
        const instance = await getOrStartPaddleInit(paddleEnv!, paddleToken!);
        if (cancelled) return;
        if (!instance) {
          setPaddle(null);
          setPaddleStatus("error");
          return;
        }
        setPaddle(instance);
        setPaddleStatus("ready");
      } catch {
        if (!cancelled) {
          setPaddle(null);
          setPaddleStatus("error");
        }
      }
    }

    void initPaddleSdk();
    return () => {
      cancelled = true;
    };
  }, [configStatus, config]);

  useEffect(() => {
    if (!paddle || paddleStatus !== "ready" || !config) {
      setFormattedPrices({});
      setPreviewCurrency(null);
      setPricePreviewStatus("idle");
      return;
    }

    const priceItems = config.tiers
      .filter((t): t is PeachTierConfig & { priceId: string } => Boolean(t.priceId))
      .map((t) => ({ priceId: t.priceId, quantity: 1 }));
    if (priceItems.length === 0) {
      setFormattedPrices({});
      setPreviewCurrency(null);
      setPricePreviewStatus("idle");
      return;
    }

    let cancelled = false;
    setFormattedPrices({});
    setPreviewCurrency(null);
    setPricePreviewStatus("loading");

    async function refreshPreview() {
      if (!paddle || !config) return;
      try {
        const preview = await paddle.PricePreview({
          items: priceItems,
          ...(config.countryCode ? { address: { countryCode: config.countryCode } } : {}),
        });
        if (cancelled) return;
        const map: Record<string, string> = {};
        for (const detail of preview?.data?.details?.lineItems ?? []) {
          if (detail?.price?.id && detail?.formattedTotals?.total) {
            map[detail.price.id] = detail.formattedTotals.total;
          }
        }
        if (Object.keys(map).length === 0) {
          setFormattedPrices({});
          setPreviewCurrency(null);
          setPricePreviewStatus("error");
          return;
        }
        setFormattedPrices(map);
        setPreviewCurrency(preview?.data?.currencyCode ?? null);
        setPricePreviewStatus("ready");
      } catch {
        if (!cancelled) {
          setFormattedPrices({});
          setPreviewCurrency(null);
          setPricePreviewStatus("error");
        }
      }
    }

    void refreshPreview();
    return () => {
      cancelled = true;
    };
  }, [paddle, paddleStatus, config]);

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
  const isLoadingConfig = configStatus === "loading" && !config;
  const deliveryBlocked =
    config?.environment === "production" && config.deliveryConfigured === false;
  const salesPaused =
    configStatus === "ready" &&
    activeTier.configured &&
    !deliveryBlocked &&
    config?.checkoutEnabled !== true;
  const serverCheckoutReady =
    configStatus === "ready" &&
    activeTier.configured &&
    !deliveryBlocked &&
    config?.checkoutEnabled === true;
  const isPaddleLoading = serverCheckoutReady && paddleStatus === "loading";
  const isPaddleError = serverCheckoutReady && paddleStatus === "error";
  const isPaddleReady = paddleStatus === "ready" && Boolean(paddle);
  const canCheckout = serverCheckoutReady && isPaddleReady;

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

    if (!ageAndPolicyConsent) {
      setCheckoutState({
        kind: "failed",
        message:
          "Please confirm age eligibility (18+ or parental consent) and policy acceptance before checkout.",
      });
      return;
    }

    if (!canCheckout || !config?.environment || !config?.paddleClientToken || !paddle) {
      setCheckoutState({
        kind: "failed",
        message: "Paddle Checkout is not ready yet. Please retry or refresh.",
      });
      return;
    }

    setCheckoutState({ kind: "loading" });
    try {
      const res = await fetch("/api/peach/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: trimmedEmail,
          tier: activeTier.tier,
          ...(config.countryCode ? { countryCode: config.countryCode } : {}),
        }),
      });
      const data = (await res.json()) as {
        transactionId?: string;
        countryCode?: string | null;
        error?: string;
      };
      if (!res.ok || !data.transactionId) {
        setCheckoutState({
          kind: "failed",
          message: data.error || "Checkout is currently unavailable.",
        });
        return;
      }

      const checkoutCountry = data.countryCode ?? config.countryCode;
      paddle.Checkout.open({
        transactionId: data.transactionId,
        customer: {
          email: trimmedEmail,
          ...(checkoutCountry ? { address: { countryCode: checkoutCountry } } : {}),
        },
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
    <div className="space-y-10 pb-12">
      <div className="max-w-3xl space-y-4">
        <AtmosStatusBadge label="Editions · Lifetime Licensing" finish="gold" />
        <div className="w-full" style={{ containerType: "inline-size" }}>
          <RefractedText
            text="PEACH"
            theme="auto"
            topColor="#fd8899"
            bottomColor="#8e3b91"
            beamColor="#d42180"
            spectrumWarmColor="auto"
            spectrumMiddleColor="#1a00c4"
            spectrumCoolColor="auto"
            reveal={true}
            stagger={0.55}
            liftDuration={1.75}
            ease="power3.out"
            beamFollowsLift={false}
            animateBeam={true}
            openingDuration={9.2}
            duration={13.2}
            intensity={0.9}
            dispersion={1}
            colorIntensity={1}
            beamPosition={0.52}
            fixedBeam={true}
            paused={false}
            cursorMovesBeam={true}
            fontSize="400px"
            fontFamily="'ReactDrops Square Display', 'Arial Black', sans-serif"
            fontWeight={900}
            letterSpacing="normal"
            extraBold={2.25}
            fontHeight={80}
            cornerRounding={1}
          />
        </div>
        <h1 className="atmos-editorial-heading">Atmos Free &amp; Atmos Peach.</h1>
        <p className="atmos-editorial-sub">
          Atmos Free is free forever with no account required. Atmos Peach is a one-time lifetime
          purchase with identical premium features across 1, 3, or 5 Windows device options.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-4">
        <AtmosBubbleSurface className="flex flex-col justify-between rounded-3xl p-6">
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
          <AtmosBubbleButton
            type="button"
            onClick={() => onNavigate(WINDOWS_INSTALL_CONFIG.route)}
            className="mt-6 w-full px-4 py-2.5 text-xs font-medium text-white"
          >
            {WINDOWS_INSTALL_CONFIG.ctaLabel}
          </AtmosBubbleButton>
        </AtmosBubbleSurface>

        {tiers.map((t) => {
          const isSelected = t.tier === activeTier.tier;
          const isRecommended = t.tier === "PEACH_3_DEVICES";
          return (
            <div
              key={t.tier}
              className={`atmos-peach-tier-card relative flex flex-col justify-between rounded-3xl border p-6 transition ${
                isSelected
                  ? "border-[#8065FF]/70 bg-gradient-to-b from-[#8065FF]/18 to-[#0E0E16] shadow-[0_24px_60px_-24px_rgba(128,101,255,0.45)]"
                  : "border-white/10 bg-[#0E0E15]/85 hover:-translate-y-0.5 hover:border-white/20"
              }`}
            >
              {isRecommended && (
                <div className="absolute -top-3.5 right-4">
                  <AtmosStatusBadge label="Most Popular" finish="gold" size={22} />
                </div>
              )}
              <div>
                <div className="text-base font-semibold text-white">{t.name}</div>
                <div className="mt-1 text-xs text-[#D5CAFF]">
                  {t.formattedTotal
                    ? `${t.formattedTotal} · One-time lifetime`
                    : isLoadingConfig ||
                        (t.configured &&
                          (paddleStatus === "loading" || pricePreviewStatus === "loading"))
                      ? "Loading live pricing… · Lifetime"
                      : t.configured && isPaddleReady && pricePreviewStatus === "error" && !salesPaused
                        ? "Price shown in checkout · Lifetime"
                        : t.configured
                          ? "One-time lifetime"
                          : "Unavailable"}
                </div>
                <ul className="mt-5 space-y-2 text-xs text-white/80">
                  {t.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F3B6CF]" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <AtmosBubbleButton
                type="button"
                active={isSelected}
                aria-pressed={isSelected}
                onClick={() => setSelectedTier(t.tier)}
                className="mt-6 w-full px-4 py-2.5 text-xs font-semibold text-white"
              >
                {isSelected
                  ? `Selected (${t.maxDevices} Device${t.maxDevices > 1 ? "s" : ""})`
                  : `Select ${t.maxDevices} Device${t.maxDevices > 1 ? "s" : ""}`}
              </AtmosBubbleButton>
            </div>
          );
        })}
      </div>

      <AtmosBubbleSurface className="rounded-3xl p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-white">{activeTier.name}</div>
            <div className="mt-0.5 text-xs text-white/60">{activeTier.description}</div>
          </div>
          <div className="text-sm font-semibold text-[#D5CAFF]">
            {activeTier.formattedTotal
              ? `${activeTier.formattedTotal}${previewCurrency ? ` (${previewCurrency})` : ""}`
              : isLoadingConfig ||
                  (activeTier.configured &&
                    !deliveryBlocked &&
                    (paddleStatus === "loading" || pricePreviewStatus === "loading"))
                ? "Loading price…"
                : salesPaused
                  ? "Purchases paused"
                  : isPaddleError
                    ? "Checkout initialization failed"
                    : activeTier.configured && isPaddleReady && pricePreviewStatus === "error"
                      ? "Calculated in Paddle Checkout"
                      : activeTier.configured
                        ? "Paddle Checkout"
                        : "Price pending"}
          </div>
        </div>

        <form onSubmit={(e) => void handleCheckout(e)} className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <input
              id="peach-checkout-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              aria-label="Email for Atmos Peach license delivery"
              placeholder="Email address for license key delivery"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-w-[240px] flex-1 rounded-xl border border-white/14 bg-black/40 px-4 py-2.5 text-sm text-white outline-none placeholder:text-white/40 focus:border-[#8065FF]"
            />
            <AtmosChromaticCta
              type="submit"
              disabled={!canCheckout || checkoutState.kind === "loading"}
              className="w-full px-6 py-2.5 text-sm sm:w-auto"
            >
              {checkoutState.kind === "loading"
                ? "Opening Checkout..."
                : isLoadingConfig || isPaddleLoading
                  ? "Loading checkout..."
                  : canCheckout
                    ? `Buy ${activeTier.name}`
                    : salesPaused
                      ? "Purchases paused"
                      : deliveryBlocked
                        ? "Checkout paused (delivery setup pending)"
                        : "Checkout unavailable"}
            </AtmosChromaticCta>
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 text-xs text-white/70">
            <input
              id="peach-age-policy-consent"
              name="ageAndPolicyConsent"
              type="checkbox"
              checked={ageAndPolicyConsent}
              onChange={(e) => setAgeAndPolicyConsent(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-white/25 accent-[#8065FF]"
            />
            <span>
              I confirm I am 18 years or older (or have verifiable parental consent) and agree to
              the{" "}
              <button
                type="button"
                onClick={() => onNavigate("terms")}
                className="text-[#D5CAFF] underline"
              >
                Terms of Service
              </button>
              ,{" "}
              <button
                type="button"
                onClick={() => onNavigate("privacy")}
                className="text-[#D5CAFF] underline"
              >
                Privacy Policy
              </button>
              , and{" "}
              <button
                type="button"
                onClick={() => onNavigate("refunds")}
                className="text-[#D5CAFF] underline"
              >
                14-day Refund Policy
              </button>
              . No hidden fees or recurring subscriptions.
            </span>
          </label>
        </form>

        {checkoutState.kind === "loading" && (
          <div
            role="status"
            aria-live="polite"
            className="mt-5 overflow-hidden rounded-2xl border border-[#8065FF]/35 bg-[#0A0912] p-5 text-center"
          >
            <AtmosSlowMeltLogo height={180} theme="dark" />
            <div className="mt-4 flex justify-center">
              <RefractedText
                text="HOLD ON"
                theme="dark"
                topColor="#fd8899"
                bottomColor="#8e3b91"
                beamColor="#d42180"
                fontSize="48px"
                fontWeight={900}
              />
            </div>
            <p className="mt-2 text-xs text-white/75">
              Hold on &mdash; don&apos;t close this window while your payment is going through.
            </p>
          </div>
        )}

        {configStatus === "error" && (
          <div
            role="alert"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-200"
          >
            <span>Unable to load Peach pricing configuration from the server.</span>
            <AtmosBubbleButton
              type="button"
              onClick={() => setConfigAttempt((n) => n + 1)}
              className="px-3 py-1.5 text-xs font-medium text-white"
            >
              <span className="inline-flex items-center gap-1.5">
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry pricing config
              </span>
            </AtmosBubbleButton>
          </div>
        )}

        {isPaddleError && (
          <div
            role="alert"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-200"
          >
            <span>
              Unable to initialize Paddle Checkout right now. Please check your connection or
              content blocker and reload the page to retry.
            </span>
            <AtmosBubbleButton
              type="button"
              onClick={() => paddlePageNavigation.reloadPage()}
              className="px-3 py-1.5 text-xs font-medium text-white"
            >
              <span className="inline-flex items-center gap-1.5">
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Reload to retry checkout
              </span>
            </AtmosBubbleButton>
          </div>
        )}

        {salesPaused && (
          <div
            role="status"
            className="mt-4 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-100"
          >
            Purchases temporarily paused while we complete launch preparation.
          </div>
        )}

        {isPaddleReady && pricePreviewStatus === "error" && !salesPaused && (
          <div className="mt-4 rounded-2xl border border-white/12 bg-white/[0.03] p-4 text-xs text-white/75">
            Live local price preview could not be fetched right now. Authoritative regional currency
            and tax totals will be shown in Paddle Checkout before you confirm payment.
          </div>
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
      </AtmosBubbleSurface>

      {/* Atmos Peach FAQ */}
      <div className="atmos-panel rounded-3xl p-6 sm:p-7">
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
