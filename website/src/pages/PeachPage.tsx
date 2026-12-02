import { useEffect, useState } from "react";
import { Check, KeyRound, ShieldCheck } from "lucide-react";
import type { WebsiteRoute } from "@/pages/HomePage";

interface PeachConfigResponse {
  edition: string;
  devices: number;
  configured: boolean;
  amountPaise: number | null;
  currency: string;
  razorpayKeyId: string | null;
}

interface PeachPageProps {
  onNavigate: (route: WebsiteRoute) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (res: unknown) => void) => void;
    };
  }
}

function formatServerPrice(amountPaise: number | null, currency: string): string {
  if (!amountPaise || amountPaise <= 0) return "Configured on server";
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amountPaise / 100);
  } catch {
    return `${currency} ${(amountPaise / 100).toFixed(0)}`;
  }
}

async function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (window.Razorpay) return true;
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function PeachPage({ onNavigate }: PeachPageProps) {
  const [config, setConfig] = useState<PeachConfigResponse | null>(null);
  const [email, setEmail] = useState("");
  const [checkoutState, setCheckoutState] = useState<
    | { kind: "idle" }
    | { kind: "loading" }
    | { kind: "success"; orderId: string; paymentId: string; status: string }
    | { kind: "failed"; message: string }
  >({ kind: "idle" });

  useEffect(() => {
    void fetch("/api/peach/config")
      .then((r) => (r.ok ? (r.json() as Promise<PeachConfigResponse>) : null))
      .then((data) => {
        if (data) setConfig(data);
      })
      .catch(() => {});
  }, []);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setCheckoutState({ kind: "failed", message: "Enter a valid email address for license delivery." });
      return;
    }

    setCheckoutState({ kind: "loading" });
    try {
      const orderRes = await fetch("/api/peach/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmedEmail }),
      });
      const orderData = (await orderRes.json()) as {
        orderId?: string;
        amountPaise?: number;
        currency?: string;
        razorpayKeyId?: string;
        error?: string;
      };
      if (!orderRes.ok || !orderData.orderId || !orderData.razorpayKeyId) {
        setCheckoutState({
          kind: "failed",
          message: orderData.error || "Checkout is currently unavailable.",
        });
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        setCheckoutState({
          kind: "failed",
          message: "Unable to load Razorpay Checkout.",
        });
        return;
      }

      const rzp = new window.Razorpay({
        key: orderData.razorpayKeyId,
        amount: orderData.amountPaise,
        currency: orderData.currency,
        name: "Atmos",
        description: "Atmos Peach — Lifetime License (2 Windows Devices)",
        order_id: orderData.orderId,
        prefill: { email: trimmedEmail },
        theme: { color: "#7C5CFF" },
        handler: async (resp: {
          razorpay_order_id?: string;
          razorpay_payment_id?: string;
          razorpay_signature?: string;
        }) => {
          const verifyRes = await fetch("/api/peach/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              orderId: resp.razorpay_order_id,
              paymentId: resp.razorpay_payment_id,
              signature: resp.razorpay_signature,
            }),
          });
          const verifyData = (await verifyRes.json()) as { verified?: boolean; status?: string };
          if (verifyRes.ok && verifyData.verified) {
            setCheckoutState({
              kind: "success",
              orderId: resp.razorpay_order_id ?? orderData.orderId!,
              paymentId: resp.razorpay_payment_id ?? "",
              status: verifyData.status ?? "awaiting_webhook",
            });
          } else {
            setCheckoutState({
              kind: "failed",
              message: "Payment signature verification failed. No license was issued.",
            });
          }
        },
        modal: {
          ondismiss: () => {
            setCheckoutState((prev) =>
              prev.kind === "loading"
                ? { kind: "failed", message: "Checkout cancelled before payment completion." }
                : prev,
            );
          },
        },
      });
      rzp.on("payment.failed", () => {
        setCheckoutState({ kind: "failed", message: "Payment failed or was declined." });
      });
      rzp.open();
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
          Two clear editions. One Windows engine.
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-white/65 sm:text-base">
          Atmos Free is free forever with no account required. Atmos Peach is a one-time lifetime
          purchase for two Windows devices.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="atmos-stage rounded-3xl p-7">
          <div className="text-lg font-semibold text-white">Atmos Free</div>
          <div className="mt-1 text-sm text-white/60">Free forever · No account required</div>
          <ul className="mt-6 space-y-2.5 text-sm text-white/75">
            {[
              "Essential atmospheric scenes (Drift, Still, Focus)",
              "Basic Pulse WASAPI visualizer",
              "Windows media controls & synced .lrc lyrics",
              "Basic desktop widgets & primary monitor wallpaper",
              "Standard built-in themes & Atmos Orb companion",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#36D1B7]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => onNavigate("download")}
            className="mt-8 w-full rounded-xl border border-white/15 bg-white/6 px-5 py-3 text-sm font-medium text-white transition hover:bg-white/12"
          >
            Download Atmos
          </button>
        </div>

        <div className="rounded-3xl border border-[#7C5CFF]/45 bg-gradient-to-b from-[#7C5CFF]/12 to-[#0E0E13] p-7 shadow-[0_24px_60px_-24px_rgba(124,92,255,0.45)]">
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <div className="text-lg font-semibold text-white">Atmos Peach</div>
              <div className="mt-1 text-sm text-[#B8A9FF]">
                One-time payment · Lifetime license · 2 Windows devices
              </div>
            </div>
            <div className="text-right text-lg font-semibold text-white">
              {config?.configured
                ? formatServerPrice(config.amountPaise, config.currency)
                : "Price pending"}
            </div>
          </div>

          <ul className="mt-6 space-y-2.5 text-sm text-white/85">
            {[
              "Everything in Atmos Free",
              "Premium scenes & effects (Aurora, Pulse, Beat Orbit)",
              "Advanced audio-reactive EQ & output device selection",
              "Multi-monitor desktop wallpaper experiences",
              "Atmos Scene Studio & complete theme import/export",
              "Advanced widgets (Waveform, Scene Switcher, Quote, Lyrics)",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#B8A9FF]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <form onSubmit={(e) => void handleCheckout(e)} className="mt-7 space-y-3">
            <input
              type="email"
              required
              aria-label="Email for Atmos Peach license delivery"
              placeholder="Email address for license key delivery"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-white/14 bg-black/40 px-4 py-2.5 text-sm text-white outline-none placeholder:text-white/40 focus:border-[#7C5CFF]"
            />
            <button
              type="submit"
              disabled={!config?.configured || checkoutState.kind === "loading"}
              className="w-full rounded-xl bg-[#7C5CFF] px-5 py-3 text-sm font-semibold text-white shadow-[0_12px_30px_-10px_rgba(124,92,255,0.7)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {checkoutState.kind === "loading"
                ? "Starting Checkout..."
                : config?.configured
                  ? "Buy Atmos Peach"
                  : "Buy Atmos Peach (Configured at Launch)"}
            </button>
          </form>

          {checkoutState.kind === "success" && (
            <div className="mt-4 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-xs text-emerald-100">
              <div className="flex items-center gap-2 font-semibold">
                <ShieldCheck className="h-4 w-4" />
                Payment verified — Order {checkoutState.orderId}
              </div>
              <p className="mt-1.5 text-emerald-100/85">
                Once Razorpay webhook confirmation completes, your Atmos Peach license key is
                emailed to <strong>{email}</strong>. Open Atmos → Settings → License and paste your
                key to activate.
              </p>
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
      </div>
    </div>
  );
}
