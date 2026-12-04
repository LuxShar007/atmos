import { describe, expect, it } from "vitest";
import { findExactAlbumArtworkUrl, normalizeArtworkMatch } from "./highResolutionArtwork";

describe("highResolutionArtwork", () => {
  it("normalizes case, spacing, punctuation and compatibility Unicode consistently", () => {
    expect(normalizeArtworkMatch("Ａ Rush-of-Blood!")).toBe("arushofblood");
    expect(normalizeArtworkMatch("夜 に 駆ける")).toBe("夜に駆ける");
  });

  it("upgrades only an exact artist-and-album match to Apple's large artwork variant", () => {
    const exactUrl = "https://is1-ssl.mzstatic.com/image/thumb/Music123/100x100bb.jpg";
    const results = [
      {
        artistName: "Coldplay Tribute",
        collectionName: "A Rush of Blood to the Head",
        artworkUrl100: "https://example.com/wrong-artist/100x100bb.jpg",
      },
      {
        artistName: "Coldplay",
        collectionName: "A Rush of Blood to the Head (Deluxe Edition)",
        artworkUrl100: "https://example.com/wrong-album/100x100bb.jpg",
      },
      {
        artistName: "COLDPLAY",
        collectionName: "A Rush of Blood to the Head",
        artworkUrl100: exactUrl,
      },
    ];

    expect(
      findExactAlbumArtworkUrl(results, "Coldplay", "A Rush of Blood to the Head"),
    ).toBe(exactUrl.replace("100x100bb", "3000x3000bb"));
  });

  it("does not accept a result with only one matching metadata field", () => {
    const results = [
      {
        artistName: "Coldplay Tribute",
        collectionName: "A Rush of Blood to the Head",
        artworkUrl100: "https://example.com/wrong-artist/100x100bb.jpg",
      },
      {
        artistName: "Coldplay",
        collectionName: "A Rush of Blood to the Head (Deluxe Edition)",
        artworkUrl100: "https://example.com/wrong-album/100x100bb.jpg",
      },
    ];

    expect(
      findExactAlbumArtworkUrl(results, "Coldplay", "A Rush of Blood to the Head"),
    ).toBeNull();
  });

  it("requires both metadata fields and an HTTPS, upgradeable Apple artwork URL", () => {
    expect(
      findExactAlbumArtworkUrl(
        [{ artistName: "Coldplay", collectionName: "Parachutes", artworkUrl100: "http://example.com/100x100bb.jpg" }],
        "Coldplay",
        "Parachutes",
      ),
    ).toBeNull();
    expect(
      findExactAlbumArtworkUrl(
        [{ artistName: "Coldplay", collectionName: "Parachutes", artworkUrl100: "https://example.com/100x100.jpg" }],
        "Coldplay",
        "Parachutes",
      ),
    ).toBeNull();
    expect(
      findExactAlbumArtworkUrl(
        [{ artistName: "Coldplay", artworkUrl100: "https://example.com/100x100bb.jpg" }],
        "Coldplay",
        "Parachutes",
      ),
    ).toBeNull();
  });

  it("rejects upgradeable artwork URLs outside Apple's CDN", () => {
    expect(
      findExactAlbumArtworkUrl(
        [{
          artistName: "Coldplay",
          collectionName: "Parachutes",
          artworkUrl100: "https://untrusted.example.com/image/100x100bb.jpg",
        }],
        "Coldplay",
        "Parachutes",
      ),
    ).toBeNull();
  });

  it("keeps exact Unicode metadata matching instead of fuzzy artist or album matches", () => {
    const results = [
      {
        artistName: "夜に駆ける",
        collectionName: "THE BOOK",
        artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/Music456/100x100bb.jpg",
      },
    ];

    expect(findExactAlbumArtworkUrl(results, "夜に駆ける", "THE BOOK")).toContain("3000x3000bb");
    expect(findExactAlbumArtworkUrl(results, "夜駆ける", "THE BOOK")).toBeNull();
  });
});
