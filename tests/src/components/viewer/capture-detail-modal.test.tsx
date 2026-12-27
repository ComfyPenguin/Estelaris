import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LiveAnnouncerProvider } from "@/components/a11y/live-announcer";
import { CaptureDetailModal } from "@/components/viewer/capture-detail-modal";
import type { PublishedPhotoCardDto, PublishedPhotoDetailDto } from "@/lib/schemas/photos";

const PREVIEW_PHOTO: PublishedPhotoCardDto = {
  id: "demo-m42",
  slug: "nebulosa-orion-m42",
  title: "Gran Nebulosa de Orión (M42)",
  description: "Vista preliminar de Orión.",
  capturedAt: "2026-12-09T23:00:00Z",
  publishedAt: "2026-12-10T21:00:00Z",
  exposureTotalSeconds: 10800,
  subframeCount: 36,
  subframeSeconds: 300,
  filtersSummary: "L-eXtreme",
  raDeg: 83.822,
  decDeg: -5.391,
  fovWidthDeg: 1.9,
  fovHeightDeg: 2.3,
  primaryObjectLabel: "M42",
  primaryCategory: "nebulosas",
  constellations: ["Ori"],
  mediaCount: 3,
  hasAnimatedMedia: true,
  thumbVariant: {
    kind: "thumb",
    url: "https://cdn-dev.polaris.andypr.dev/public/photos/demo-m42/thumb.webp",
    mimeType: "image/webp",
    width: 800,
    height: 1000,
    sizeBytes: 51000,
  },
  webVariant: {
    kind: "web",
    url: "https://cdn-dev.polaris.andypr.dev/public/photos/demo-m42/web.webp",
    mimeType: "image/webp",
    width: 1600,
    height: 2000,
    sizeBytes: 380000,
  },
};

const FULL_DETAIL: PublishedPhotoDetailDto = {
  ...PREVIEW_PHOTO,
  isoOrGain: "Gain 100",
  sensorTempC: -10,
  pixelScaleArcsec: 1.94,
  orientationDeg: 12.5,
  equipment: {
    id: "rig-1",
    name: "Askar FRA400",
    telescope: "Askar FRA400 Quintuplet",
    camera: "ASI2600MC Pro",
    mount: "ZWO AM5",
    filterWheel: null,
    focalLengthMm: 400,
    apertureMm: 72,
    pixelPitchUm: 3.76,
  },
  variants: [PREVIEW_PHOTO.webVariant!],
  media: [
    {
      id: "m42-gif",
      kind: "process",
      title: "Proceso de revelado",
      caption: "Del RAW lineal al resultado final.",
      url: "https://cdn-dev.polaris.andypr.dev/public/photos/demo-m42/media/orion-proceso.gif",
      thumbUrl:
        "https://cdn-dev.polaris.andypr.dev/public/photos/demo-m42/media/orion-proceso-thumb.png",
      mimeType: "image/gif",
      width: 800,
      height: 1000,
      sizeBytes: 900000,
      sortOrder: 1,
      isAnimated: true,
    },
    {
      id: "m42-annotated",
      kind: "annotated",
      title: "Estrellas etiquetadas",
      caption: "El Trapecio y objetos vecinos en Orión.",
      url: "https://cdn-dev.polaris.andypr.dev/public/photos/demo-m42/media/orion-estrellas.png",
      thumbUrl: null,
      mimeType: "image/png",
      width: 800,
      height: 1000,
      sizeBytes: 320000,
      sortOrder: 2,
      isAnimated: false,
    },
  ],
  detectedObjects: [
    {
      id: "det-m42",
      rawLabel: "M42",
      pixelX: 800,
      pixelY: 1000,
      raDeg: 83.822,
      decDeg: -5.391,
      confidence: 0.99,
      source: "astrometry",
      catalogObject: {
        id: "NGC1976",
        designation: "NGC1976",
        messier: "M42",
        ngc: "NGC1976",
        ic: null,
        commonName: "Orion Nebula",
        objectType: "Cl+N",
        objectTypeLabel: "Cúmulo con nebulosa",
        category: "nebulosas",
        constellation: "Ori",
        constellationName: "Orión",
        magnitude: 4.0,
      },
    },
  ],
};

describe("CaptureDetailModal", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.style.overflow = "";
  });

  it("opens immediately with preview, fetches /api/photos/[slug], renders multi-media group HUD, and stops Escape propagation", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(Response.json({ photo: FULL_DETAIL }));
    vi.stubGlobal("fetch", fetchMock);

    const onClose = vi.fn();
    const onParentEscape = vi.fn();
    window.addEventListener("keydown", onParentEscape);

    try {
      render(
        <LiveAnnouncerProvider>
          <CaptureDetailModal
            slug="nebulosa-orion-m42"
            previewPhoto={PREVIEW_PHOTO}
            onClose={onClose}
          />
        </LiveAnnouncerProvider>,
      );

      const dialog = screen.getByRole("dialog", { name: /Gran Nebulosa de Orión/i });
      expect(dialog).toHaveAttribute("aria-modal", "true");
      expect(screen.getByRole("status", { name: "Cargando ficha" })).toBeInTheDocument();
      expect(screen.queryByRole("group", { name: "Vistas de la captura" })).toBeNull();
      expect(screen.queryByRole("link", { name: /Enlace directo/i })).toBeNull();

      await waitFor(() => {
        expect(screen.getByText("Askar FRA400")).toBeInTheDocument();
      });

      expect(screen.queryByRole("status", { name: "Cargando ficha" })).toBeNull();
      expect(screen.getByRole("button", { name: "Foto", pressed: true })).toBeVisible();
      expect(screen.getByRole("button", { name: /Volver a la galería/i })).toHaveFocus();
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/photos/nebulosa-orion-m42",
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      );
      expect(screen.getByRole("button", { name: "Proceso" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Detalles" })).toBeInTheDocument();

      fireEvent.keyDown(window, { key: "Escape" });
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onParentEscape).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener("keydown", onParentEscape);
    }
  });

  it("resets zoom before closing the gallery on Escape", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ photo: FULL_DETAIL })));
    const onClose = vi.fn();
    render(
      <CaptureDetailModal
        slug={PREVIEW_PHOTO.slug}
        previewPhoto={PREVIEW_PHOTO}
        onClose={onClose}
      />,
    );
    await screen.findByRole("button", { name: "Proceso" });
    const frame = screen.getByRole("region", { name: /Visor/ });
    fireEvent.keyDown(frame, { key: "+" });
    expect(frame).toHaveAttribute("data-zoomed", "true");
    fireEvent.keyDown(frame, { key: "Escape" });
    expect(frame).toHaveAttribute("data-zoomed", "false");
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: /pantalla completa/i })).toBeNull();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("handles fetch failure with a Retry button", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("Not found", { status: 500 }))
      .mockResolvedValueOnce(Response.json({ photo: FULL_DETAIL }));
    vi.stubGlobal("fetch", fetchMock);

    render(
      <LiveAnnouncerProvider>
        <CaptureDetailModal
          slug="nebulosa-orion-m42"
          previewPhoto={PREVIEW_PHOTO}
          onClose={vi.fn()}
        />
      </LiveAnnouncerProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Reintentar/i }));

    await waitFor(() => {
      expect(screen.getByText("Askar FRA400")).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("portals the dialog into document.body so it renders above ancestor stacking contexts", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(Response.json({ photo: FULL_DETAIL }));
    vi.stubGlobal("fetch", fetchMock);

    render(
      <LiveAnnouncerProvider>
        <div style={{ position: "fixed", zIndex: 30 }}>
          <CaptureDetailModal
            slug="nebulosa-orion-m42"
            previewPhoto={PREVIEW_PHOTO}
            onClose={vi.fn()}
          />
        </div>
      </LiveAnnouncerProvider>,
    );

    const dialog = screen.getByRole("dialog", { name: /Gran Nebulosa de Orión/i });
    expect(dialog.parentElement).toBe(document.body);

    await waitFor(() => {
      expect(screen.getByText("Askar FRA400")).toBeInTheDocument();
    });
  });
});
