import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GalleryFilters } from "@/components/gallery/gallery-filters";
import type { PublishedPhotoFacetsDto } from "@/lib/schemas/photos";

const DEEP_SKY_FACETS: PublishedPhotoFacetsDto = {
  categories: ["cielo-profundo", "galaxias", "nebulosas", "cumulos"],
  constellations: [
    { code: "And", name: "Andrómeda" },
    { code: "Ori", name: "Orión" },
  ],
};

const PLANETARY_FACETS: PublishedPhotoFacetsDto = {
  categories: ["planetaria"],
  constellations: [{ code: "Aqr", name: "Acuario" }],
};

describe("GalleryFilters", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("renders only deep-sky category chips and constellation select in cielo-profundo realm", () => {
    const onFiltersChange = vi.fn();

    render(
      <GalleryFilters
        realm="cielo-profundo"
        facets={DEEP_SKY_FACETS}
        filters={{ category: "cielo-profundo" }}
        onFiltersChange={onFiltersChange}
        totalVisible={4}
      />,
    );

    expect(screen.queryByRole("button", { name: "Todas" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Planetaria" })).toBeNull();

    const allDeepSkyButton = screen.getByRole("button", { name: "Todo cielo profundo" });
    const galaxiesButton = screen.getByRole("button", { name: "Galaxias" });
    expect(allDeepSkyButton).toHaveAttribute("aria-pressed", "true");
    expect(galaxiesButton).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(galaxiesButton);
    expect(onFiltersChange).toHaveBeenCalledWith({ category: "galaxias" });

    const constellationSelect = screen.getByLabelText("Constelación");
    fireEvent.change(constellationSelect, { target: { value: "Ori" } });
    expect(onFiltersChange).toHaveBeenCalledWith({
      category: "cielo-profundo",
      constellation: "Ori",
    });
  });

  it("fetches OpenNGC catalog suggestions in cielo-profundo and resets back to cielo-profundo", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(async () =>
      Response.json({
        items: [
          {
            id: "NGC0224",
            designation: "NGC0224",
            messier: "M31",
            ngc: "NGC224",
            ic: null,
            commonName: "Andromeda Galaxy",
            objectType: "G",
            objectTypeLabel: "Galaxia",
            category: "galaxias",
            constellation: "And",
            constellationName: "Andrómeda",
            magnitude: 3.44,
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const onFiltersChange = vi.fn();
    render(
      <GalleryFilters
        realm="cielo-profundo"
        facets={DEEP_SKY_FACETS}
        filters={{ category: "galaxias" }}
        onFiltersChange={onFiltersChange}
        totalVisible={1}
      />,
    );

    const input = screen.getByLabelText("Buscar por objeto, catálogo o título");
    fireEvent.change(input, { target: { value: "M31" } });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const suggestion = screen.getByRole("option", { name: /M31/i });
    fireEvent.click(suggestion);
    expect(onFiltersChange).toHaveBeenCalledWith(expect.objectContaining({ query: "M31" }));

    fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    expect(onFiltersChange).toHaveBeenCalledWith({ category: "cielo-profundo" });
  });

  it("isolates planetaria realm without deep-sky chips or OpenNGC autocomplete", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const onFiltersChange = vi.fn();
    render(
      <GalleryFilters
        realm="planetaria"
        facets={PLANETARY_FACETS}
        filters={{ category: "planetaria", query: "Saturno" }}
        onFiltersChange={onFiltersChange}
        totalVisible={1}
      />,
    );

    expect(screen.queryByRole("button", { name: "Todas" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Todo cielo profundo" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Galaxias" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Nebulosas" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Cúmulos" })).toBeNull();

    const input = screen.getByLabelText("Buscar captura planetaria");
    fireEvent.change(input, { target: { value: "Júpiter" } });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    expect(onFiltersChange).toHaveBeenCalledWith({ category: "planetaria" });
  });
});
