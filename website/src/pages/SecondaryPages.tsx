import { KeyRound, Mail, ShieldAlert, Trash2 } from "lucide-react";
import { AtmosScreenshotImage, AtmosSlowMeltLogo } from "@/components/AtmosUI";
import { RefractedText } from "@/components/reactdrops/refracted-text";
import { ATMOS_SCREENSHOT_BY_ID } from "@/config/atmosMedia";
import { STUDIO_NAME } from "@/config/release";

const SUPPORT_EMAIL = "studioa5mos@gmail.com";

export function DocumentationPage() {
  return (
    <div className="space-y-8 pb-12">
      <h1 className="text-3xl font-semibold tracking-tight text-white">Documentation</h1>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div className="atmos-panel rounded-2xl p-6">
          <h2 className="text-base font-semibold text-white">Global Shortcuts</h2>
          <ul className="mt-3 space-y-2 text-sm text-white/65">
            <li>
              <code className="text-white/90">Ctrl + Alt + O</code> — Toggle Atmos Orb
            </li>
            <li>
              <code className="text-white/90">Ctrl + Alt + W</code> — Toggle Home Display Wallpaper
            </li>
            <li>
              <code className="text-white/90">Ctrl + Alt + L</code> — Open Live Lock Screen Stage
            </li>
            <li>
              <code className="text-white/90">Ctrl + K</code> — Command Palette (inside Atmos)
            </li>
          </ul>
        </div>

        <div className="atmos-panel rounded-2xl p-6">
          <h2 className="text-base font-semibold text-white">Local Data &amp; Themes</h2>
          <ul className="mt-3 space-y-2 text-sm text-white/65">
            <li>
              Settings, widget layouts, themes, and lyrics cache live in local SQLite (
              <code className="text-white/85">atmos.db</code>).
            </li>
            <li>
              Custom <code className="text-white/85">.atmos.json</code> themes are validated for
              size, schema, hex colors, and safe text before import.
            </li>
            <li>
              Online lyrics lookup (LRCLIB) is opt-in and disabled until enabled in Lyrics or
              Settings.
            </li>
          </ul>
        </div>

        <div className="atmos-panel rounded-2xl p-6 md:col-span-2">
          <h2 className="text-base font-semibold text-white">Updates &amp; Integrity</h2>
          <p className="mt-2 text-sm leading-relaxed text-white/65">
            Atmos checks for signed updates only with explicit integrity verification and never
            installs software without user confirmation. Microsoft Store editions receive updates
            directly through the Microsoft Store.
          </p>
        </div>

        <div className="atmos-panel rounded-2xl p-6 md:col-span-2 space-y-4">
          <h2 className="text-base font-semibold text-white">
            Interface Quick Reference (Shortcuts &amp; Companion Controls)
          </h2>
          <p className="text-xs leading-relaxed text-white/65">
            Use the reference views below to locate the Command Palette (<code className="text-white/90">Ctrl + K</code>),
            sidebar surface toggles (<code className="text-white/90">Ctrl + Alt + W</code> / <code className="text-white/90">Ctrl + Alt + L</code>),
            and the floating Atmos Orb (<code className="text-white/90">Ctrl + Alt + O</code>).
          </p>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <figure className="space-y-2">
              <div className="overflow-hidden rounded-xl border border-white/10">
                <AtmosScreenshotImage screenshot={ATMOS_SCREENSHOT_BY_ID.home} />
              </div>
              <figcaption className="text-xs leading-relaxed text-white/65">
                <strong className="text-white">Main Window &amp; Command Palette:</strong> Access{" "}
                <code className="text-white/85">Ctrl + K</code> at the top right, switch tabs on the
                left sidebar, and toggle Home Display, Atmos Orb, or Lock Screen at bottom-left.
              </figcaption>
            </figure>
            <figure className="space-y-2">
              <div className="overflow-hidden rounded-xl border border-white/10">
                <AtmosScreenshotImage screenshot={ATMOS_SCREENSHOT_BY_ID.companion} />
              </div>
              <figcaption className="text-xs leading-relaxed text-white/65">
                <strong className="text-white">Expanded Atmos Orb (Ctrl + Alt + O):</strong> Click
                the top-center Crystal Orb or press the global shortcut to control playback, switch
                scenes, or toggle Wall, Glow, Lyrics, Lock, and Sleep.
              </figcaption>
            </figure>
          </div>
        </div>

        <div className="atmos-panel rounded-2xl p-6 md:col-span-2 space-y-4">
          <h2 className="text-base font-semibold text-white">
            Atmos Peach Licensing, Verification &amp; Recovery Guide
          </h2>
          <div className="grid grid-cols-1 gap-4 text-xs leading-relaxed text-white/65 md:grid-cols-2">
            <div>
              <div className="font-semibold text-white">1. Purchasing &amp; Receiving Your Key</div>
              <p className="mt-1">
                Atmos Peach is a one-time lifetime upgrade (1, 3, or 5 active Windows PCs). After
                checkout completes, your licence key is emailed to your purchase address.
              </p>
            </div>
            <div>
              <div className="font-semibold text-white">2. Purchase-Email OTP Activation</div>
              <p className="mt-1">
                In Atmos on Windows (Settings → License), enter your licence key and purchase email,
                click Send Code, and verify the 6-digit single-use code (valid 10 minutes, 60-second
                resend cooldown). Legacy Keygen-only keys can also activate directly without email.
              </p>
            </div>
            <div>
              <div className="font-semibold text-white">3. Recovery Code &amp; Manage Devices</div>
              <p className="mt-1">
                First-time OTP activation displays a one-time Recovery Code (ATMOS-REC-...) — save
                it safely. You can also open Manage Devices at a5mos.studio/manage to view active
                Windows PCs or deactivate slots remotely.
              </p>
            </div>
            <div>
              <div className="font-semibold text-white">4. Leaked or Compromised Key</div>
              <p className="mt-1">
                If your licence key is leaked or compromised, use Manage Devices on the website,
                verify ownership via email OTP (or your Recovery Code once issued), and click
                Revoke &amp; Replace Key. Your old key is blocked and a replacement key is issued at
                no extra charge.
              </p>
            </div>
            <div>
              <div className="font-semibold text-white">5. Transferring PCs &amp; Windows Reinstall</div>
              <p className="mt-1">
                Deactivate your old PC in Settings → Edition &amp; license or on Manage Devices,
                then activate your replacement or reinstalled Windows PC with your licence key.
              </p>
            </div>
            <div>
              <div className="font-semibold text-white">6. 30-Day Offline Grace &amp; Support</div>
              <p className="mt-1">
                Once activated, Atmos Peach works offline for up to 30 days and revalidates when
                back online. If both your email and Recovery Code are lost, contact{" "}
                <a href={`mailto:${SUPPORT_EMAIL}`} className="text-[#D5CAFF] underline">
                  {SUPPORT_EMAIL}
                </a>{" "}
                with your purchase receipt.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <div className="space-y-6 pb-12">
      <h1 className="text-3xl font-semibold tracking-tight text-white">
        Privacy Policy (India DPDP Act, 2023)
      </h1>

      <div className="atmos-panel space-y-5 rounded-2xl p-6 text-sm leading-relaxed text-white/75">
        <p className="text-xs text-white/55">
          Effective Date: December 2026 · Data Fiduciary: {STUDIO_NAME} (Individual Developer /
          Sole Proprietor, India) · Contact:{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`} className="text-[#D5CAFF] underline">
            {SUPPORT_EMAIL}
          </a>
        </p>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-white">1. Data Minimization &amp; Scope</h2>
          <p>
            We collect only the minimum personal data necessary to provide Atmos and Atmos Peach.
            The Atmos Windows desktop application stores your scenes, themes, and widget settings
            locally in SQLite (<code className="text-white/90">atmos.db</code>) without selling
            data or running ad trackers.
          </p>
          <p>
            <strong className="text-white">Audio Capture:</strong> Pulse WASAPI loopback capture is
            opt-in, processes audio frequency bands strictly in memory on your Windows PC, and
            never records or transmits audio.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-white">
            2. Personal Data Collected for Atmos Peach
          </h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong className="text-white">Email Address:</strong> Used solely to deliver your
              Atmos Peach license key, send your purchase confirmation, and issue 30-minute
              device-management links.
            </li>
            <li>
              <strong className="text-white">Transaction &amp; Tier Metadata:</strong> Paddle
              transaction ID, purchased tier (1, 3, or 5 devices), and fulfillment status. Payment
              card/UPI details are handled directly by Paddle and never touch our servers.
            </li>
            <li>
              <strong className="text-white">Activated Device Metadata:</strong> When you activate a
              license inside Atmos for Windows, Keygen stores the device name, OS platform, and a
              truncated hardware fingerprint so you can enforce and manage your 1/3/5-device limit.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-white">
            3. Children&apos;s Data &amp; Age Consent
          </h2>
          <p>
            In compliance with Section 9 of the Digital Personal Data Protection Act, 2023 (India),
            Atmos Peach purchases and online license-management services are intended for individuals
            aged <strong className="text-white">18 years or older</strong> (or with verifiable
            parental/legal guardian consent). We do not knowingly collect personal data from
            children under 18.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-white">
            4. Your Rights, Data Deletion &amp; Unsubscribe
          </h2>
          <p>
            Under the DPDP Act, 2023, you have the right to access, correct, withdraw consent, or
            request erasure/deletion of your personal data, as well as nominate a representative.
          </p>
          <p>
            <strong className="text-white">Data Deletion:</strong> Email{" "}
            <a
              href={`mailto:${SUPPORT_EMAIL}?subject=Atmos%20Data%20Deletion%20Request`}
              className="text-[#D5CAFF] underline"
            >
              {SUPPORT_EMAIL}
            </a>{" "}
            with your purchase email to request deletion of your stored email, management tokens,
            and device metadata (statutory invoicing records retained by Paddle as Merchant of Record
            remain subject to tax law).
          </p>
          <p>
            <strong className="text-white">Unsubscribe:</strong> Purchase confirmations and license
            keys are one-time transactional emails. We do not send marketing newsletters; if you
            wish to opt out of any non-essential notices, email{" "}
            <a
              href={`mailto:${SUPPORT_EMAIL}?subject=Unsubscribe%20Atmos%20Emails`}
              className="text-[#D5CAFF] underline"
            >
              {SUPPORT_EMAIL}
            </a>
            .
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-white">
            6. Grievance Officer (India IT Rules &amp; DPDP Act)
          </h2>
          <p>
            For any privacy grievance or data request, contact the Grievance Officer at{" "}
            <strong className="text-white">{STUDIO_NAME}</strong> via{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="text-[#D5CAFF] underline">
              {SUPPORT_EMAIL}
            </a>
            . Grievances are acknowledged and addressed within statutory timelines.
          </p>
        </section>
      </div>
    </div>
  );
}

export function CookiesPage() {
  return (
    <div className="space-y-6 pb-12">
      <h1 className="text-3xl font-semibold tracking-tight text-white">Cookie Policy</h1>

      <div className="atmos-panel space-y-4 rounded-2xl p-6 text-sm leading-relaxed text-white/75">
        <p>
          Atmos uses minimal browser storage and avoids cross-site advertising cookies, behavioral
          retargeting, or third-party ad networks.
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="text-white">Strictly Necessary Storage:</strong>{" "}
            <code className="text-white/90">atmos_cookie_consent_v1</code> remembers your cookie
            choice. When you open checkout, Paddle sets essential fraud-prevention and payment
            session cookies.
          </li>
          <li>
            <strong className="text-white">Optional Analytics:</strong> If you select &ldquo;Accept
            All&rdquo;, Vercel Web Analytics records aggregated, cookieless page-view metrics to help
            improve website performance. Selecting &ldquo;Essential Only&rdquo; disables optional
            analytics.
          </li>
        </ul>
        <p>
          You can update your preference anytime using the{" "}
          <strong className="text-white">Cookie preferences</strong> button in the website footer.
        </p>
      </div>
    </div>
  );
}

export function ContactPage({
  onNavigate,
}: {
  onNavigate?: (route: "manage" | "refunds" | "terms" | "privacy") => void;
}) {
  return (
    <div className="space-y-6 pb-12">
      <h1 className="text-3xl font-semibold tracking-tight text-white">
        Contact &amp; Business Details
      </h1>
      <div className="atmos-panel space-y-5 rounded-2xl p-6 text-sm leading-relaxed text-white/75">
        <div className="space-y-1">
          <p>
            <strong className="text-white">Publisher / Business Name:</strong> {STUDIO_NAME}{" "}
            (Individual Developer / Sole Proprietor, India)
          </p>
          <p>
            <strong className="text-white">Product Sold:</strong> Atmos Desktop Software &amp; Atmos
            Peach Lifetime License (1, 3, or 5 Windows PCs)
          </p>
          <p>
            <strong className="text-white">Support &amp; Grievance Email:</strong>{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="text-[#D5CAFF] underline">
              {SUPPORT_EMAIL}
            </a>
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <div className="flex items-center gap-2 font-semibold text-white">
              <KeyRound className="h-4 w-4 text-[#D5CAFF]" aria-hidden="true" />
              Device &amp; Key Recovery
            </div>
            <p className="mt-1.5 text-xs text-white/65">
              Deactivate a previous Windows PC, check active slots, or open your Paddle billing
              receipt portal anytime.
            </p>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate("manage")}
                className="mt-3 rounded-lg bg-[#6848F5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#7C5CFF]"
              >
                Manage License
              </button>
            )}
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <div className="flex items-center gap-2 font-semibold text-white">
              <Mail className="h-4 w-4 text-[#D5CAFF]" aria-hidden="true" />
              Refunds &amp; Data Deletion
            </div>
            <p className="mt-1.5 text-xs text-white/65">
              Include your Paddle transaction ID for a 14-day refund request, or request erasure of
              your stored account/order email data.
            </p>
            <div className="mt-3 flex flex-wrap gap-3 text-xs font-medium text-[#D5CAFF]">
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate("refunds")}
                  className="hover:underline"
                >
                  Refund Policy
                </button>
              )}
              <a
                href={`mailto:${SUPPORT_EMAIL}?subject=Atmos%20Data%20Deletion%20Request`}
                className="inline-flex items-center gap-1 hover:underline"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                Request Data Deletion
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TermsPage() {
  return (
    <div className="space-y-6 pb-12">
      <h1 className="text-3xl font-semibold tracking-tight text-white">Terms of Service</h1>
      <div className="atmos-panel space-y-4 rounded-2xl p-6 text-sm leading-relaxed text-white/75">
        <p>
          These Terms govern your use of the Atmos website and Windows desktop software published by{" "}
          <strong className="text-white">{STUDIO_NAME}</strong> (Individual Developer / Sole
          Proprietor, India).
        </p>
        <p>
          <strong className="text-white">Atmos Free</strong> is provided free of charge with no
          account or license key required.
        </p>
        <p>
          <strong className="text-white">Atmos Peach</strong> is a one-time perpetual software
          license entitling the purchaser to activate Atmos Peach features on up to 1, 3, or 5
          simultaneous Windows devices depending on the selected tier. Activation slots may be
          deactivated and transferred to replacement Windows PCs at any time.
        </p>
        <p>
          <strong className="text-white">Transparent Pricing &amp; Taxes:</strong> There are no
          recurring subscriptions or hidden fees. Exact regional pricing and any applicable taxes
          (such as GST) are displayed clearly by Paddle prior to payment confirmation.
        </p>
        <p>
          <strong className="text-white">Eligibility &amp; Governing Law:</strong> Purchases require
          the user to be at least 18 years old or have verifiable parental/guardian consent. These
          Terms are governed by the laws of India.
        </p>
      </div>
    </div>
  );
}

export function RefundsPage() {
  return (
    <div className="space-y-6 pb-12">
      <h1 className="text-3xl font-semibold tracking-tight text-white">Refund Policy</h1>
      <div className="atmos-panel space-y-4 rounded-2xl p-6 text-sm leading-relaxed text-white/75">
        <p>
          Atmos Free lets you evaluate the core Atmos experience on your Windows hardware before
          purchasing Atmos Peach.
        </p>
        <p>
          If Atmos Peach does not activate or function as expected on a supported Windows 10/11
          device, email{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`} className="text-[#D5CAFF] underline">
            {SUPPORT_EMAIL}
          </a>{" "}
          with your Paddle transaction ID or purchase email within{" "}
          <strong className="text-white">14 days of purchase</strong> for a full refund (which
          deactivates the associated license key).
        </p>
        <p>
          Refunds are processed through Paddle (our Merchant of Record) back to your original
          payment method with no hidden cancellation fees.
        </p>
      </div>
    </div>
  );
}

export function WelcomePage({
  onNavigate,
}: {
  onNavigate?: (route: "download" | "manage") => void;
}) {
  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-12">
      <AtmosSlowMeltLogo height={220} theme="dark" />
      <div className="text-xs font-medium tracking-wider text-[#D5CAFF] uppercase">Atmos Peach</div>
      <div className="w-full">
        <RefractedText
          text="THANK YOU"
          theme="dark"
          topColor="#fd8899"
          bottomColor="#8e3b91"
          beamColor="#d42180"
          fontSize="60px"
          fontWeight={900}
        />
      </div>
      <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
        Payment submitted. Check your inbox.
      </h1>
      <div className="atmos-panel space-y-4 rounded-2xl p-6 text-sm leading-relaxed text-white/75">
        <p>
          Once Paddle confirms payment fulfilment via webhook, your unique Atmos Peach lifetime
          license key is delivered to the email address you entered at checkout.
        </p>
        <p>
          To activate: open <strong className="text-white">Atmos</strong> on Windows, go to{" "}
          <strong className="text-white">Settings → License</strong>, paste your license key, and
          click <strong className="text-white">Activate</strong>.
        </p>
        {onNavigate && (
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate("download")}
              className="rounded-xl bg-[#6848F5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7C5CFF]"
            >
              Windows Status
            </button>
            <button
              type="button"
              onClick={() => onNavigate("manage")}
              className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-white hover:bg-white/10"
            >
              Manage Devices
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export { ShieldAlert };
