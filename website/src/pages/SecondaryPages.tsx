import { ExternalLink, KeyRound, Mail } from "lucide-react";
import { RELEASES_URL, STUDIO_NAME, type ChangelogEntry } from "@/config/release";

interface ChangelogPageProps {
  stableEntries: ChangelogEntry[];
  betaEntries: ChangelogEntry[];
}

export function ChangelogPage({ stableEntries, betaEntries }: ChangelogPageProps) {
  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight text-white">Changelog</h1>
        <a
          href={RELEASES_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B8A9FF] hover:underline"
        >
          GitHub Releases
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      <div className="space-y-5">
        {stableEntries.map((entry) => (
          <div
            key={entry.version}
            className="rounded-2xl border border-white/8 bg-[#111115] p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-white">v{entry.version}</h2>
              <span className="text-xs text-white/55">
                {entry.channel} · {entry.date}
              </span>
            </div>
            <ul className="mt-4 space-y-2 text-sm text-white/65">
              {entry.highlights.map((item) => (
                <li key={item} className="flex gap-2.5">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#7C5CFF]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {betaEntries.length > 0 && (
        <div className="space-y-4 pt-4">
          <h2 className="text-xl font-semibold text-white">Beta & Release Candidates</h2>
          <div className="space-y-4">
            {betaEntries.map((entry) => (
              <div
                key={`beta-${entry.version}`}
                className="rounded-2xl border border-white/8 bg-[#111115]/70 p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-white">v{entry.version}</h3>
                  <span className="text-xs text-white/55">
                    {entry.channel} · {entry.date}
                  </span>
                </div>
                <ul className="mt-3 space-y-1.5 text-sm text-white/60">
                  {entry.highlights.map((item) => (
                    <li key={item} className="flex gap-2.5">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#B8A9FF]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function DocumentationPage() {
  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-semibold tracking-tight text-white">Documentation</h1>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div className="rounded-2xl border border-white/8 bg-[#111115] p-6">
          <h2 className="text-base font-semibold text-white">Global Shortcuts</h2>
          <ul className="mt-3 space-y-2 text-sm text-white/65">
            <li><code className="text-white/90">Ctrl + Alt + O</code> — Toggle Atmos Orb</li>
            <li><code className="text-white/90">Ctrl + Alt + W</code> — Toggle Home Display Wallpaper</li>
            <li><code className="text-white/90">Ctrl + Alt + L</code> — Open Live Lock Screen Stage</li>
            <li><code className="text-white/90">Ctrl + K</code> — Command Palette (inside Atmos)</li>
          </ul>
        </div>

        <div className="rounded-2xl border border-white/8 bg-[#111115] p-6">
          <h2 className="text-base font-semibold text-white">Local Data & Themes</h2>
          <ul className="mt-3 space-y-2 text-sm text-white/65">
            <li>Settings, widget layouts, themes, and lyrics cache live in local SQLite (<code className="text-white/85">atmos.db</code>).</li>
            <li>Custom <code className="text-white/85">.atmos.json</code> themes are validated for size, schema, hex colors, and safe text before import.</li>
            <li>Online lyrics lookup (LRCLIB) is opt-in and disabled until enabled in Lyrics or Settings.</li>
          </ul>
        </div>

        <div className="rounded-2xl border border-white/8 bg-[#111115] p-6 md:col-span-2">
          <h2 className="text-base font-semibold text-white">Automatic Updates</h2>
          <p className="mt-2 text-sm leading-relaxed text-white/65">
            Atmos checks for signed releases after startup, every 24 hours, or manually in
            Settings. Every update package is verified against Atmos&apos;s public signing key
            before installation, and never installs without your explicit confirmation.
          </p>
        </div>
      </div>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold tracking-tight text-white">Privacy</h1>
      <div className="space-y-4 rounded-2xl border border-white/8 bg-[#111115] p-6 text-sm leading-relaxed text-white/70">
        <p>
          Atmos keeps desktop settings, scenes, themes, widget layouts, personal modes, and local
          lyrics data on your Windows device. Core features do not require an Atmos account.
        </p>
        <p>
          <strong className="text-white">Audio:</strong> Pulse is off by default and starts only
          when you enable it. It uses Windows WASAPI loopback to analyse system output in memory.
          Raw audio is not saved or uploaded, and Atmos does not capture microphone input.
        </p>
        <p>
          <strong className="text-white">Weather:</strong> When the Weather widget is configured
          and refreshes, Atmos sends its configured city to Open-Meteo for geocoding and forecast
          data. The widget does not use GPS location.
        </p>
        <p>
          <strong className="text-white">Lyrics:</strong> Local lyric files are scanned on-device.
          When you explicitly request an online lookup, track metadata such as title and artist
          is sent to LRCLIB. Audio is never sent.
        </p>
        <p>
          <strong className="text-white">Atmos Peach licensing:</strong> When you activate,
          revalidate, or deactivate a Peach licence, Atmos contacts Keygen over HTTPS. The request
          includes your licence key, a one-way SHA-256 device fingerprint derived from the Windows
          machine identifier with an Atmos-specific salt, and your Windows device name to enforce
          the device limit. The raw machine identifier is not sent as the fingerprint.
        </p>
        <p>
          <strong className="text-white">Updates:</strong> Direct-download builds check signed
          update metadata from A5mos Studio&apos;s GitHub Releases. Microsoft Store builds use
          Store-managed updates instead.
        </p>
        <p>
          <strong className="text-white">Website services:</strong> The A5mos Studio website uses
          Vercel Analytics for page-view measurement and may send customers to Paddle for payment
          or billing. These website services are separate from the desktop application.
        </p>
        <p>
          The desktop application does not include a general-purpose usage analytics SDK and does
          not upload raw audio. Third-party providers receive the request information needed to
          operate their services and apply their own privacy terms.
        </p>
      </div>
    </div>
  );
}

export function ContactPage({ onNavigate }: { onNavigate?: (route: "manage" | "refunds" | "terms") => void }) {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold tracking-tight text-white">Contact &amp; Support</h1>
      <div className="space-y-4 rounded-2xl border border-white/8 bg-[#111115] p-6 text-sm leading-relaxed text-white/70">
        <p>
          <strong className="text-white">{STUDIO_NAME}</strong> provides direct licensing and desktop
          support for Atmos and Atmos Peach on Windows 10 and Windows 11.
        </p>
        <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <div className="flex items-center gap-2 font-semibold text-white">
              <KeyRound className="h-4 w-4 text-[#B8A9FF]" />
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
                className="mt-3 rounded-lg bg-[#7C5CFF] px-3 py-1.5 text-xs font-semibold text-white hover:brightness-110"
              >
                Manage License
              </button>
            )}
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <div className="flex items-center gap-2 font-semibold text-white">
              <Mail className="h-4 w-4 text-[#B8A9FF]" />
              Refunds &amp; Release Verification
            </div>
            <p className="mt-1.5 text-xs text-white/65">
              Include your Paddle transaction ID when requesting a 14-day refund or release support.
            </p>
            <div className="mt-3 flex flex-wrap gap-3 text-xs font-medium text-[#B8A9FF]">
              {onNavigate && (
                <button type="button" onClick={() => onNavigate("refunds")} className="hover:underline">
                  Refund Policy
                </button>
              )}
              <a href={RELEASES_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline">
                Release Archive <ExternalLink className="h-3 w-3" />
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
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold tracking-tight text-white">Terms of License</h1>
      <div className="space-y-4 rounded-2xl border border-white/8 bg-[#111115] p-6 text-sm leading-relaxed text-white/70">
        <p>
          <strong className="text-white">Atmos Free</strong> is free forever and requires no account
          or license key.
        </p>
        <p>
          <strong className="text-white">Atmos Peach</strong> is a one-time perpetual license
          entitling the purchaser to activate Atmos Peach on up to 1, 3, or 5 simultaneous Windows
          devices depending on the purchased tier. Activation slots may be deactivated and
          transferred to replacement PCs at any time.
        </p>
      </div>
    </div>
  );
}

export function RefundsPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold tracking-tight text-white">Refund Policy</h1>
      <div className="space-y-4 rounded-2xl border border-white/8 bg-[#111115] p-6 text-sm leading-relaxed text-white/70">
        <p>
          Atmos Free lets you evaluate the core Atmos experience on your Windows hardware before
          purchasing Atmos Peach.
        </p>
        <p>
          If Atmos Peach does not activate or function as expected on a supported Windows 10/11
          device, contact support with your Paddle transaction ID or purchase reference within 14
          days of purchase for a full refund (which deactivates the associated license key).
        </p>
      </div>
    </div>
  );
}

export function WelcomePage({ onNavigate }: { onNavigate?: (route: "download" | "manage") => void }) {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="text-xs font-medium tracking-wider text-[#B8A9FF] uppercase">
        Atmos Peach
      </div>
      <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
        Payment submitted. Check your inbox.
      </h1>
      <div className="space-y-4 rounded-2xl border border-white/10 bg-[#111115] p-6 text-sm leading-relaxed text-white/75">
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
              className="rounded-xl bg-[#7C5CFF] px-4 py-2 text-xs font-semibold text-white hover:brightness-110"
            >
              Download Atmos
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
