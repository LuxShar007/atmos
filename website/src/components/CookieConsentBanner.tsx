import { Cookie } from "lucide-react";
import type { WebsiteRoute } from "@/pages/HomePage";

export type CookieConsentChoice = "essential" | "all";

export const COOKIE_CONSENT_STORAGE_KEY = "atmos_cookie_consent_v1";

export function readStoredCookieConsent(): CookieConsentChoice | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
    return raw === "essential" || raw === "all" ? raw : null;
  } catch {
    return null;
  }
}

export function saveCookieConsent(choice: CookieConsentChoice): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, choice);
  } catch {
    // Ignore storage quota or private-browsing errors
  }
}

interface CookieConsentBannerProps {
  visible: boolean;
  onChoose: (choice: CookieConsentChoice) => void;
  onNavigate: (route: WebsiteRoute) => void;
}

export function CookieConsentBanner({
  visible,
  onChoose,
  onNavigate,
}: CookieConsentBannerProps) {
  if (!visible) return null;

  return (
    <aside
      role="dialog"
      aria-label="Cookie and privacy consent"
      className="fixed right-4 bottom-4 left-4 z-50 mx-auto max-w-2xl rounded-2xl border border-white/15 bg-[#0E0D16]/95 p-4 text-xs text-white/80 shadow-[0_24px_64px_-24px_rgba(0,0,0,0.9)] backdrop-blur-md sm:p-5"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 font-semibold text-white">
            <Cookie className="h-4 w-4 text-[#D5CAFF]" aria-hidden="true" />
            <span>Your Privacy &amp; Cookie Choices</span>
          </div>
          <p className="leading-relaxed text-white/70">
            We use strictly necessary storage for theme preferences and Paddle checkout, plus
            optional privacy-focused analytics if you accept. Read our{" "}
            <button
              type="button"
              onClick={() => onNavigate("cookies")}
              className="text-[#D5CAFF] underline hover:text-white"
            >
              Cookie Policy
            </button>{" "}
            and{" "}
            <button
              type="button"
              onClick={() => onNavigate("privacy")}
              className="text-[#D5CAFF] underline hover:text-white"
            >
              Privacy Policy
            </button>
            .
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onChoose("essential")}
            className="rounded-xl border border-white/20 bg-white/8 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D5CAFF]"
          >
            Essential Only
          </button>
          <button
            type="button"
            onClick={() => onChoose("all")}
            className="rounded-xl border border-[#8065FF] bg-[#6848F5] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#7C5CFF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D5CAFF]"
          >
            Accept All
          </button>
        </div>
      </div>
    </aside>
  );
}
