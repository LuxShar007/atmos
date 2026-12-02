export function FeaturesPage() {
  const sections = [
    {
      title: "Atmospheric Scene Engine",
      points: [
        "Five real-time scenes: Drift, Aurora, Still, Pulse, and Focus.",
        "WebGL2 shader pipeline with automatic Canvas 2D fallback (WebGPU probe is informational only).",
        "Power Saver, Balanced, High Performance, and Auto quality profiles supporting 30–144+ Hz displays.",
        "Album-art palette extraction for live scene tinting and static pause when hidden.",
      ],
    },
    {
      title: "Pulse Audio Reactivity",
      points: [
        "Opt-in Windows WASAPI loopback capture (disabled by default).",
        "Local FFT frequency separation across Bass, Mid, and High bands; raw audio is cleared immediately.",
        "Independent band sensitivity sliders and Screen Edge Light Beat Orbit.",
      ],
    },
    {
      title: "Media & Synced Lyrics",
      points: [
        "Windows GSMTC media session tracking across Spotify, browsers, VLC, and compatible players.",
        "Local .lrc scanning, SQLite cache, optional LRCLIB lookup, and tap-to-sync timing editor.",
        "Line-level .lrc sync, enhanced word-tag timing when present, and 21 motion presets.",
      ],
    },
    {
      title: "Crystal Orb, Widgets & Desktop Stage",
      points: [
        "Floating Atmos Orb with playback progress ring, drag-and-drop cover tinting, sleep timer, and Mini Dot mode.",
        "Eight configurable widgets (Now Playing, Album Artwork, Ambient Clock, Focus Timer, Waveform, Scene Switcher, Quote, Lyrics).",
        "Home Display wallpaper window (HWND_BOTTOM) and in-app fullscreen Live Lock Screen stage.",
      ],
    },
    {
      title: "Customization & Updates",
      points: [
        "Declarative .atmos.json theme studio with strict schema, size, and content validation.",
        "Global Windows hotkeys (Ctrl+Alt+O Orb, Ctrl+Alt+W Home Display, Ctrl+Alt+L Lock Stage).",
        "Local SQLite persistence with schema migrations and signed Tauri v2 in-app updates.",
      ],
    },
  ];

  return (
    <div className="space-y-10">
      <h1 className="text-3xl font-semibold tracking-tight text-white">Features</h1>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {sections.map((section) => (
          <div key={section.title} className="atmos-stage rounded-3xl p-6">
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
