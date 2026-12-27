import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LiveAnnouncerProvider } from "@/components/a11y/live-announcer";
import { ViewerCanvas } from "@/components/viewer/viewer-canvas";
import { ViewerHud } from "@/components/viewer/viewer-hud";
import { ViewerMediaStrip } from "@/components/viewer/viewer-media-strip";
import { ViewerProvider } from "@/components/viewer/viewer-provider";
import type { CelestialCategoryId } from "@/lib/observatory/catalog-preview";
import type { PublishedPhotoDetailDto } from "@/lib/schemas/photos";

const SAMPLE_DETAIL: PublishedPhotoDetailDto = {
  id: "photo-m31",
  slug: "galaxia-andromeda-m31",
  title: "Galaxia de Andrómeda (M31)",
  description: "Captura profunda desde cielos Bortle 3.",
  capturedAt: "2026-11-18T22:15:00Z",
  publishedAt: "2026-11-20T22:00:00Z",
  exposureTotalSeconds: 14400,
  subframeCount: 48,
  subframeSeconds: 300,
  isoOrGain: "Gain 100",
  sensorTempC: -10,
  filtersSummary: "UV/IR Cut",
  raDeg: 10.68479,
  decDeg: 41.268889,
  fovWidthDeg: 3.1,
  fovHeightDeg: 2.1,
  pixelScaleArcsec: 1.94,
  orientationDeg: 35.2,
  primaryObjectLabel: "M31",
  primaryCategory: "galaxias",
  constellations: ["And"],
  mediaCount: 1,
  hasAnimatedMedia: false,
  thumbVariant: {
    kind: "thumb",
    url: "https://cdn-dev.polaris.andypr.dev/public/photos/photo-m31/thumb.webp",
    mimeType: "image/webp",
    width: 800,
    height: 533,
    sizeBytes: 42000,
  },
  webVariant: {
    kind: "web",
    url: "https://cdn-dev.polaris.andypr.dev/public/photos/photo-m31/web.webp",
    mimeType: "image/webp",
    width: 2400,
    height: 1600,
    sizeBytes: 340000,
  },
  variants: [
    {
      kind: "web",
      url: "https://cdn-dev.polaris.andypr.dev/public/photos/photo-m31/web.webp",
      mimeType: "image/webp",
      width: 2400,
      height: 1600,
      sizeBytes: 340000,
    },
    {
      kind: "full",
      url: "https://cdn-dev.polaris.andypr.dev/public/photos/photo-m31/full.png",
      mimeType: "image/png",
      width: 6248,
      height: 4176,
      sizeBytes: 18500000,
    },
  ],
  media: [],
  equipment: {
    id: "rig-1",
    name: "Askar FRA400",
    telescope: "Askar FRA400 Quintuplet",
    camera: "ZWO ASI2600MC Pro",
    mount: "ZWO AM5",
    filterWheel: "ZWO EFW 5x2",
    focalLengthMm: 400,
    apertureMm: 72,
    pixelPitchUm: 3.76,
  },
  detectedObjects: [
    {
      id: "det-1",
      rawLabel: "M31",
      pixelX: 1200,
      pixelY: 800,
      raDeg: 10.684,
      decDeg: 41.269,
      confidence: 0.99,
      source: "astrometry",
      catalogObject: {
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
    },
  ],
};

function swipe(image: HTMLElement, dx: number, dy = 0) {
  fireEvent.touchStart(image, { touches: [{ clientX: 160, clientY: 220 }] });
  return fireEvent.touchEnd(image, {
    touches: [],
    changedTouches: [{ clientX: 160 + dx, clientY: 220 + dy }],
  });
}

function finishFade(element: HTMLElement) {
  // React listens for the prefixed event in jsdom versions without AnimationEvent.
  const type = "AnimationEvent" in window ? "animationend" : "webkitAnimationEnd";
  fireEvent(element, new Event(type, { bubbles: true }));
}

function renderViewer(
  photo: PublishedPhotoDetailDto = SAMPLE_DETAIL,
  options?: {
    onExploreObject?: (query: string, realm: CelestialCategoryId) => void;
    headingLevel?: "h1" | "h2";
  },
) {
  return render(
    <LiveAnnouncerProvider>
      <ViewerProvider
        photo={photo}
        onExploreObject={options?.onExploreObject}
        headingLevel={options?.headingLevel}
      >
        <ViewerMediaStrip />
        <ViewerCanvas />
        <ViewerHud />
      </ViewerProvider>
    </LiveAnnouncerProvider>,
  );
}

const ORION_GROUP_DETAIL: PublishedPhotoDetailDto = {
  ...SAMPLE_DETAIL,
  id: "demo-m42",
  slug: "nebulosa-orion-m42",
  title: "Gran Nebulosa de Orión (M42)",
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
    sizeBytes: 52000,
  },
  webVariant: {
    kind: "web",
    url: "https://cdn-dev.polaris.andypr.dev/public/photos/demo-m42/web.webp",
    mimeType: "image/webp",
    width: 1600,
    height: 2000,
    sizeBytes: 420000,
  },
  variants: [
    {
      kind: "web",
      url: "https://cdn-dev.polaris.andypr.dev/public/photos/demo-m42/web.webp",
      mimeType: "image/webp",
      width: 1600,
      height: 2000,
      sizeBytes: 420000,
    },
    {
      kind: "full",
      url: "https://cdn-dev.polaris.andypr.dev/public/photos/demo-m42/full.jpg",
      mimeType: "image/jpeg",
      width: 1600,
      height: 2000,
      sizeBytes: 940000,
    },
  ],
  media: [
    {
      id: "m42-process-gif",
      kind: "process",
      title: "Flujo de procesado",
      caption: "Del RAW lineal al apilado y revelado final.",
      url: "https://cdn-dev.polaris.andypr.dev/public/photos/demo-m42/media/orion-proceso.gif",
      thumbUrl:
        "https://cdn-dev.polaris.andypr.dev/public/photos/demo-m42/media/orion-proceso-thumb.png",
      mimeType: "image/gif",
      width: 800,
      height: 1000,
      sizeBytes: 850000,
      sortOrder: 1,
      isAnimated: true,
    },
    {
      id: "m42-annotated-stars",
      kind: "annotated",
      title: "Estrellas etiquetadas",
      caption: "Trapecio de Orión, M43 y estrellas principales del campo.",
      url: "https://cdn-dev.polaris.andypr.dev/public/photos/demo-m42/media/orion-estrellas.png",
      thumbUrl: null,
      mimeType: "image/png",
      width: 800,
      height: 1000,
      sizeBytes: 310000,
      sortOrder: 2,
      isAnimated: false,
    },
  ],
};

function processFile(extension: "webm" | "mp4" | "webp" | "avif") {
  const item = ORION_GROUP_DETAIL.media[0]!;
  const video = extension === "webm" || extension === "mp4";
  return {
    ...item,
    id: extension,
    url: item.url.replace(/gif$/, extension),
    mimeType: `${video ? "video" : "image"}/${extension}`,
    isAnimated: video,
  };
}

describe("Detail Viewer (ViewerProvider, ViewerCanvas, ViewerHud)", () => {
  it("keeps plain scroll free and zooms via click, modifier wheel, or keyboard with a contextual reset pill", () => {
    renderViewer();
    const image = screen.getByRole("img", { name: SAMPLE_DETAIL.title });
    const frame = screen.getByRole("region", { name: /Visor/ });
    expect(image).toHaveAttribute("src", SAMPLE_DETAIL.webVariant!.url);
    expect(image).toHaveAttribute("fetchpriority", "high");

    // No zoom controls clutter the resting 1x frame
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("toolbar")).toBeNull();
    expect(
      screen.queryByRole("button", {
        name: /pantalla completa|Acercar|Alejar|Desplazar|Restablecer zoom/,
      }),
    ).toBeNull();

    // Plain wheel scrolling (down or up) never hijacks navigation scroll
    expect(fireEvent.wheel(image, { deltaY: 100 })).toBe(true);
    expect(fireEvent.wheel(image, { deltaY: -100 })).toBe(true);
    expect(frame).toHaveAttribute("data-zoomed", "false");

    // Ctrl+wheel (and trackpad pinch) zooms in, switches to full variant, and shows contextual reset pill
    expect(fireEvent.wheel(image, { deltaY: -100, ctrlKey: true })).toBe(false);
    expect(image).toHaveAttribute("src", SAMPLE_DETAIL.variants[1]!.url);
    fireEvent.error(image);
    expect(image).toHaveAttribute("src", SAMPLE_DETAIL.webVariant!.url);
    expect(frame).toHaveAttribute("data-zoomed", "true");
    expect(fireEvent.wheel(image, { deltaY: 100 })).toBe(true);

    const resetButton = screen.getByRole("button", { name: /Restablecer zoom/ });
    expect(resetButton).toBeVisible();
    fireEvent.click(resetButton);
    expect(frame).toHaveAttribute("data-zoomed", "false");
    expect(screen.queryByRole("button", { name: /Restablecer zoom/ })).toBeNull();

    // Clicking the photo zooms in inline without opening a lightbox dialog
    fireEvent.click(image, { clientX: 100, clientY: 100 });
    expect(frame).toHaveAttribute("data-zoomed", "true");
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.keyDown(frame, { key: "Escape" });
    expect(frame).toHaveAttribute("data-zoomed", "false");

    // Keyboard shortcuts remain supported
    fireEvent.keyDown(frame, { key: "+" });
    expect(frame).toHaveAttribute("data-zoomed", "true");
    fireEvent.keyDown(frame, { key: "0" });
    expect(frame).toHaveAttribute("data-zoomed", "false");
  });

  it("renders astrometry, exposure, optical equipment, detected objects, with a persistent technical sheet", () => {
    renderViewer();

    expect(screen.getByRole("heading", { name: "Galaxia de Andrómeda (M31)" })).toBeInTheDocument();
    expect(screen.getByText("48 × 300 s")).toBeVisible();
    const ra = screen.getByText("00h 42m 44.35s");
    const telescope = screen.getByText("Askar FRA400 Quintuplet");
    expect(ra).not.toBeVisible();
    expect(telescope).not.toBeVisible();
    fireEvent.click(screen.getByText("Astrometría"));
    expect(ra).toBeVisible();
    fireEvent.click(screen.getByText("Equipo óptico"));
    expect(telescope).toBeVisible();
    expect(ra).not.toBeVisible();
    expect(screen.getByText("48 × 300 s")).not.toBeVisible();
    fireEvent.click(screen.getByText("Equipo óptico"));
    expect(telescope).toBeVisible();
    fireEvent.click(screen.getByText("Exposición y captura"));
    expect(telescope).not.toBeVisible();
    expect(screen.getByText("48 × 300 s")).toBeVisible();
    expect(screen.getByText("+41° 16′ 08″")).toBeInTheDocument();
    expect(screen.getByText("3.1° × 2.1°")).toBeInTheDocument();
    expect(screen.getByText("1.94″/px")).toBeInTheDocument();
    expect(screen.getByText("35.2° E de N")).toBeInTheDocument();
    expect(screen.getByText("4h")).toBeInTheDocument();
    expect(screen.getByText("48 × 300 s")).toBeInTheDocument();
    expect(screen.getByText("Askar FRA400 Quintuplet")).toBeInTheDocument();
    expect(screen.getByText("f/5.6")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /M31/i })).toHaveAttribute(
      "href",
      "/?escena=cielo-profundo&vista=galeria&q=M31",
    );

    expect(screen.getByRole("complementary", { name: "Ficha técnica" })).toBeVisible();
    expect(screen.queryByRole("button", { name: /ficha técnica/i })).toBeNull();
  });

  it("pinches and pans without swiping views, then resets on selection", () => {
    renderViewer(ORION_GROUP_DETAIL);
    const frame = screen.getByRole("region", { name: /Visor/ });
    const image = screen.getByRole("img");
    const touch = (clientX: number) => ({ clientX, clientY: 100 });
    fireEvent.touchStart(image, { touches: [touch(100), touch(200)] });
    fireEvent.touchMove(image, { touches: [touch(50), touch(250)] });
    fireEvent.touchEnd(image, { touches: [], changedTouches: [touch(50), touch(250)] });
    expect(frame).toHaveAttribute("data-zoomed", "true");
    swipe(image, -120);
    expect(screen.getByRole("button", { name: "Foto", pressed: true })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Detalles" }));
    expect(frame).toHaveAttribute("data-zoomed", "false");
    fireEvent.click(screen.getByRole("img"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps astrometry open when no other section has data", () => {
    renderViewer({
      ...SAMPLE_DETAIL,
      equipment: null,
      exposureTotalSeconds: null,
      subframeCount: null,
      subframeSeconds: null,
      filtersSummary: null,
      isoOrGain: null,
      sensorTempC: null,
    });
    expect(screen.queryByText("Exposición y captura")).toBeNull();
    expect(screen.getByText("Ascensión Recta (RA)")).toBeVisible();
    fireEvent.click(screen.getByText("Astrometría"));
    expect(screen.getByText("Ascensión Recta (RA)")).toBeVisible();
  });

  it("displays graceful astrometry fallback when capture has no plate solving calibration", () => {
    renderViewer({
      ...SAMPLE_DETAIL,
      raDeg: null,
      decDeg: null,
      fovWidthDeg: null,
      fovHeightDeg: null,
      pixelScaleArcsec: null,
      orientationDeg: null,
      detectedObjects: [],
    });

    expect(screen.getByText(/Sin calibración astrométrica/i)).toBeInTheDocument();
  });

  it("omits the selector if there are no companion images", () => {
    renderViewer();
    expect(screen.queryByRole("group", { name: "Vistas de la captura" })).toBeNull();
  });

  it("hides the process option and keeps a standalone channel accessible", () => {
    renderViewer({
      ...ORION_GROUP_DETAIL,
      mediaCount: 2,
      media: [{ ...ORION_GROUP_DETAIL.media[1]!, kind: "channel", title: "Canal H-alfa" }],
    });
    expect(screen.queryByRole("button", { name: "Proceso" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Detalles" }));
    expect(screen.getByRole("img", { name: /Canal H-alfa/ })).toBeVisible();
  });

  it("shows only photo and process when there is no detail image", () => {
    renderViewer({
      ...ORION_GROUP_DETAIL,
      mediaCount: 2,
      media: [ORION_GROUP_DETAIL.media[0]!],
    });
    const selector = screen.getByRole("group", { name: "Vistas de la captura" });
    expect(
      within(selector)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["Foto", "Proceso"]);
    fireEvent.click(screen.getByRole("button", { name: "Proceso" }));
    expect(screen.getByRole("button", { name: "Proceso", pressed: true })).toBeVisible();
    expect(screen.getByRole("img", { name: /Flujo de procesado/ })).toBeVisible();
  });

  it("selects the photo, annotated image and editing GIF by kind regardless of media order", () => {
    renderViewer(ORION_GROUP_DETAIL);
    const selector = screen.getByRole("group", { name: "Vistas de la captura" });
    const buttons = within(selector).getAllByRole("button");
    expect(buttons.map((b) => b.textContent)).toEqual(["Foto", "Detalles", "Proceso"]);
    expect(
      screen.queryByRole("button", { name: /Elemento anterior|Elemento siguiente/ }),
    ).toBeNull();
    expect(screen.queryByText("1 / 3")).toBeNull();
    expect(screen.getByRole("button", { name: "Foto", pressed: true })).toBeVisible();
    expect(screen.getAllByRole("img")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Detalles" }));
    expect(screen.getByRole("img", { name: /Estrellas etiquetadas/ })).toHaveAttribute(
      "src",
      "https://cdn-dev.polaris.andypr.dev/public/photos/demo-m42/media/orion-estrellas.png",
    );
    expect(screen.queryByText("Estrellas etiquetadas")).toBeNull();
    expect(
      screen.queryByText("Trapecio de Orión, M43 y estrellas principales del campo."),
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Proceso" }));
    expect(screen.queryByText("Flujo de procesado")).toBeNull();
    expect(screen.queryByText("Del RAW lineal al apilado y revelado final.")).toBeNull();
    expect(screen.getByRole("figure")).not.toContainElement(
      screen.getByRole("button", { name: "Pausar GIF" }),
    );
    const gif = "https://cdn-dev.polaris.andypr.dev/public/photos/demo-m42/media/orion-proceso.gif";
    expect(screen.getByRole("img", { name: /Flujo de procesado/ })).toHaveAttribute("src", gif);
    fireEvent.click(screen.getByRole("button", { name: "Pausar GIF" }));
    expect(screen.getByRole("img")).toHaveAttribute(
      "src",
      "https://cdn-dev.polaris.andypr.dev/public/photos/demo-m42/media/orion-proceso-thumb.png",
    );
    fireEvent.click(screen.getByRole("button", { name: "Reproducir GIF" }));
    expect(screen.getByRole("img")).toHaveAttribute("src", gif);
    fireEvent.click(screen.getByRole("button", { name: "Foto" }));
    expect(screen.getByRole("img")).toHaveAttribute("src", ORION_GROUP_DETAIL.webVariant!.url);
    expect(screen.queryByRole("button", { name: "Pausar GIF" })).toBeNull();
  });

  it("swipes between the available views without tapping the image or wrapping at the ends", () => {
    renderViewer(ORION_GROUP_DETAIL);
    for (const [dx, name] of [
      [100, "Foto"],
      [-100, "Detalles"],
      [-100, "Proceso"],
      [-100, "Proceso"],
      [100, "Detalles"],
      [100, "Foto"],
    ] as const) {
      expect(swipe(screen.getByRole("img"), dx, 14)).toBe(false);
      expect(screen.getByRole("button", { name, pressed: true })).toBeVisible();
      expect(screen.queryByRole("dialog")).toBeNull();
    }
  });

  it("skips missing views and ignores taps after swipes", () => {
    renderViewer({ ...ORION_GROUP_DETAIL, mediaCount: 2, media: [ORION_GROUP_DETAIL.media[0]!] });
    swipe(screen.getByRole("img"), -100);
    expect(screen.getByRole("button", { name: "Proceso", pressed: true })).toBeVisible();
    fireEvent.click(screen.getByRole("img"));
    expect(screen.queryByRole("dialog")).toBeNull();
    swipe(screen.getByRole("img"), 100);
    expect(screen.getByRole("button", { name: "Foto", pressed: true })).toBeVisible();
  });

  it("offers WebM first and MP4 as an inline fallback without zooming the video", () => {
    const { container } = renderViewer({
      ...ORION_GROUP_DETAIL,
      media: [processFile("mp4"), processFile("webp"), processFile("webm")],
    });
    expect(container.querySelector("video")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Proceso" }));
    const video = container.querySelector("video")!;
    expect(video).toHaveAttribute("playsinline");
    expect(video).toHaveAttribute("loop");
    expect(video.muted).toBe(true);
    expect(
      Array.from(video.querySelectorAll("source"), (source) => [source.type, source.src]),
    ).toEqual([
      ["video/webm", processFile("webm").url],
      ["video/mp4", processFile("mp4").url],
    ]);
    fireEvent.loadedData(video);
    fireEvent.click(video);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(fireEvent.wheel(video, { deltaY: -100 })).toBe(true);
    expect(screen.getByRole("button", { name: "Pausar vídeo" })).toBeVisible();
    swipe(video, 100);
    expect(screen.getByRole("button", { name: "Foto", pressed: true })).toBeVisible();
  });

  it("supports MP4 without WebM", () => {
    const { container } = renderViewer({ ...ORION_GROUP_DETAIL, media: [processFile("mp4")] });
    fireEvent.click(screen.getByRole("button", { name: "Proceso" }));
    expect(container.querySelector("video source")).toHaveAttribute("type", "video/mp4");
  });

  it("falls back to the process image only after the last video source fails", () => {
    const { container } = renderViewer({
      ...ORION_GROUP_DETAIL,
      media: [processFile("webm"), processFile("mp4"), processFile("webp")],
    });
    fireEvent.click(screen.getByRole("button", { name: "Proceso" }));
    const sources = container.querySelectorAll("video source");
    fireEvent.error(sources[0]!);
    expect(container.querySelector("video")).toBeInTheDocument();
    fireEvent.error(sources[1]!);
    expect(container.querySelector("video")).toBeNull();
    expect(screen.getByRole("img")).toHaveAttribute("src", processFile("webp").url);
    expect(screen.queryByRole("button", { name: /vídeo/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Proceso", pressed: true })).toBeVisible();
  });

  it("does not leave the outgoing photo over a failed video with no still", () => {
    const { container } = renderViewer({
      ...ORION_GROUP_DETAIL,
      media: [{ ...processFile("webm"), thumbUrl: null }],
    });
    fireEvent.click(screen.getByRole("button", { name: "Proceso" }));
    fireEvent.error(container.querySelector("video source")!);
    expect(screen.getByText("No se pudo reproducir el vídeo.")).toBeVisible();
    expect(screen.queryByRole("button", { name: /Pausar/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Foto" }));
    expect(screen.getByRole("img", { name: ORION_GROUP_DETAIL.title })).toBeVisible();
  });

  it("uses AVIF with WebP fallback for process stills", () => {
    const { container } = renderViewer({
      ...ORION_GROUP_DETAIL,
      media: [processFile("webp"), processFile("avif")],
    });
    fireEvent.click(screen.getByRole("button", { name: "Proceso" }));
    expect(container.querySelector('picture source[type="image/avif"]')).toHaveAttribute(
      "srcset",
      processFile("avif").url,
    );
    expect(screen.getByRole("img")).toHaveAttribute("src", processFile("webp").url);
    expect(screen.queryByRole("button", { name: /Pausar/ })).toBeNull();
  });

  it.each(["avif", "webp"] as const)("shows a single %s process image", (format) => {
    renderViewer({ ...ORION_GROUP_DETAIL, media: [processFile(format)] });
    fireEvent.click(screen.getByRole("button", { name: "Proceso" }));
    expect(screen.getByRole("img")).toHaveAttribute("src", processFile(format).url);
  });

  it("leaves vertical scrolling and multi-touch gestures alone", () => {
    renderViewer(ORION_GROUP_DETAIL);
    const image = screen.getByRole("img");
    expect(swipe(image, -60, 120)).toBe(true);
    swipe(image, -20);
    const finger = { clientX: 180, clientY: 160 };
    fireEvent.touchStart(image, { touches: [finger] });
    fireEvent.touchStart(image, { touches: [finger, { clientX: 210, clientY: 150 }] });
    fireEvent.touchEnd(image, { touches: [], changedTouches: [{ clientX: 20, clientY: 160 }] });
    fireEvent.touchStart(image, { touches: [finger] });
    fireEvent.touchCancel(image);
    fireEvent.touchEnd(image, { touches: [], changedTouches: [{ clientX: 20, clientY: 160 }] });
    expect(screen.getByRole("button", { name: "Foto", pressed: true })).toBeVisible();
  });

  it("keeps the previous image until the selected view loads and the fade finishes", () => {
    renderViewer(ORION_GROUP_DETAIL);
    const photo = screen.getByRole("img");
    fireEvent.click(screen.getByRole("button", { name: "Detalles" }));
    const details = screen.getByRole("img", { name: /Estrellas etiquetadas/ });
    expect(photo).toHaveAttribute("src", ORION_GROUP_DETAIL.webVariant!.url);
    expect(photo).toHaveAttribute("aria-hidden", "true");
    expect(photo).toBeInTheDocument();
    fireEvent.load(details);
    expect(photo).toBeInTheDocument();
    finishFade(photo);
    expect(photo).not.toBeInTheDocument();
    expect(details).toBeVisible();
  });

  it("ignores an obsolete image when switching views before it loads", () => {
    renderViewer(ORION_GROUP_DETAIL);
    const photo = screen.getByRole("img");
    fireEvent.click(screen.getByRole("button", { name: "Detalles" }));
    const details = screen.getByRole("img", { name: /Estrellas etiquetadas/ });
    fireEvent.click(screen.getByRole("button", { name: "Proceso" }));
    expect(details).not.toBeInTheDocument();
    fireEvent.load(details);
    expect(photo).toBeInTheDocument();
    const gif = screen.getByRole("img", { name: /Flujo de procesado/ });
    fireEvent.load(gif);
    finishFade(photo);
    expect(screen.getByRole("img")).toBe(gif);
    expect(photo).not.toBeInTheDocument();
  });

  it("keeps the previous frame if an interrupted fade ends while the next image loads", () => {
    renderViewer(ORION_GROUP_DETAIL);
    const photo = screen.getByRole("img");
    fireEvent.click(screen.getByRole("button", { name: "Detalles" }));
    fireEvent.load(screen.getByRole("img"));
    fireEvent.click(screen.getByRole("button", { name: "Proceso" }));
    finishFade(photo);
    expect(photo).toBeInTheDocument();
    fireEvent.load(screen.getByRole("img"));
    finishFade(photo);
    expect(photo).not.toBeInTheDocument();
  });

  it("invokes onExploreObject callback when provided instead of leaving the page", () => {
    const onExploreObject = vi.fn();
    renderViewer(SAMPLE_DETAIL, { onExploreObject, headingLevel: "h2" });

    expect(
      screen.getByRole("heading", { level: 2, name: "Galaxia de Andrómeda (M31)" }),
    ).toBeInTheDocument();

    const objectLink = screen.getByRole("link", { name: /M31/i });
    fireEvent.click(objectLink);
    expect(onExploreObject).toHaveBeenCalledWith("M31", "cielo-profundo");
  });
});
