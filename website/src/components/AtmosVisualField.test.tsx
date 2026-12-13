import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AtmosVisualField, type AtmosVisualItem } from "./AtmosVisualField";

const items: AtmosVisualItem[] = Array.from({ length: 6 }, (_, index) => ({
  id: `screen-${index + 1}`,
  title: `Atmos Screen ${index + 1}`,
  src: `/screenshots/screen-${index + 1}.png`,
  caption: `Product view ${index + 1}`,
}));

describe("AtmosVisualField", () => {
  it("renders at most five screenshot cards from a larger archive", () => {
    render(<AtmosVisualField items={items} onSelect={vi.fn()} />);

    expect(screen.getAllByRole("button")).toHaveLength(5);
    expect(screen.getByRole("button", { name: "Open Atmos Screen 1 in the visual archive" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open Atmos Screen 6 in the visual archive" })).not.toBeInTheDocument();
  });

  it("uses descriptive image alternatives and opens the selected screenshot", () => {
    const onSelect = vi.fn();
    render(
      <AtmosVisualField
        items={[{ ...items[0]!, alt: "Atmos dashboard screenshot" }]}
        mode="fan"
        label="Featured Atmos screenshots"
        onSelect={onSelect}
      />,
    );

    expect(screen.getByRole("group", { name: "Featured Atmos screenshots" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Atmos dashboard screenshot" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Open Atmos Screen 1 in the visual archive" }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "screen-1" }));
  });
});
