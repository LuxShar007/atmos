import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { UpdateModal } from "./UpdateModal";
import { updaterService, type UpdaterSnapshot } from "@/services/updaterService";

const BASE_SNAPSHOT: UpdaterSnapshot = {
  status: "idle",
  currentVersion: "0.1.0",
  availableVersion: null,
  releaseNotes: null,
  releaseDate: null,
  downloadProgressPct: null,
  downloadedBytes: 0,
  totalBytes: null,
  errorKind: null,
  errorMessage: null,
  lastCheckedAt: null,
  dismissed: false,
};

describe("UpdateModal", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders update dialog with versions and release notes, and dismisses on Remind me later", () => {
    let listener: ((s: UpdaterSnapshot) => void) | null = null;
    vi.spyOn(updaterService, "getSnapshot").mockReturnValue({
      ...BASE_SNAPSHOT,
      status: "available",
      availableVersion: "0.1.1",
      releaseNotes: "- Improved lyrics sync\n- Added Fisheye Lens",
    });
    vi.spyOn(updaterService, "subscribe").mockImplementation((fn) => {
      listener = fn;
      fn(updaterService.getSnapshot());
      return () => {
        listener = null;
      };
    });
    const dismissSpy = vi.spyOn(updaterService, "dismissPrompt").mockImplementation(() => {
      listener?.({ ...BASE_SNAPSHOT, status: "available", availableVersion: "0.1.1", dismissed: true });
    });

    render(<UpdateModal />);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText(/Update Available — v0\.1\.1/i)).toBeInTheDocument();
    expect(screen.getByText(/Current: v0\.1\.0 → New: v0\.1\.1/i)).toBeInTheDocument();
    expect(screen.getByText(/Added Fisheye Lens/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Remind me later" }));
    expect(dismissSpy).toHaveBeenCalledTimes(1);
  });

  it("triggers installAndRestart and renders error recovery state cleanly", () => {
    vi.spyOn(updaterService, "getSnapshot").mockReturnValue({
      ...BASE_SNAPSHOT,
      status: "error",
      availableVersion: "0.1.1",
      errorKind: "invalid-signature",
      errorMessage: "Update package signature verification failed.",
    });
    vi.spyOn(updaterService, "subscribe").mockImplementation((fn) => {
      fn(updaterService.getSnapshot());
      return () => {};
    });
    const installSpy = vi.spyOn(updaterService, "installAndRestart").mockResolvedValue();

    render(<UpdateModal />);
    expect(screen.getByRole("alert")).toHaveTextContent(/signature verification failed/i);

    const retryBtn = screen.getByRole("button", { name: "Retry update" });
    fireEvent.click(retryBtn);
    expect(installSpy).toHaveBeenCalledTimes(1);
  });
});
