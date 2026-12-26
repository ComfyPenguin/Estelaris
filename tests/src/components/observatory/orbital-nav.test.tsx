import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { OrbitalNav } from "@/components/observatory/orbital-nav";

describe("OrbitalNav", () => {
  it("highlights Planetario on Saturn and triggers flight toward deep sky", () => {
    const onSelectStop = vi.fn();
    render(
      <OrbitalNav
        scrollProgress={0}
        isDeepSky={false}
        isTraveling={false}
        reducedMotion={false}
        onSelectStop={onSelectStop}
      />,
    );

    const nav = screen.getByRole("navigation", { name: "Navegación orbital" });
    expect(nav).toBeInTheDocument();

    const activeStop = screen.getByRole("button", { name: "Planetario" });
    expect(activeStop).toHaveAttribute("aria-current", "location");
    fireEvent.click(activeStop);
    expect(onSelectStop).not.toHaveBeenCalled();

    const deepSkyButton = screen.getByRole("button", { name: "Ir a cielo profundo" });
    expect(deepSkyButton).toHaveTextContent(/Cielo profundo/i);
    expect(deepSkyButton).not.toHaveAttribute("aria-current");
    expect(deepSkyButton).toBeEnabled();
    fireEvent.click(deepSkyButton);
    expect(onSelectStop).toHaveBeenCalledWith(2);

    const track = nav.querySelector("[data-orbital-progress]");
    expect(track).toHaveAttribute("data-orbital-progress", "0");
    expect(track).toHaveAttribute("data-traveling", "false");

    expect(
      screen.queryByRole("button", {
        name: /entrar al observatorio|repetir intro|volver a la tierra/i,
      }),
    ).toBeNull();
  });

  it("highlights Cielo profundo on Gargantua and triggers return flight to Saturn", () => {
    const onSelectStop = vi.fn();
    const { container } = render(
      <OrbitalNav
        scrollProgress={1}
        isDeepSky={true}
        isTraveling={false}
        reducedMotion={false}
        onSelectStop={onSelectStop}
      />,
    );

    const saturnButton = screen.getByRole("button", { name: "Volver a Saturno" });
    expect(saturnButton).toHaveTextContent(/Saturno/i);
    expect(saturnButton).not.toHaveAttribute("aria-current");
    expect(saturnButton).toBeEnabled();
    fireEvent.click(saturnButton);
    expect(onSelectStop).toHaveBeenCalledWith(1);

    const activeStop = screen.getByRole("button", { name: "Cielo profundo" });
    expect(activeStop).toHaveAttribute("aria-current", "location");
    fireEvent.click(activeStop);
    expect(onSelectStop).toHaveBeenCalledTimes(1);

    const track = container.querySelector("[data-orbital-progress]");
    expect(track).toHaveAttribute("data-orbital-progress", "1");
    expect(track).toHaveAttribute("data-traveling", "false");

    expect(
      screen.queryByRole("button", {
        name: /entrar al observatorio|repetir intro|volver a la tierra/i,
      }),
    ).toBeNull();
  });

  it("disables both orbital stop buttons while in transit", () => {
    const onSelectStop = vi.fn();
    const { container } = render(
      <OrbitalNav
        scrollProgress={0.5}
        isDeepSky={true}
        isTraveling={true}
        reducedMotion={false}
        onSelectStop={onSelectStop}
      />,
    );

    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(2);
    for (const button of buttons) {
      expect(button).toBeDisabled();
    }

    const track = container.querySelector("[data-orbital-progress]");
    expect(track).toHaveAttribute("data-orbital-progress", "0.5");
    expect(track).toHaveAttribute("data-traveling", "true");
  });
});
