import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LiveAnnouncerProvider } from "@/components/a11y/live-announcer";
import { PhotoGallery } from "@/components/gallery/photo-gallery";
import type {
  PublishedPhotoCardDto,
  PublishedPhotoDetailDto,
  PublishedPhotoFacetsDto,
} from "@/lib/schemas/photos";

const mockReplaceState = vi.fn();
const mockPushState = vi.fn();

const PHOTO_1: PublishedPhotoCardDto = {
  id: "photo-1",
  slug: "andromeda-m31",
  title: "Galaxia de Andrómeda",
  description: null,
  capturedAt: "2026-11-18T22:00:00Z",
  publishedAt: "2026-11-20T22:00:00Z",
  exposureTotalSeconds: 14400,
  subframeCount: 48,
  subframeSeconds: 300,
  filtersSummary: null,
  raDeg: 10.68,
  decDeg: 41.27,
  fovWidthDeg: 3.1,
  fovHeightDeg: 2.1,
  primaryObjectLabel: "M31",
  primaryCategory: "galaxias",
  constellations: ["And"],
  mediaCount: 1,
  hasAnimatedMedia: false,
  thumbVariant: {
    kind: "thumb",
    url: "https://cdn-dev.polaris.andypr.dev/public/photos/photo-1/thumb.webp",
    mimeType: "image/webp",
    width: 800,
    height: 533,
    sizeBytes: 40000,
  },
  webVariant: null,
};

const PHOTO_2: PublishedPhotoCardDto = {
  ...PHOTO_1,
  id: "photo-2",
  slug: "nebulosa-orion-m42",
  title: "Gran Nebulosa de Orión",
  primaryObjectLabel: "M42",
  primaryCategory: "nebulosas",
  constellations: ["Ori"],
  mediaCount: 3,
  hasAnimatedMedia: true,
};

const PHOTO_SATURN: PublishedPhotoCardDto = {
  ...PHOTO_1,
  id: "photo-saturn",
  slug: "saturno-division-cassini",
  title: "Saturno y sus anillos",
  primaryObjectLabel: "Saturno",
  primaryCategory: "planetaria",
  constellations: ["Aqr"],
  mediaCount: 2,
  hasAnimatedMedia: false,
};

const PHOTO_2_DETAIL: PublishedPhotoDetailDto = {
  ...PHOTO_2,
  isoOrGain: "Gain 100",
  sensorTempC: -10,
  pixelScaleArcsec: 1.94,
  orientationDeg: 12,
  equipment: null,
  variants: [PHOTO_2.thumbVariant!],
  media: [
    {
      id: "m42-gif",
      kind: "process",
      title: "Proceso de revelado",
      caption: "Evolución del procesado.",
      url: "https://cdn-dev.polaris.andypr.dev/public/photos/photo-2/media/orion-proceso.gif",
      thumbUrl: null,
      mimeType: "image/gif",
      width: 800,
      height: 1000,
      sizeBytes: 750000,
      sortOrder: 1,
      isAnimated: true,
    },
  ],
  detectedObjects: [],
};

const DEEP_SKY_FACETS: PublishedPhotoFacetsDto = {
  categories: ["cielo-profundo", "galaxias", "nebulosas"],
  constellations: [
    { code: "And", name: "Andrómeda" },
    { code: "Ori", name: "Orión" },
  ],
};

const PLANETARY_FACETS: PublishedPhotoFacetsDto = {
  categories: ["planetaria"],
  constellations: [{ code: "Aqr", name: "Acuario" }],
};

describe("PhotoGallery", () => {
  beforeEach(() => {
    mockReplaceState.mockClear();
    mockPushState.mockClear();
    vi.spyOn(window.history, "replaceState").mockImplementation(mockReplaceState);
    vi.spyOn(window.history, "pushState").mockImplementation(mockPushState);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.style.overflow = "";
  });

  it("collapses filters by default so Masonry photos lead immediately, expands on toggle, filters within realm, and syncs URL", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          items: [PHOTO_2],
          nextCursor: null,
          facets: DEEP_SKY_FACETS,
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          items: [PHOTO_1],
          nextCursor: null,
          facets: DEEP_SKY_FACETS,
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <LiveAnnouncerProvider>
        <PhotoGallery
          realm="cielo-profundo"
          initialPhotos={[PHOTO_1]}
          initialNextCursor="cursor-next"
          initialFacets={DEEP_SKY_FACETS}
          initialFilters={{ category: "cielo-profundo" }}
        />
      </LiveAnnouncerProvider>,
    );

    expect(screen.getByRole("link", { name: /Galaxia de Andrómeda/i })).toBeInTheDocument();

    const filtersToggle = screen.getByRole("button", { name: /Filtros/i });
    expect(filtersToggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: "Nebulosas" })).toBeNull();

    fireEvent.click(filtersToggle);
    expect(filtersToggle).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(screen.getByRole("button", { name: "Nebulosas" }));

    await waitFor(() => {
      expect(screen.getByRole("link", { name: /Gran Nebulosa de Orión/i })).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/photos?category=nebulosas",
      expect.anything(),
    );
    expect(mockReplaceState).toHaveBeenLastCalledWith(
      null,
      "",
      "/?escena=cielo-profundo&vista=galeria&tipo=nebulosas",
    );
    expect(screen.getByRole("status")).toHaveTextContent(/1 captura/i);

    fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    await waitFor(() => {
      expect(screen.getByRole("link", { name: /Galaxia de Andrómeda/i })).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/photos?category=cielo-profundo",
      expect.anything(),
    );
  });

  it("opens expanded CaptureDetailModal when clicking a Masonry photo, updates URL with captura, and restores URL on close", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(Response.json({ photo: PHOTO_2_DETAIL }));
    vi.stubGlobal("fetch", fetchMock);

    render(
      <LiveAnnouncerProvider>
        <PhotoGallery
          realm="cielo-profundo"
          initialPhotos={[PHOTO_1, PHOTO_2]}
          initialNextCursor={null}
          initialFacets={DEEP_SKY_FACETS}
          initialFilters={{ category: "cielo-profundo" }}
        />
      </LiveAnnouncerProvider>,
    );

    const orionLink = screen.getByRole("link", { name: /Gran Nebulosa de Orión/i });
    fireEvent.click(orionLink);

    const dialog = await screen.findByRole("dialog", { name: /Gran Nebulosa de Orión/i });
    expect(dialog).toBeInTheDocument();
    expect(mockPushState).toHaveBeenCalledWith(
      null,
      "",
      "/?escena=cielo-profundo&vista=galeria&captura=nebulosa-orion-m42",
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Proceso de revelado/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Cerrar visor" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(mockReplaceState).toHaveBeenLastCalledWith(
      null,
      "",
      "/?escena=cielo-profundo&vista=galeria",
    );
    expect(screen.getByRole("link", { name: /Galaxia de Andrómeda/i })).toBeInTheDocument();
  });

  it("starts with filters expanded when initialFilters has an active subcategory, constellation, or query", () => {
    render(
      <LiveAnnouncerProvider>
        <PhotoGallery
          realm="cielo-profundo"
          initialPhotos={[PHOTO_1]}
          initialNextCursor={null}
          initialFacets={DEEP_SKY_FACETS}
          initialFilters={{ category: "galaxias" }}
        />
      </LiveAnnouncerProvider>,
    );

    expect(screen.getByRole("button", { name: /^Filtros/i })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(screen.getByRole("button", { name: "Galaxias" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("auto-fetches planetary captures when mounted without initialPhotos in planetaria realm", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      Response.json({
        items: [PHOTO_SATURN],
        nextCursor: null,
        facets: PLANETARY_FACETS,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <LiveAnnouncerProvider>
        <PhotoGallery realm="planetaria" />
      </LiveAnnouncerProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole("link", { name: /Saturno y sus anillos/i })).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledWith("/api/photos?category=planetaria", expect.anything());
    fireEvent.click(screen.getByRole("button", { name: /Filtros/i }));
    expect(screen.queryByRole("button", { name: "Galaxias" })).toBeNull();
  });

  it("loads additional pages when clicking Cargar más capturas and handles empty filter results", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          items: [PHOTO_2],
          nextCursor: null,
          facets: DEEP_SKY_FACETS,
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          items: [],
          nextCursor: null,
          facets: DEEP_SKY_FACETS,
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <LiveAnnouncerProvider>
        <PhotoGallery
          realm="cielo-profundo"
          initialPhotos={[PHOTO_1]}
          initialNextCursor="cursor-2"
          initialFacets={DEEP_SKY_FACETS}
          initialFilters={{ category: "cielo-profundo" }}
        />
      </LiveAnnouncerProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Cargar más capturas/i }));

    await waitFor(() => {
      expect(screen.getByRole("link", { name: /Gran Nebulosa de Orión/i })).toBeInTheDocument();
    });
    expect(screen.getByRole("link", { name: /Galaxia de Andrómeda/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Filtros/i }));
    fireEvent.change(screen.getByLabelText("Constelación"), { target: { value: "Ori" } });
    await waitFor(() => {
      expect(
        screen.getByText(/No hay capturas que coincidan con los filtros/i),
      ).toBeInTheDocument();
    });
  });

  it("configures PhotoMasonry with React Bits Parallax preset (zoom, always captions, focusOnHover off, draggable off)", () => {
    const { container } = render(
      <LiveAnnouncerProvider>
        <PhotoGallery
          realm="cielo-profundo"
          initialPhotos={[PHOTO_1, PHOTO_2]}
          initialNextCursor={null}
          initialFacets={DEEP_SKY_FACETS}
          initialFilters={{ category: "cielo-profundo" }}
        />
      </LiveAnnouncerProvider>,
    );

    const masonryRoot = container.querySelector('[data-hover="zoom"]');
    expect(masonryRoot).not.toBeNull();
    expect(container.querySelectorAll('[data-mode="always"]')).toHaveLength(2);

    const items = screen.getAllByRole("listitem");
    const firstLink = screen.getByRole("link", { name: /Galaxia de Andrómeda/i });

    fireEvent.pointerEnter(firstLink);
    expect(items[1]).not.toHaveAttribute("data-dimmed");

    fireEvent.pointerDown(firstLink, {
      button: 0,
      pointerId: 1,
      pointerType: "mouse",
      clientX: 20,
      clientY: 20,
    });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 60, clientY: 20 });
    expect(items[0]).not.toHaveAttribute("data-dragging");
    fireEvent.pointerUp(window, { pointerId: 1 });
  });
});
