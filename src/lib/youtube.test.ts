import { describe, expect, it } from "vitest";
import { extractYouTubeVideoId } from "./youtube";

describe("extractYouTubeVideoId", () => {
  it("accepts a standard YouTube watch URL", () => {
    expect(extractYouTubeVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });

  it("accepts short, privacy-enhanced embed, and Shorts URLs", () => {
    expect(extractYouTubeVideoId("https://youtu.be/dQw4w9WgXcQ?t=42")).toBe("dQw4w9WgXcQ");
    expect(extractYouTubeVideoId("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(extractYouTubeVideoId("https://youtube.com/shorts/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });

  it("rejects non-YouTube hosts and malformed IDs", () => {
    expect(extractYouTubeVideoId("https://example.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(extractYouTubeVideoId("https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(extractYouTubeVideoId("https://youtu.be/short")).toBeNull();
  });

  it("rejects insecure, credentialed, empty, and overlong input", () => {
    expect(extractYouTubeVideoId("http://youtu.be/dQw4w9WgXcQ")).toBeNull();
    expect(extractYouTubeVideoId("https://user:pass@youtu.be/dQw4w9WgXcQ")).toBeNull();
    expect(extractYouTubeVideoId("")).toBeNull();
    expect(extractYouTubeVideoId("x".repeat(2049))).toBeNull();
  });
});
