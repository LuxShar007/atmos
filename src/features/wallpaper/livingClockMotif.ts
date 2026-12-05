export type LivingClockMotif = "city-swing" | "heroic-skyline" | "stage-pulse" | "dreamscape";

export function inferLivingClockMotif(title = "", artist = "", album = ""): LivingClockMotif {
  const metadata = (title + " " + artist + " " + album).toLocaleLowerCase();
  if (/(spider|swing|web|manhattan|city lights|skyline)/.test(metadata)) return "city-swing";
  if (/(avenger|superhero|hero|comic|marvel|dc comics|cinematic|soundtrack|motion picture)/.test(metadata)) return "heroic-skyline";
  if (/(the weeknd|hip.?hop|rap|dance|club|disco|funk|live performance)/.test(metadata)) return "stage-pulse";
  return "dreamscape";
}
