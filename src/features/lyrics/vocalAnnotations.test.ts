import { describe, expect, it } from "vitest";
import { getVocalAnnotation } from "@/features/lyrics/vocalAnnotations";

describe("getVocalAnnotation", () => {
  it("annotates explicit performance notes", () => {
    expect(getVocalAnnotation("[laughs]")?.emoji).toBe("😂");
    expect(getVocalAnnotation("(whispering)")?.emoji).toBe("🤫");
    expect(getVocalAnnotation("[spoken]")?.emoji).toBe("🗣️");
    expect(getVocalAnnotation("[ad-lib]")?.emoji).toBe("✨");
  });

  it("recognizes isolated non-lexical vocalizations", () => {
    expect(getVocalAnnotation("woo!")?.emoji).toBe("🎤");
    expect(getVocalAnnotation("ha-ha")?.emoji).toBe("😂");
    expect(getVocalAnnotation("mmm...")?.emoji).toBe("🎶");
  });

  it("does not decorate ordinary sung words", () => {
    expect(getVocalAnnotation("yeah")).toBeNull();
    expect(getVocalAnnotation("oh")).toBeNull();
    expect(getVocalAnnotation("baby")).toBeNull();
    expect(getVocalAnnotation("tonight")).toBeNull();
  });
});
