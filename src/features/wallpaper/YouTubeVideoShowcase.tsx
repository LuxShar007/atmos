import { extractYouTubeVideoId } from "@/lib/youtube";
import { extractSpotifyTrackId } from "@/lib/spotify";

interface MusicVideoShowcaseProps {
  videoUrl: string;
  suspended?: boolean;
}

export function MusicVideoShowcase({
  videoUrl,
  suspended = false,
}: MusicVideoShowcaseProps) {
  const videoId = extractYouTubeVideoId(videoUrl);
  const spotifyTrackId = extractSpotifyTrackId(videoUrl);

  if (!videoId && !spotifyTrackId) {
    return (
      <div className="pointer-events-none absolute inset-0 z-[2] grid place-items-center bg-[#08080B]">
        <div className="max-w-md px-6 text-center">
          <div className="text-sm font-semibold text-white">Add a music-video source</div>
          <p className="mt-2 text-xs leading-relaxed text-white/60">
            Paste a Spotify track link or a YouTube music-video link in Widgets → Desktop Wallpaper.
          </p>
        </div>
      </div>
    );
  }

  if (suspended) return null;

  if (spotifyTrackId) {
    const spotifyEmbedUrl = new URL(`https://open.spotify.com/embed/track/${spotifyTrackId}`);
    spotifyEmbedUrl.searchParams.set("utm_source", "generator");
    spotifyEmbedUrl.searchParams.set("theme", "0");

    return (
      <div className="absolute inset-0 z-[2] overflow-hidden bg-black">
        <iframe
          title="Atmos Spotify music video"
          src={spotifyEmbedUrl.toString()}
          className="h-full w-full border-0"
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
    );
  }

  if (!videoId) return null;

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
