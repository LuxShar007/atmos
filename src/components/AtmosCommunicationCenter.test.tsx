import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AtmosCommunicationCenter } from "./AtmosCommunicationCenter";

describe("AtmosCommunicationCenter", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("explains Microsoft Store-managed updates in the Store inbox", () => {
    render(
      <AtmosCommunicationCenter
        distributionChannel="msix"
        appVersion="1.1.0"
        reducedMotion
        onNavigate={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /notifications/i }));
    expect(screen.getByRole("dialog", { name: "Notifications" })).toBeInTheDocument();
    expect(screen.getByText(/Microsoft Store delivers Atmos updates automatically/i)).toBeInTheDocument();
    expect(screen.getByText(/Library, then select Get updates/i)).toBeInTheDocument();
  });

  it("uses the signed in-app updater guidance for direct installations", () => {
    render(
      <AtmosCommunicationCenter
        distributionChannel="direct"
        appVersion="1.1.0"
        reducedMotion
        onNavigate={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /notifications/i }));
    expect(screen.getByText(/checks for signed updates/i)).toBeInTheDocument();
    expect(screen.getByText(/Software Updates/i)).toBeInTheDocument();
  });

  it("shows a version-specific release announcement in the inbox", () => {
    render(
      <AtmosCommunicationCenter
        distributionChannel="msix"
        appVersion="1.1.0"
        reducedMotion
        onNavigate={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /notifications/i }));
    expect(screen.getByText("Atmos 1.1.0 is here")).toBeInTheDocument();
    expect(screen.getByText(/refines the Peach motion language/i)).toBeInTheDocument();
  });

  it("marks inbox messages as read and persists that state", () => {
    render(
      <AtmosCommunicationCenter
        distributionChannel="msix"
        appVersion="1.1.0"
        reducedMotion
        onNavigate={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /notifications/i }));
    fireEvent.click(screen.getByRole("button", { name: "Mark all read" }));

    expect(screen.getByText(/You're all caught up/i)).toBeInTheDocument();
    expect(window.localStorage.getItem("atmos:inbox:read:v1")).toContain("welcome-v1");
  });

  it("opens the guide and navigates through the guided tour", () => {
    const onNavigate = vi.fn();
    render(
      <AtmosCommunicationCenter
        distributionChannel="msix"
        appVersion="1.1.0"
        reducedMotion
        onNavigate={onNavigate}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Help and guide" }));
    expect(screen.getByRole("dialog", { name: "Atmos help and guide" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Start quick tour" }));

    expect(screen.getByRole("dialog", { name: "Your Atmos home" })).toBeInTheDocument();
    expect(onNavigate).toHaveBeenLastCalledWith("home");

    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(onNavigate).toHaveBeenLastCalledWith("atmosphere");
  });
});
