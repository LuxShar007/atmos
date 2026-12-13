import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AtmosVisualField, type AtmosVisualItem } from "./AtmosVisualField";

const items: AtmosVisualItem[] = Array.from({ length: 8 }, (_, index) => ({
  id: `screen-${index + 1}`,
  title: `Atmos Screen ${index + 1}`,
  src: `/screenshots/screen-${index + 1}.png`,
  caption: `Product view ${index + 1}`,
}));

describe("AtmosVisualField", () => {
  it("builds a 36-plane depth cloud while exposing only the real screenshots to keyboard navigation", () => {
    render(<AtmosVisualField items={items} onSelect={vi.fn()} />);

    const cloud = screen.getByTestId("atmos-depth-cloud");
    expect(cloud).toHaveAttribute("data-layer-count", "36");
    expect(cloud.querySelectorAll(".atmos-depth-plane")).toHaveLength(36);
    expect(screen.getAllByRole("button")).toHaveLength(8);
    expect(screen.getByRole("button", { name: "Explore Atmos Screen 1 in the Atmos gallery" })).toBeInTheDocument();
    expect(screen.getAllByRole("img")).toHaveLength(8);
  });

  it("routes an interactive depth plane to the selected screenshot", () => {
    const onSelect = vi.fn();
    render(<AtmosVisualField items={items} onSelect={onSelect} />);

    fireEvent.click(screen.getByRole("button", { name: "Explore Atmos Screen 4 in the Atmos gallery" }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "screen-4" }));
  });

  it("builds a spring-driven fan with all eight product views", () => {
    render(
      <AtmosVisualField
        items={items}
        mode="fan"
        label="Featured Atmos screenshots"
        onSelect={vi.fn()}
        entrance="stack"
      />,
    );

    const fan = screen.getByTestId("atmos-fan-gallery");
    expect(fan).toHaveAttribute("data-entrance", "stack");
    expect(fan).toHaveAttribute("data-count", "8");
    expect(screen.getAllByRole("button")).toHaveLength(8);
    expect(screen.getByRole("img", { name: "Atmos Screen 1" })).toBeInTheDocument();
  });

  it("lifts the focused card and opens the selected screenshot", () => {
    const onSelect = vi.fn();
    render(
      <AtmosVisualField
        items={items}
        mode="fan"
        label="Featured Atmos screenshots"
        onSelect={onSelect}
      />,
    );

    const card = screen.getByRole("button", { name: "Open Atmos Screen 4 in the visual archive" });
    fireEvent.focus(card);
    expect(card).toHaveClass("is-focused");

    fireEvent.click(card);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "screen-4" }));
  });

  it("supports the alternative entrance presets and clamps fan count to available content", () => {
    render(
      <AtmosVisualField
        items={items}
        mode="fan"
        count={12}
        entrance="circular"
        stackFrom="right"
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByTestId("atmos-fan-gallery")).toHaveAttribute("data-entrance", "circular");
    expect(screen.getByTestId("atmos-fan-gallery")).toHaveAttribute("data-count", "8");
    expect(screen.getAllByRole("button")).toHaveLength(8);
  });
});
