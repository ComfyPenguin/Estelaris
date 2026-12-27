import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ObservatoryHero } from "@/app/(public)/_components/observatory-hero";
import { LiveAnnouncerProvider } from "@/components/a11y/live-announcer";
import { dispatchEstelarisNavigateSector } from "@/lib/observatory/navigation-events";

const mockUseReducedMotion = vi.fn(() => false);
const mockSearchParams = vi.fn(() => new URLSearchParams());
let reportEarthReady: (ready: boolean) => void;
let reportSaturnReady: (ready: boolean) => void;

vi.mock("next/navigation", () => ({
  useSearchParams: () => mockSearchParams(),
}));

vi.mock("@/hooks/use-reduced-motion", () => ({
  useReducedMotion: () => mockUseReducedMotion(),
}));

vi.mock("@/components/observatory/starfield-canvas", () => ({
  StarfieldCanvas: (props: {
    introProgress: number;
    isIntroActive: boolean;
    scrollProgress: number;
    blackHoleRequested: boolean;
    modelSource?: string;
    paused: boolean;
    reducedMotion: boolean;
    onSceneClick?: () => void;
    onEarthReadyChange: (ready: boolean) => void;
    onSaturnReadyChange: (ready: boolean) => void;
  }) => {
    reportEarthReady = props.onEarthReadyChange;
    reportSaturnReady = props.onSaturnReadyChange;
    return (
      <div
        data-testid="mock-starfield-canvas"
        data-intro={String(props.introProgress)}
        data-intro-active={String(props.isIntroActive)}
        data-scroll-progress={String(props.scrollProgress)}
        data-black-hole-requested={String(props.blackHoleRequested)}
        data-model-source={String(props.modelSource)}
        data-paused={String(props.paused)}
        data-reduced={String(props.reducedMotion)}
        onClick={props.onSceneClick}
      />
    );
  },
}));

vi.mock("@/components/observatory/galaxy", () => ({
  default: (props: {
    panOffset?: number;
    panVelocity?: number;
    warpIntensity?: number;
    warpPulseNonce?: number;
    direction?: string;
    density: number;
    disableAnimation: boolean;
    hueShift: number;
    starSpeed: number;
    twinkleIntensity: number;
    mouseInteraction: boolean;
  }) => (
    <div
      data-testid="mock-galaxy"
      data-pan-offset={String(props.panOffset ?? 0)}
      data-pan-velocity={String(props.panVelocity ?? 0)}
      data-warp-intensity={String(props.warpIntensity ?? 0)}
      data-warp-pulse={String(props.warpPulseNonce ?? 0)}
      data-direction={props.direction ?? "forward"}
      data-density={props.density}
      data-frozen={String(props.disableAnimation)}
      data-hue={props.hueShift}
      data-flight={props.starSpeed}
      data-twinkle={props.twinkleIntensity}
      data-interaction={String(props.mouseInteraction)}
    />
  ),
}));

function renderHero() {
  return render(
    <LiveAnnouncerProvider>
      <ObservatoryHero />
    </LiveAnnouncerProvider>,
  );
}

describe("ObservatoryHero", () => {
  beforeEach(() => {
    mockUseReducedMotion.mockReturnValue(false);
    mockSearchParams.mockReturnValue(new URLSearchParams());
    delete process.env.NEXT_PUBLIC_OBSERVATORY_MODEL_SOURCE;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("renders Galaxy as a gently twinkling backdrop without flight or pointer effects", async () => {
    renderHero();
    const galaxy = await screen.findByTestId("mock-galaxy");
    await screen.findByTestId("mock-starfield-canvas");
    act(() => reportEarthReady(true));
    expect(galaxy).toHaveAttribute("data-hue", "40");
    expect(galaxy).toHaveAttribute("data-density", "1.15");
    expect(galaxy).toHaveAttribute("data-flight", "0");
    expect(galaxy).toHaveAttribute("data-interaction", "false");
    expect(Number(galaxy.dataset.twinkle)).toBeGreaterThan(0);
    expect(Number(galaxy.dataset.twinkle)).toBeLessThan(0.3);
    expect(galaxy).toHaveAttribute("data-frozen", "false");
  });

  it("omits the top telemetry strip, pause control, and 3D credits across Earth, Saturn, and deep sky", async () => {
    mockUseReducedMotion.mockReturnValue(true);
    renderHero();
    await screen.findByTestId("mock-starfield-canvas");

    expect(screen.queryByRole("button", { name: /Pausar escena|Reanudar escena/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Créditos 3D/i })).toBeNull();
    expect(screen.queryByText(/ÓRBITA BAJA/i)).toBeNull();
    expect(screen.queryByText(/SECUENCIA DE ENTRADA/i)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Entrar al observatorio" }));
    await screen.findByRole("button", { name: "Ir a cielo profundo" });
    expect(screen.queryByRole("button", { name: /Pausar escena|Reanudar escena/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Créditos 3D/i })).toBeNull();
    expect(screen.queryByText(/Saturno, Luna y eclipses/i)).toBeNull();
    expect(screen.queryByText(/^RA\s/i)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Ir a cielo profundo" }));
    await screen.findByRole("button", { name: "Volver a Saturno" });
    expect(screen.queryByRole("button", { name: /Pausar escena|Reanudar escena/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Créditos 3D/i })).toBeNull();
    expect(screen.queryByText(/M87\*/i)).toBeNull();
    expect(screen.queryByText(/^RA\s/i)).toBeNull();
  });

  it("shows the Earth preview with high priority until WebGL draws and restores it on context loss", async () => {
    renderHero();
    const preview = screen.getByRole("img", { name: /Tierra/ });
    expect(preview).toBeVisible();
    expect(preview).toHaveAttribute("fetchpriority", "high");
    expect(preview).toHaveAttribute("src", "/earth.webp");

    const galaxy = await screen.findByTestId("mock-galaxy");
    const canvas = await screen.findByTestId("mock-starfield-canvas");
    expect(canvas).toHaveAttribute("data-paused", "true");
    expect(galaxy).toHaveAttribute("data-frozen", "true");

    act(() => reportEarthReady(true));
    expect(screen.queryByRole("img", { name: /Tierra/ })).toBeNull();
    expect(canvas).toHaveAttribute("data-paused", "false");
    expect(galaxy).toHaveAttribute("data-frozen", "false");

    act(() => reportEarthReady(false));
    expect(screen.getByRole("img", { name: /Tierra/ })).toBeVisible();
    expect(canvas).toHaveAttribute("data-paused", "true");
    expect(galaxy).toHaveAttribute("data-frozen", "true");
  });

  it("requests a paused scene when reduced motion is enabled", async () => {
    mockUseReducedMotion.mockReturnValue(true);
    renderHero();
    expect(await screen.findByTestId("mock-starfield-canvas")).toHaveAttribute(
      "data-paused",
      "true",
    );
    expect(await screen.findByTestId("mock-galaxy")).toHaveAttribute("data-frozen", "true");
  });

  it("keeps Earth in orbit until entry and ignores scrolling", async () => {
    renderHero();
    const canvas = await screen.findByTestId("mock-starfield-canvas");
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 65));
    });
    fireEvent.scroll(window);
    expect(canvas).toHaveAttribute("data-intro", "0");
    expect(screen.getByRole("button", { name: "Entrar al observatorio" })).toBeVisible();
    expect(screen.queryByRole("img", { name: /Saturno/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Ir a cielo profundo" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Entrar al observatorio" }));
    await waitFor(() => expect(Number(canvas.dataset.intro)).toBeGreaterThan(0));
    expect(Number(canvas.dataset.intro)).toBeLessThan(1);
  });

  it("shows the Saturn preview until WebGL draws, pauses sky animation while covered, and hides it in deep sky", async () => {
    mockUseReducedMotion.mockReturnValue(true);
    const { rerender } = renderHero();
    const galaxy = await screen.findByTestId("mock-galaxy");
    const canvas = await screen.findByTestId("mock-starfield-canvas");

    fireEvent.click(screen.getByRole("button", { name: "Entrar al observatorio" }));
    await screen.findByRole("button", { name: "Ir a cielo profundo" });

    mockUseReducedMotion.mockReturnValue(false);
    rerender(
      <LiveAnnouncerProvider>
        <ObservatoryHero />
      </LiveAnnouncerProvider>,
    );

    expect(screen.getByRole("heading", { name: "Planetario" })).toBeVisible();
    const preview = screen.getByRole("img", { name: /Saturno/ });
    expect(preview).toBeVisible();
    expect(preview).toHaveAttribute("fetchpriority", "high");
    expect(preview).toHaveAttribute("src", "/saturn.webp");
    expect(canvas).toHaveAttribute("data-paused", "true");
    expect(galaxy).toHaveAttribute("data-frozen", "true");

    act(() => reportSaturnReady(true));
    expect(screen.queryByRole("img", { name: /Saturno/ })).toBeNull();
    expect(canvas).toHaveAttribute("data-paused", "false");
    expect(galaxy).toHaveAttribute("data-frozen", "false");

    act(() => reportSaturnReady(false));
    expect(screen.getByRole("img", { name: /Saturno/ })).toBeVisible();
    expect(canvas).toHaveAttribute("data-paused", "true");
    expect(galaxy).toHaveAttribute("data-frozen", "true");

    mockUseReducedMotion.mockReturnValue(true);
    rerender(
      <LiveAnnouncerProvider>
        <ObservatoryHero />
      </LiveAnnouncerProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Ir a cielo profundo" }));
    await screen.findByRole("button", { name: "Volver a Saturno" });
    expect(screen.queryByRole("img", { name: /Saturno/ })).toBeNull();
  });

  it("travels by button between Saturn and deep sky, opening the integrated Masonry gallery and expanded modal without leaving /", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/photos/saturno-division-cassini")) {
        return Response.json({
          photo: {
            id: "demo-saturno",
            slug: "saturno-division-cassini",
            title: "Saturno y sus anillos",
            description: null,
            capturedAt: null,
            publishedAt: "2026-12-05T20:00:00Z",
            exposureTotalSeconds: 180,
            subframeCount: null,
            subframeSeconds: null,
            isoOrGain: null,
            sensorTempC: null,
            filtersSummary: null,
            raDeg: null,
            decDeg: null,
            fovWidthDeg: null,
            fovHeightDeg: null,
            pixelScaleArcsec: null,
            orientationDeg: null,
            primaryObjectLabel: "Saturno",
            primaryCategory: "planetaria",
            constellations: ["Aqr"],
            mediaCount: 1,
            hasAnimatedMedia: false,
            thumbVariant: null,
            webVariant: null,
            equipment: null,
            variants: [],
            media: [],
            detectedObjects: [],
          },
        });
      }
      if (url.includes("category=planetaria")) {
        return Response.json({
          items: [
            {
              id: "demo-saturno",
              slug: "saturno-division-cassini",
              title: "Saturno y sus anillos",
              description: null,
              capturedAt: null,
              publishedAt: "2026-12-05T20:00:00Z",
              exposureTotalSeconds: 180,
              subframeCount: null,
              subframeSeconds: null,
              filtersSummary: null,
              raDeg: null,
              decDeg: null,
              fovWidthDeg: null,
              fovHeightDeg: null,
              primaryObjectLabel: "Saturno",
              primaryCategory: "planetaria",
              constellations: ["Aqr"],
              mediaCount: 1,
              hasAnimatedMedia: false,
              thumbVariant: null,
              webVariant: null,
            },
          ],
          nextCursor: null,
          facets: {
            categories: ["planetaria"],
            constellations: [{ code: "Aqr", name: "Acuario" }],
          },
        });
      }
      return Response.json({
        items: [
          {
            id: "demo-m31",
            slug: "galaxia-andromeda-m31",
            title: "Galaxia de Andrómeda",
            description: null,
            capturedAt: null,
            publishedAt: "2026-12-10T20:00:00Z",
            exposureTotalSeconds: 18000,
            subframeCount: 60,
            subframeSeconds: 300,
            filtersSummary: null,
            raDeg: 10.68,
            decDeg: 41.27,
            fovWidthDeg: 3.3,
            fovHeightDeg: 2.2,
            primaryObjectLabel: "M31",
            primaryCategory: "galaxias",
            constellations: ["And"],
            mediaCount: 2,
            hasAnimatedMedia: true,
            thumbVariant: null,
            webVariant: null,
          },
        ],
        nextCursor: null,
        facets: {
          categories: ["cielo-profundo", "galaxias"],
          constellations: [{ code: "And", name: "Andrómeda" }],
        },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    const pushStateSpy = vi.spyOn(window.history, "pushState");
    const replaceStateSpy = vi.spyOn(window.history, "replaceState");

    mockUseReducedMotion.mockReturnValue(true);
    const first = renderHero();
    const canvas = await screen.findByTestId("mock-starfield-canvas");
    fireEvent.click(screen.getByRole("button", { name: "Entrar al observatorio" }));

    const planetsButton = await screen.findByRole("button", { name: "Ver fotos de planetas" });
    fireEvent.click(planetsButton);

    const saturnTileLink = await screen.findByRole("link", { name: /Saturno y sus anillos/i });
    expect(fetchMock).toHaveBeenCalledWith("/api/photos?category=planetaria", expect.anything());
    expect(pushStateSpy).toHaveBeenCalledWith(null, "", "/?escena=planetaria&vista=galeria");
    expect(canvas).toHaveAttribute("data-paused", "true");
    expect(screen.getByRole("button", { name: /Filtros/i })).toHaveAttribute(
      "aria-expanded",
      "false",
    );

    // Click Masonry tile -> opens expanded modal while gallery stays mounted beneath;
    // Escape closes ONLY the modal first, keeping the gallery open
    fireEvent.click(saturnTileLink);
    await screen.findByRole("dialog", { name: /Saturno y sus anillos/i });
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("region", { name: /Galería de planetario/i })).toBeInTheDocument();

    // Switch directly inside integrated gallery to Cielo profundo
    fireEvent.click(screen.getByRole("button", { name: /Ir a Cielo profundo/i }));
    await screen.findByRole("link", { name: /Galaxia de Andrómeda/i });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/photos?category=cielo-profundo",
      expect.anything(),
    );
    fireEvent.click(screen.getByRole("button", { name: /Filtros/i }));
    expect(screen.getByRole("button", { name: "Galaxias" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Planetaria" })).toBeNull();

    // Return smoothly from integrated gallery back to 3D deep-sky stop
    fireEvent.click(screen.getByRole("button", { name: /Volver a cielo profundo/i }));
    await waitFor(() => expect(screen.queryByRole("region", { name: /Galería de/i })).toBeNull());
    expect(replaceStateSpy).toHaveBeenCalledWith(null, "", "/");
    expect(canvas).toHaveAttribute("data-scroll-progress", "1");

    // Re-open deep-sky gallery by clicking canvas and close with Escape
    fireEvent.click(canvas);
    await screen.findByRole("region", { name: /Galería de cielo profundo/i });
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("region", { name: /Galería de/i })).toBeNull());

    fireEvent.click(screen.getByRole("button", { name: "Volver a Saturno" }));
    await waitFor(() => expect(canvas).toHaveAttribute("data-scroll-progress", "0"));
    expect(screen.getByRole("button", { name: "Ver fotos de planetas" })).toBeVisible();
    expect(
      screen.queryByRole("button", {
        name: /entrar al observatorio|repetir intro|volver a la tierra/i,
      }),
    ).toBeNull();
    first.unmount();
    renderHero();
    expect(screen.getByRole("button", { name: "Entrar al observatorio" })).toBeVisible();
  });

  it("opens directly to a deep-linked scene, integrated gallery, and expanded capture modal when captura param is present", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/photos/galaxia-andromeda-m31")) {
          return Response.json({
            photo: {
              id: "demo-m31",
              slug: "galaxia-andromeda-m31",
              title: "Galaxia de Andrómeda",
              description: null,
              capturedAt: null,
              publishedAt: "2026-12-10T20:00:00Z",
              exposureTotalSeconds: 18000,
              subframeCount: null,
              subframeSeconds: null,
              isoOrGain: null,
              sensorTempC: null,
              filtersSummary: null,
              raDeg: null,
              decDeg: null,
              fovWidthDeg: null,
              fovHeightDeg: null,
              pixelScaleArcsec: null,
              orientationDeg: null,
              primaryObjectLabel: "M31",
              primaryCategory: "galaxias",
              constellations: ["And"],
              mediaCount: 1,
              hasAnimatedMedia: false,
              thumbVariant: null,
              webVariant: null,
              equipment: null,
              variants: [],
              media: [],
              detectedObjects: [],
            },
          });
        }
        return Response.json({
          items: [],
          nextCursor: null,
          facets: { categories: ["cielo-profundo"], constellations: [] },
        });
      }),
    );
    mockSearchParams.mockReturnValue(
      new URLSearchParams(
        "escena=cielo-profundo&vista=galeria&tipo=galaxias&captura=galaxia-andromeda-m31",
      ),
    );

    renderHero();
    const canvas = await screen.findByTestId("mock-starfield-canvas");
    expect(canvas).toHaveAttribute("data-scroll-progress", "1");
    expect(canvas).toHaveAttribute("data-black-hole-requested", "true");
    await screen.findByRole("region", { name: /Galería de cielo profundo/i });
    expect(screen.getByRole("button", { name: "Galaxias" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await screen.findByRole("dialog", { name: /Galaxia de Andrómeda/i });
  });

  it("pans the Galaxy starfield laterally with directional trail velocity unless reduced motion is enabled", async () => {
    mockUseReducedMotion.mockReturnValue(true);
    const { rerender } = renderHero();
    const galaxy = await screen.findByTestId("mock-galaxy");
    expect(galaxy.dataset.panOffset).toBe("0");
    expect(galaxy.dataset.panVelocity).toBe("0");

    fireEvent.click(screen.getByRole("button", { name: "Entrar al observatorio" }));
    await screen.findByRole("button", { name: "Ir a cielo profundo" });
    expect(galaxy.dataset.panOffset).toBe("0");
    expect(galaxy.dataset.panVelocity).toBe("0");

    fireEvent.click(screen.getByRole("button", { name: "Ir a cielo profundo" }));
    await screen.findByRole("button", { name: "Volver a Saturno" });
    expect(galaxy.dataset.panOffset).toBe("0");
    expect(galaxy.dataset.panVelocity).toBe("0");

    fireEvent.click(screen.getByRole("button", { name: "Volver a Saturno" }));
    await screen.findByRole("button", { name: "Ir a cielo profundo" });

    mockUseReducedMotion.mockReturnValue(false);
    rerender(
      <LiveAnnouncerProvider>
        <ObservatoryHero />
      </LiveAnnouncerProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Ir a cielo profundo" }));
    await waitFor(() => {
      expect(Number(galaxy.dataset.panOffset)).toBeGreaterThan(0);
      expect(Number(galaxy.dataset.panVelocity)).toBeGreaterThan(0);
    });
  });

  it("reverses trail velocity when panning back from deep sky to Saturn", async () => {
    mockUseReducedMotion.mockReturnValue(true);
    const { rerender } = renderHero();
    const galaxy = await screen.findByTestId("mock-galaxy");
    fireEvent.click(screen.getByRole("button", { name: "Entrar al observatorio" }));
    await screen.findByRole("button", { name: "Ir a cielo profundo" });
    fireEvent.click(screen.getByRole("button", { name: "Ir a cielo profundo" }));
    await screen.findByRole("button", { name: "Volver a Saturno" });

    mockUseReducedMotion.mockReturnValue(false);
    rerender(
      <LiveAnnouncerProvider>
        <ObservatoryHero />
      </LiveAnnouncerProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Volver a Saturno" }));
    await waitFor(() => expect(Number(galaxy.dataset.panVelocity)).toBeLessThan(0));
  });

  it("ignores legacy original model overrides", async () => {
    mockSearchParams.mockReturnValue(new URLSearchParams("models=original"));
    vi.stubEnv("NEXT_PUBLIC_OBSERVATORY_MODEL_SOURCE", "original");
    try {
      renderHero();
      expect(await screen.findByTestId("mock-starfield-canvas")).not.toHaveAttribute(
        "data-model-source",
        "original",
      );
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("keeps Galaxy starfield calm without warp or pan sliding during Earth-to-Saturn launch", async () => {
    renderHero();
    const galaxy = await screen.findByTestId("mock-galaxy");
    const canvas = await screen.findByTestId("mock-starfield-canvas");

    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
    fireEvent.click(screen.getByRole("button", { name: "Entrar al observatorio" }));

    let elapsedFrames = 0;
    for (const targetFrame of [40, 110, 170]) {
      while (elapsedFrames < targetFrame) {
        act(() => {
          vi.advanceTimersByTime(16);
        });
        elapsedFrames++;
      }

      const intro = Number(canvas.dataset.intro);
      expect(intro).toBeGreaterThan(0);
      expect(intro).toBeLessThan(1);
      expect(galaxy.dataset.warpIntensity).toBe("0");
      expect(galaxy.dataset.panOffset).toBe("0");
      expect(galaxy.dataset.panVelocity).toBe("0");
      expect(galaxy.dataset.warpPulse).toBe("0");
    }
  });

  it("fires a radial warp pulse when diving into and returning from a gallery (skipped under reduced motion)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          items: [],
          nextCursor: null,
          facets: { categories: ["planetaria"], constellations: [] },
        }),
      ),
    );

    mockUseReducedMotion.mockReturnValue(true);
    const { rerender } = renderHero();
    const galaxy = await screen.findByTestId("mock-galaxy");
    expect(galaxy.dataset.warpPulse).toBe("0");

    fireEvent.click(screen.getByRole("button", { name: "Entrar al observatorio" }));
    await screen.findByRole("button", { name: "Ver fotos de planetas" });

    mockUseReducedMotion.mockReturnValue(false);
    rerender(
      <LiveAnnouncerProvider>
        <ObservatoryHero />
      </LiveAnnouncerProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Ver fotos de planetas" }));
    await screen.findByRole("region", { name: /Galería de planetario/i });
    expect(galaxy.dataset.warpPulse).toBe("1");
    expect(galaxy.dataset.direction).toBe("forward");

    fireEvent.click(screen.getByRole("button", { name: /Volver a Saturno/i }));
    await waitFor(() => expect(screen.queryByRole("region", { name: /Galería de/i })).toBeNull());
    expect(galaxy.dataset.warpPulse).toBe("2");
    expect(galaxy.dataset.direction).toBe("backward");

    mockUseReducedMotion.mockReturnValue(true);
    rerender(
      <LiveAnnouncerProvider>
        <ObservatoryHero />
      </LiveAnnouncerProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Ver fotos de planetas" }));
    await screen.findByRole("region", { name: /Galería de planetario/i });
    expect(galaxy.dataset.warpPulse).toBe("2");
  });

  it("flies Saturn-to-Gargantua smoothly behind the frosted gallery when switching realms with motion enabled", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          items: [],
          nextCursor: null,
          facets: { categories: ["planetaria"], constellations: [] },
        }),
      ),
    );

    mockUseReducedMotion.mockReturnValue(true);
    const { rerender } = renderHero();
    const galaxy = await screen.findByTestId("mock-galaxy");
    const canvas = await screen.findByTestId("mock-starfield-canvas");
    fireEvent.click(screen.getByRole("button", { name: "Entrar al observatorio" }));
    fireEvent.click(await screen.findByRole("button", { name: "Ver fotos de planetas" }));
    await screen.findByRole("region", { name: /Galería de planetario/i });

    mockUseReducedMotion.mockReturnValue(false);
    rerender(
      <LiveAnnouncerProvider>
        <ObservatoryHero />
      </LiveAnnouncerProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Ir a Cielo profundo/i }));
    await waitFor(() => {
      expect(canvas).toHaveAttribute("data-paused", "false");
      expect(Number(canvas.dataset.scrollProgress)).toBeGreaterThan(0);
      expect(Number(canvas.dataset.scrollProgress)).toBeLessThan(1);
      expect(Number(galaxy.dataset.panVelocity)).toBeGreaterThan(0);
    });
  });

  it("supports ArrowRight/ArrowLeft keyboard and wheel navigation between Saturn and deep sky while ignoring them on Earth or inside galleries", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          items: [],
          nextCursor: null,
          facets: { categories: ["cielo-profundo"], constellations: [] },
        }),
      ),
    );

    mockUseReducedMotion.mockReturnValue(true);
    renderHero();
    const canvas = await screen.findByTestId("mock-starfield-canvas");

    // Earth stays immune to keyboard/wheel navigation
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.wheel(window, { deltaY: 120 });
    expect(canvas).toHaveAttribute("data-intro", "0");

    fireEvent.click(screen.getByRole("button", { name: "Entrar al observatorio" }));
    await screen.findByRole("button", { name: "Ir a cielo profundo" });

    // ArrowRight flies from Saturn -> deep sky
    fireEvent.keyDown(window, { key: "ArrowRight" });
    await waitFor(() => expect(canvas).toHaveAttribute("data-scroll-progress", "1"));

    // Inside gallery, ArrowLeft must NOT fly back to Saturn
    fireEvent.click(screen.getByRole("button", { name: "Ver fotos de cielo profundo" }));
    await screen.findByRole("region", { name: /Galería de cielo profundo/i });
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(canvas).toHaveAttribute("data-scroll-progress", "1");

    // Close gallery, then ArrowLeft flies from deep sky -> Saturn
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("region", { name: /Galería de/i })).toBeNull());
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    await waitFor(() => expect(canvas).toHaveAttribute("data-scroll-progress", "0"));

    // Wheel scroll advances from Saturn -> deep sky
    fireEvent.wheel(window, { deltaY: 120 });
    await waitFor(() => expect(canvas).toHaveAttribute("data-scroll-progress", "1"));
  });

  it("handles estelaris:navigate-sector header events by flying to the target sector and opening its gallery", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          items: [],
          nextCursor: null,
          facets: { categories: ["cielo-profundo"], constellations: [] },
        }),
      ),
    );

    mockUseReducedMotion.mockReturnValue(true);
    renderHero();
    const canvas = await screen.findByTestId("mock-starfield-canvas");

    act(() => dispatchEstelarisNavigateSector("cielo-profundo"));

    await waitFor(() => expect(canvas).toHaveAttribute("data-scroll-progress", "1"));
    await screen.findByRole("region", { name: /Galería de cielo profundo/i });
  });
});
