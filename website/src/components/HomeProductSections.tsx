import { motion } from "motion/react";
import { ArrowRight, Check, Download, Headphones, LockKeyhole, Monitor, Sparkles } from "lucide-react";
import type { PublishedReleaseInfo } from "@/config/release";

interface HomeProductSectionsProps {
  release: PublishedReleaseInfo;
  onNavigate: (route: "download" | "features" | "gallery" | "peach") => void;
}

const HOW_STEPS = [
  {
    number: "01",
    label: "GET STARTED",
    title: "Install Atmos.",
    description: "Start with Atmos Free. No account or license key is needed to try the core desktop experience.",
    image: "/screenshots/home.png",
    alt: "Atmos home dashboard",
    action: "Get Atmos",
    route: "download" as const,
  },
  {
    number: "02",
    label: "FIND YOUR FEEL",
    title: "Choose a scene.",
    description: "Move between five atmospheric scenes, from quiet ambient environments to music-reactive visuals.",
    image: "/screenshots/atmosphere.png",
    alt: "Atmos environment scene selection",
    action: "Explore scenes",
    route: "gallery" as const,
  },
  {
    number: "03",
    label: "MAKE IT YOURS",
    title: "Shape the details.",
    description: "Bring together synced lyrics, the Atmos Orb, widgets, themes and the controls that fit your day.",
    image: "/screenshots/widgets.png",
    alt: "Atmos desktop widgets",
    action: "See the features",
    route: "features" as const,
  },
];

const FAQS = [
  {
    question: "Can I use Atmos without buying Peach?",
    answer: "Yes. Atmos Free is free forever and does not require an account or license key. Atmos Peach is an optional one-time lifetime edition.",
  },
  {
    question: "Does Atmos record or upload my audio?",
    answer: "No. Pulse uses opt-in Windows WASAPI loopback analysis. Frequency bands are processed in memory on your device; Atmos does not record or transmit your audio.",
  },
  {
    question: "Which Windows versions are supported?",
    answer: "The current release targets 64-bit Windows 10 (version 1903 or later) and Windows 11. WebView2 and a DirectX 11 / WebGL2-capable GPU are also required.",
  },
  {
    question: "Where are my settings and themes stored?",
    answer: "Settings, widget layouts, themes and cached lyrics are stored locally in Atmos's SQLite database on your Windows device.",
  },
  {
    question: "How does Atmos Peach licensing work?",
    answer: "Peach is a one-time lifetime license. Choose activation for 1, 3 or 5 Windows devices; device slots can be managed when you replace a PC.",
  },
];

export function HomeHowItWorks({ onNavigate }: Pick<HomeProductSectionsProps, "onNavigate">) {
  return (
    <section className="home-how" id="how-it-works" aria-labelledby="home-how-title">
      <div className="home-how-heading">
        <div>
          <p className="home-ready-eyebrow">A SIMPLE WAY IN</p>
          <h2 id="home-how-title">A new atmosphere.<br /><em>Three small steps.</em></h2>
        </div>
        <p>Start with the essentials. Discover the rest as your desktop becomes your own.</p>
      </div>

      <div className="home-how-grid">
        {HOW_STEPS.map((step, index) => (
          <motion.article
            key={step.number}
            className="home-how-card"
            initial={{ opacity: 0, y: 28 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.18 }}
            transition={{ duration: 0.62, delay: index * 0.08, ease: [0.22, 1, 0.36, 1] }}
          >
            <button type="button" className="home-how-image" onClick={() => onNavigate(step.route)} aria-label={step.action}>
              <img src={step.image} alt={step.alt} loading="lazy" />
              <span className="home-how-image-index">{step.number} / 03</span>
              <span className="home-how-image-arrow"><ArrowRight size={16} /></span>
            </button>
            <div className="home-how-meta"><span>{step.number}</span>{step.label}</div>
            <h3>{step.title}</h3>
            <p>{step.description}</p>
            <button type="button" className="home-how-link" onClick={() => onNavigate(step.route)}>
              {step.action} <ArrowRight size={14} />
            </button>
          </motion.article>
        ))}
      </div>
    </section>
  );
}

export function HomeProductReadiness({ release, onNavigate }: HomeProductSectionsProps) {
  const requirements = release.requirements.slice(0, 3);

  return (
    <div className="home-product-ready">
      <section className="home-trust" aria-labelledby="home-trust-title">
        <div className="home-trust-copy">
          <p className="home-ready-eyebrow">BUILT FOR YOUR WINDOWS DESKTOP</p>
          <h2 id="home-trust-title">Thoughtful by design.<br /><em>Clear about the details.</em></h2>
          <p className="home-trust-intro">Atmos is built as a local desktop experience. You stay in control of what runs, what is captured and how your setup is arranged.</p>
          <div className="home-trust-points">
            <div><span><Headphones size={16} /></span><p><b>Audio is opt-in</b><small>Pulse analyses sound locally. It does not record or upload audio.</small></p></div>
            <div><span><LockKeyhole size={16} /></span><p><b>Your setup stays local</b><small>Settings, widget layouts and themes are stored on your Windows device.</small></p></div>
            <div><span><Check size={16} /></span><p><b>Updates are verified</b><small>Signed update packages are checked before installation, with your confirmation.</small></p></div>
          </div>
        </div>

        <div className="home-release-card">
          <div className="home-release-top">
            <span><Monitor size={15} /> SYSTEM & RELEASE</span>
            <span className={release.installerAvailable ? "home-release-status is-ready" : "home-release-status"}>
              <i /> {release.installerAvailable ? "INSTALLER AVAILABLE" : "CHECK RELEASE"}
            </span>
          </div>
          <div className="home-release-version">
            <span>LATEST STABLE</span>
            <strong>Atmos {release.version}</strong>
            <small>{release.architecture} · {release.installerFormat}</small>
          </div>
          <div className="home-release-requirements">
            <span>REQUIREMENTS</span>
            {requirements.map((requirement) => (
              <p key={requirement}><Check size={13} /> {requirement}</p>
            ))}
          </div>
          <div className="home-release-foot">
            <span>{release.installerSizeLabel}</span>
            <span>{release.checksumsAvailable ? "SHA-256 CHECKSUM AVAILABLE" : "RELEASE DETAILS"}</span>
          </div>
          <button type="button" className="home-release-button" onClick={() => onNavigate("download")}>
            View release & download <ArrowRight size={15} />
          </button>
        </div>
      </section>

      <section className="home-editions" aria-labelledby="home-editions-title">
        <header className="home-editions-heading">
          <p className="home-ready-eyebrow">CHOOSE YOUR EDITION</p>
          <h2 id="home-editions-title">Start free.<br /><em>Go further when you're ready.</em></h2>
          <p>Try the desktop experience first. Upgrade only when the extended creative toolkit makes sense for you.</p>
        </header>

        <div className="home-editions-grid">
          <article className="home-edition-card home-edition-free">
            <div className="home-edition-top"><span>01 / THE ESSENTIALS</span><span>FREE</span></div>
            <h3>Atmos Free</h3>
            <p className="home-edition-price">₹0 <small>forever</small></p>
            <p className="home-edition-description">A complete place to start exploring your desktop.</p>
            <ul>
              <li><Check size={14} /> No account required</li>
              <li><Check size={14} /> No license key required</li>
              <li><Check size={14} /> Core Atmos desktop experience</li>
            </ul>
            <button type="button" className="home-edition-button home-edition-button-quiet" onClick={() => onNavigate("download")}>Download Atmos <ArrowRight size={15} /></button>
          </article>

          <article className="home-edition-card home-edition-peach">
            <div className="home-edition-top"><span>02 / THE ELEVATED EDITION</span><span>PEACH</span></div>
            <h3>Atmos Peach</h3>
            <p className="home-edition-price">Lifetime <small>one-time license</small></p>
            <p className="home-edition-description">The extended creative toolkit, with a license sized for your devices.</p>
            <ul>
              <li><Check size={14} /> All Atmos Peach features</li>
              <li><Check size={14} /> Choose 1, 3 or 5 Windows devices</li>
              <li><Check size={14} /> Device management and license recovery</li>
            </ul>
            <button type="button" className="home-edition-button home-edition-button-peach" onClick={() => onNavigate("peach")}>Compare Peach editions <ArrowRight size={15} /></button>
          </article>
        </div>
        <p className="home-editions-note">Peach pricing and checkout availability are shown live on the editions page.</p>
      </section>

      <section className="home-faq" aria-labelledby="home-faq-title">
        <div className="home-faq-heading">
          <div>
            <p className="home-ready-eyebrow">GOOD TO KNOW</p>
            <h2 id="home-faq-title">A few things,<br /><em>made clear.</em></h2>
          </div>
          <button type="button" onClick={() => onNavigate("docs")}>Explore documentation <ArrowRight size={14} /></button>
        </div>

        <div className="home-faq-list">
          {FAQS.map((item, index) => (
            <details key={item.question} className="home-faq-item">
              <summary><span><i>0{index + 1}</i>{item.question}</span><b aria-hidden="true">+</b></summary>
              <p>{item.answer}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
