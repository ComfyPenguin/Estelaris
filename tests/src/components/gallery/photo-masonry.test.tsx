import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PhotoMasonry } from "@/components/gallery/photo-masonry";
import type { PublishedPhotoCardDto } from "@/lib/schemas/photos";

const mockUseReducedMotion = vi.fn(() => false);

vi.mock("@/hooks/use-reduced-motion", () => ({
  useReducedMotion: () => mockUseReducedMotion(),
}));

const PORTRAIT_GROUP_PHOTO: PublishedPhotoCardDto = {
  id: "demo-m42",
  slug: "nebulosa-orion-m42",
  title: "Gran Nebulosa de Orión",
  description: "Región central de Orión.",
  capturedAt: "2026-12-09T23:00:00Z",
  publishedAt: "2026-12-10T21:00:00Z",
  exposureTotalSeconds: 10800,
  subframeCount: 36,
  subframeSeconds: 300,
  filtersSummary: "L-eXtreme",
  raDeg: 83.82,
  decDeg: -5.39,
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
    sizeBytes: 42000,
  },
  webVariant: null,
};

const LANDSCAPE_SINGLE_PHOTO: PublishedPhotoCardDto = {
  ...PORTRAIT_GROUP_PHOTO,
  id: "demo-m31",
  slug: "galaxia-andromeda-m31",
  title: "Galaxia de Andrómeda",
  primaryObjectLabel: "M31",
  primaryCategory: "galaxias",
  constellations: ["And"],
  mediaCount: 1,
  hasAnimatedMedia: false,
  thumbVariant: {
    kind: "thumb",
    url: "https://cdn-dev.polaris.andypr.dev/public/photos/demo-m31/thumb.webp",
    mimeType: "image/webp",
    width: 1200,
    height: 675,
    sizeBytes: 48000,
  },
};

describe("PhotoMasonry", () => {
  afterEach(() => {
    mockUseReducedMotion.mockReturnValue(false);
  });

  it("packs tiles using natural aspect ratios without corner group badges and triggers onSelectPhoto on plain click", () => {
    const onSelectPhoto = vi.fn();

    render(
      <PhotoMasonry
        photos={[PORTRAIT_GROUP_PHOTO, LANDSCAPE_SINGLE_PHOTO]}
        realm="cielo-profundo"
        onSelectPhoto={onSelectPhoto}
      />,
    );

    const list = screen.getByRole("list", { name: /Galería fotográfica/i });
    expect(list).toBeInTheDocument();

    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);

    const portraitHeight = Number.parseFloat((items[0] as HTMLElement).style.height || "0");
    const landscapeHeight = Number.parseFloat((items[1] as HTMLElement).style.height || "0");
    expect(portraitHeight).toBeGreaterThan(landscapeHeight * 1.5);

    const orionLink = screen.getByRole("link", { name: /Gran Nebulosa de Orión/i });
    expect(orionLink).toHaveAttribute("href", "/capturas/nebulosa-orion-m42?desde=cielo-profundo");

    const m31Link = screen.getByRole("link", { name: /Galaxia de Andrómeda/i });
    expect(m31Link).toHaveAttribute("href", "/capturas/galaxia-andromeda-m31?desde=cielo-profundo");
    expect(m31Link.querySelector("[data-group-badge]")).toBeNull();
    expect(orionLink.querySelector("[data-group-badge]")).toBeNull();

    fireEvent.click(orionLink, { button: 0, ctrlKey: true });
    expect(onSelectPhoto).not.toHaveBeenCalled();

    fireEvent.click(orionLink, { button: 0, metaKey: true });
    expect(onSelectPhoto).not.toHaveBeenCalled();

    fireEvent.click(orionLink, { button: 0 });
    expect(onSelectPhoto).toHaveBeenCalledTimes(1);
    expect(onSelectPhoto).toHaveBeenCalledWith(PORTRAIT_GROUP_PHOTO, orionLink);
  });

  it("handles reduced motion and dynamic item filtering without WAAPI animate crashes in jsdom", () => {
    mockUseReducedMotion.mockReturnValue(true);

    const { rerender } = render(
      <PhotoMasonry
        photos={[PORTRAIT_GROUP_PHOTO, LANDSCAPE_SINGLE_PHOTO]}
        realm="cielo-profundo"
        onSelectPhoto={vi.fn()}
      />,
    );

    expect(screen.getAllByRole("listitem")).toHaveLength(2);

    rerender(
      <PhotoMasonry
        photos={[PORTRAIT_GROUP_PHOTO]}
        realm="cielo-profundo"
        onSelectPhoto={vi.fn()}
      />,
    );

    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByRole("link", { name: /Gran Nebulosa de Orión/i })).toBeInTheDocument();
  });

  it("dims sibling tiles on focusOnHover and restores on pointerLeave", () => {
    render(
      <PhotoMasonry
        photos={[PORTRAIT_GROUP_PHOTO, LANDSCAPE_SINGLE_PHOTO]}
        realm="cielo-profundo"
        focusOnHover
        onSelectPhoto={vi.fn()}
      />,
    );

    const items = screen.getAllByRole("listitem");
    const firstLink = screen.getByRole("link", { name: /Gran Nebulosa de Orión/i });

    fireEvent.pointerEnter(firstLink);
    expect(items[0]).not.toHaveAttribute("data-dimmed");
    expect(items[1]).toHaveAttribute("data-dimmed");

    fireEvent.pointerLeave(firstLink);
    expect(items[0]).not.toHaveAttribute("data-dimmed");
    expect(items[1]).not.toHaveAttribute("data-dimmed");
  });

  it("applies scroll parallax transforms to [data-parallax] when enabled and disables under reduced motion", () => {
    const { container, rerender } = render(
      <PhotoMasonry
        photos={[PORTRAIT_GROUP_PHOTO, LANDSCAPE_SINGLE_PHOTO]}
        realm="cielo-profundo"
        parallax={0.6}
        onSelectPhoto={vi.fn()}
      />,
    );

    const layers = container.querySelectorAll<HTMLElement>("[data-parallax]");
    expect(layers).toHaveLength(2);
    expect(layers[0]!.style.transform).toContain("scale(");

    mockUseReducedMotion.mockReturnValue(true);
    rerender(
      <PhotoMasonry
        photos={[PORTRAIT_GROUP_PHOTO, LANDSCAPE_SINGLE_PHOTO]}
        realm="cielo-profundo"
        parallax={0.6}
        onSelectPhoto={vi.fn()}
      />,
    );

    const reducedLayers = container.querySelectorAll<HTMLElement>("[data-parallax]");
    expect(reducedLayers[0]!.style.transform).toBe("");
  });

  it("supports mouse drag reordering, suppresses trailing click after drag, and ignores touch drags", () => {
    const onSelectPhoto = vi.fn();
    const { container } = render(
      <PhotoMasonry
        photos={[PORTRAIT_GROUP_PHOTO, LANDSCAPE_SINGLE_PHOTO]}
        realm="cielo-profundo"
        draggable
        onSelectPhoto={onSelectPhoto}
      />,
    );

    const root = container.firstElementChild as HTMLElement;
    const items = screen.getAllByRole("listitem");
    const firstLink = screen.getByRole("link", { name: /Gran Nebulosa de Orión/i });

    // Touch pointerDown must NOT start drag
    fireEvent.pointerDown(firstLink, {
      button: 0,
      pointerId: 2,
      pointerType: "touch",
      clientX: 20,
      clientY: 20,
    });
    fireEvent.pointerMove(window, { pointerId: 2, clientX: 80, clientY: 20 });
    expect(items[0]).not.toHaveAttribute("data-dragging");
    fireEvent.pointerUp(window, { pointerId: 2 });

    // Mouse drag (> 6px) activates [data-dragging], clears on pointerUp, and suppresses click
    fireEvent.pointerDown(firstLink, {
      button: 0,
      pointerId: 1,
      pointerType: "mouse",
      clientX: 20,
      clientY: 20,
    });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 60, clientY: 20 });
    expect(items[0]).toHaveAttribute("data-dragging");
    expect(root).toHaveAttribute("data-dragging");

    fireEvent.pointerUp(window, { pointerId: 1 });
    expect(items[0]).not.toHaveAttribute("data-dragging");
    expect(root).not.toHaveAttribute("data-dragging");

    fireEvent.click(firstLink, { button: 0 });
    expect(onSelectPhoto).not.toHaveBeenCalled();
  });

  it("applies hoverEffect and captions mode attributes cleanly", () => {
    const { container, rerender } = render(
      <PhotoMasonry
        photos={[PORTRAIT_GROUP_PHOTO]}
        realm="cielo-profundo"
        hoverEffect="zoom"
        captions="hover"
        onSelectPhoto={vi.fn()}
      />,
    );

    const root = container.firstElementChild as HTMLElement;
    expect(root).toHaveAttribute("data-hover", "zoom");
    expect(container.querySelector('[data-mode="hover"]')).not.toBeNull();

    rerender(
      <PhotoMasonry
        photos={[PORTRAIT_GROUP_PHOTO]}
        realm="cielo-profundo"
        hoverEffect="lift"
        captions="always"
        onSelectPhoto={vi.fn()}
      />,
    );
    expect(root).toHaveAttribute("data-hover", "lift");
    expect(container.querySelector('[data-mode="always"]')).not.toBeNull();

    rerender(
      <PhotoMasonry
        photos={[PORTRAIT_GROUP_PHOTO]}
        realm="cielo-profundo"
        captions="none"
        onSelectPhoto={vi.fn()}
      />,
    );
    expect(container.querySelector("[data-mode]")).toBeNull();
  });

  it("defers tile entrance until IntersectionObserver reports intersection when revealOnScroll is enabled", () => {
    const observed = new Set<Element>();
    const unobserved: Element[] = [];
    let ioCallback: IntersectionObserverCallback | null = null;

    class MockIntersectionObserver implements IntersectionObserver {
      readonly root = null;
      readonly rootMargin = "";
      readonly scrollMargin = "";
      readonly thresholds = [0.05];
      constructor(callback: IntersectionObserverCallback) {
        ioCallback = callback;
      }
      observe(target: Element) {
        observed.add(target);
      }
      unobserve(target: Element) {
        unobserved.push(target);
      }
      disconnect() {
        observed.clear();
      }
      takeRecords(): IntersectionObserverEntry[] {
        return [];
      }
    }

    vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
    try {
      const { rerender } = render(
        <PhotoMasonry
          photos={[PORTRAIT_GROUP_PHOTO, LANDSCAPE_SINGLE_PHOTO]}
          realm="cielo-profundo"
          animateFrom="bottom"
          duration={1}
          blurToFocus
          revealOnScroll
          onSelectPhoto={vi.fn()}
        />,
      );

      const items = screen.getAllByRole("listitem");
      expect(observed.has(items[0]!)).toBe(true);
      expect(observed.has(items[1]!)).toBe(true);
      expect(items[0]!.style.opacity).toBe("0");
      expect(items[1]!.style.opacity).toBe("0");
      expect(ioCallback).not.toBeNull();

      ioCallback!(
        [
          { target: items[0]!, isIntersecting: true } as unknown as IntersectionObserverEntry,
          { target: items[1]!, isIntersecting: false } as unknown as IntersectionObserverEntry,
        ],
        {} as IntersectionObserver,
      );

      expect(unobserved).toContain(items[0]!);
      expect(items[0]!.style.transform).toContain("translate3d(");
      expect(items[0]!.style.filter).toContain("blur(");
      expect(items[1]!.style.opacity).toBe("0");

      mockUseReducedMotion.mockReturnValue(true);
      rerender(
        <PhotoMasonry
          photos={[PORTRAIT_GROUP_PHOTO, LANDSCAPE_SINGLE_PHOTO]}
          realm="cielo-profundo"
          animateFrom="bottom"
          duration={1}
          blurToFocus
          revealOnScroll
          onSelectPhoto={vi.fn()}
        />,
      );
      expect(items[0]!.style.opacity).toBe("1");
      expect(items[1]!.style.opacity).toBe("1");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
