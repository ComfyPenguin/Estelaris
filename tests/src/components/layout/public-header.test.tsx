import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PublicHeader } from "@/components/layout/public-header";
import {
  ESTELARIS_CLOSE_GALLERY_EVENT,
  ESTELARIS_NAVIGATE_SECTOR_EVENT,
  dispatchEstelarisStageChange,
} from "@/lib/observatory/navigation-events";

const mockUsePathname = vi.fn(() => "/");

vi.mock("next/navigation", () => ({
  usePathname: () => mockUsePathname(),
}));

describe("PublicHeader", () => {
  beforeEach(() => {
    mockUsePathname.mockReturnValue("/");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders a Spanish observatory header with brand link and sector navigation without clocks or clutter", () => {
    render(<PublicHeader />);

    expect(screen.getByRole("banner")).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Navegación principal" });
    expect(nav).toBeInTheDocument();

    const homeLink = screen.getByRole("link", { name: /^Estelaris$/i });
    expect(homeLink).toHaveAttribute("href", "/");
    expect(homeLink.querySelector('img[src="/brand/logo-lunar.svg"]')).toBeInTheDocument();
    expect(homeLink.querySelector('img[src="/brand/simbolo-mini.svg"]')).toBeInTheDocument();

    expect(screen.getByRole("link", { name: "Explorador" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Planetario" })).toHaveAttribute(
      "href",
      "/?escena=planetaria&vista=galeria",
    );
    expect(screen.getByRole("link", { name: "Cielo profundo" })).toHaveAttribute(
      "href",
      "/?escena=cielo-profundo&vista=galeria",
    );

    expect(screen.queryByRole("link", { name: /Galería|Telemetría|Equipo/i })).toBeNull();
    expect(screen.queryByText(/UTC|LST|Observatorio en línea/i)).toBeNull();
  });

  it("dispatches in-scene navigation events on / and allows normal navigation on detail routes", () => {
    const onCloseGallery = vi.fn();
    const onNavigateSector = vi.fn();
    window.addEventListener(ESTELARIS_CLOSE_GALLERY_EVENT, onCloseGallery);
    window.addEventListener(ESTELARIS_NAVIGATE_SECTOR_EVENT, onNavigateSector);

    try {
      const { rerender } = render(<PublicHeader />);

      const planetarioLink = screen.getByRole("link", { name: "Planetario" });
      const cieloLink = screen.getByRole("link", { name: "Cielo profundo" });
      const explorerLink = screen.getByRole("link", { name: "Explorador" });

      fireEvent.click(planetarioLink);
      fireEvent.click(cieloLink);
      fireEvent.click(explorerLink);

      expect(onNavigateSector).toHaveBeenCalledTimes(2);
      expect((onNavigateSector.mock.calls[0]?.[0] as CustomEvent).detail).toEqual({
        realm: "planetaria",
      });
      expect((onNavigateSector.mock.calls[1]?.[0] as CustomEvent).detail).toEqual({
        realm: "cielo-profundo",
      });
      expect(onCloseGallery).toHaveBeenCalledTimes(1);

      onNavigateSector.mockClear();
      onCloseGallery.mockClear();
      mockUsePathname.mockReturnValue("/capturas/galaxia-andromeda-m31");
      rerender(<PublicHeader />);

      fireEvent.click(screen.getByRole("link", { name: "Planetario" }));
      fireEvent.click(screen.getByRole("link", { name: "Explorador" }));
      expect(onNavigateSector).not.toHaveBeenCalled();
      expect(onCloseGallery).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener(ESTELARIS_CLOSE_GALLERY_EVENT, onCloseGallery);
      window.removeEventListener(ESTELARIS_NAVIGATE_SECTOR_EVENT, onNavigateSector);
    }
  });

  it("updates aria-current when estelaris:stage-change fires", () => {
    render(<PublicHeader />);

    const explorerLink = screen.getByRole("link", { name: "Explorador" });
    const planetarioLink = screen.getByRole("link", { name: "Planetario" });
    const cieloLink = screen.getByRole("link", { name: "Cielo profundo" });

    expect(explorerLink).toHaveAttribute("aria-current", "page");
    expect(planetarioLink).not.toHaveAttribute("aria-current");
    expect(cieloLink).not.toHaveAttribute("aria-current");

    act(() => dispatchEstelarisStageChange("planetaria"));
    expect(explorerLink).not.toHaveAttribute("aria-current");
    expect(planetarioLink).toHaveAttribute("aria-current", "page");
    expect(cieloLink).not.toHaveAttribute("aria-current");

    act(() => dispatchEstelarisStageChange("cielo-profundo"));
    expect(planetarioLink).not.toHaveAttribute("aria-current");
    expect(cieloLink).toHaveAttribute("aria-current", "page");

    act(() => dispatchEstelarisStageChange("explorador"));
    expect(explorerLink).toHaveAttribute("aria-current", "page");
    expect(cieloLink).not.toHaveAttribute("aria-current");
  });
});
