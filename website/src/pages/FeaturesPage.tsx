export function FeaturesPage() {
  const sections = [
    {
      title: "Atmospheric Scene Engine",
      points: [
        "Five scenes: Drift, Aurora, Still, Pulse, and Focus.",
        "Persistent WebGL2 shader pipeline with automatic Canvas 2D fallback.",
        "Power Saver, Balanced, High Performance, and Auto quality profiles supporting 30–144+ Hz displays.",
        "Automatic album-art palette extraction for live scene color tinting.",
      ],
    },
    {
      title: "Pulse Audio Reactivity",
      points: [
        "Native Rust WASAPI loopback capture (opt-in, off by default).",
        "Real-time FFT frequency-band separation across Bass, Mid, and High channels.",
        "Independent band sensitivity sliders and Screen Edge Light Beat Orbit.",
      ],
    },
    {
      title: "Media & Synced Lyrics",
      points: [
        "Windows Global System Media Transport Controls (GSMTC) session tracking.",
        "Local .lrc scanning, SQLite persistence, optional LRCLIB lookup, and tap-to-sync timing editor.",
        "20 selectable lyrics motion presets with playback-rate and seek-aware clock interpolation.",
      ],
    },
    {
      title: "Companion Orb, Widgets & Desktop Stage",
      points: [
        "Floating Atmos Orb with playback progress ring, drag-and-drop cover art tinting, and sleep timer.",
        "Customizable widgets (Now Playing, Album Artwork, Ambient Clock, Focus Timer, Waveform, Quote).",
        "Home Display wallpaper window (HWND_BOTTOM) and in-app fullscreen Live Lock Screen stage.",
      ],
    },
    {
      title: "Customization & Architecture",
      points: [
        "Declarative .atmos.json theme studio with strict schema and safety validation.",
        "Global hotkeys (Ctrl+Alt+O Orb, Ctrl+Alt+W Home Display, Ctrl+Alt+L Lock Screen).",
        "Local SQLite storage with schema migrations and signed Tauri v2 updates.",
      ],
    },
  ];

  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-white">Features</h1>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {sections.map((section) => (
          <div
            key={section.title}
            className="rounded-2xl border border-white/8 bg-[#111115]/90 p-6"
          >
            <h2 className="text-base font-semibold text-white">{section.title}</h2>
            <ul className="mt-3 space-y-2 text-sm leading-relaxed text-white/65">
              {section.points.map((point) => (
                <li key={point} className="flex gap-2.5">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#7C5CFF]" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
