import { extractYouTubeVideoId } from "@/lib/youtube";

interface YouTubeVideoShowcaseProps {
  videoUrl: string;
  suspended?: boolean;
}

export function YouTubeVideoShowcase({
  videoUrl,
  suspended = false,
}: YouTubeVideoShowcaseProps) {
  const videoId = extractYouTubeVideoId(videoUrl);

  if (!videoId) {
    return (
      <div className="pointer-events-none absolute inset-0 z-[2] grid place-items-center bg-[#08080B]">
        <div className="max-w-md px-6 text-center">
          <div className="text-sm font-semibold text-white">Add a YouTube music video</div>
          <p className="mt-2 text-xs leading-relaxed text-white/60">
            Paste the official music video or visualizer link in Widgets → Desktop Wallpaper.
          </p>
        </div>
      </div>
    );
  }

  if (suspended) return null;

  const embedUrl = new URL(`https://www.youtube-nocookie.com/embed/${videoId}`);
  embedUrl.searchParams.set("autoplay", "1");
  embedUrl.searchParams.set("mute", "1");
  embedUrl.searchParams.set("controls", "1");
  embedUrl.searchParams.set("loop", "1");
  embedUrl.searchParams.set("playlist", videoId);
  embedUrl.searchParams.set("playsinline", "1");
  embedUrl.searchParams.set("rel", "0");

  return (
    <div className="absolute inset-0 z-[2] overflow-hidden bg-black">
      <iframe
        title="Atmos music video"
        src={embedUrl.toString()}
        className="h-full w-full border-0"
        allow="autoplay; encrypted-media; picture-in-picture; web-share"
        referrerPolicy="strict-origin-when-cross-origin"
        allowFullScreen
      />
    </div>
  );
}
