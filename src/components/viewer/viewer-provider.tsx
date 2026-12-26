"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useLiveAnnouncer } from "@/components/a11y/live-announcer";
import { useViewportZoom } from "@/hooks/use-viewport-zoom";
import type { CelestialCategoryId } from "@/lib/observatory/catalog-preview";
import {
  getPhotoMediaKindLabelEs,
  type PublicPhotoVariantDto,
  type PublishedPhotoDetailDto,
} from "@/lib/schemas/photos";

export type ViewerImageQuality = "web" | "full";

export interface ViewerSlide {
  readonly id: string;
  readonly isPrimary: boolean;
  readonly kindLabel: string;
  readonly title: string;
  readonly caption: string | null;
  readonly url: string;
  readonly thumbUrl: string | null;
  readonly width: number | null;
  readonly height: number | null;
  readonly isAnimated: boolean;
}

interface ViewerContextValue {
  readonly photo: PublishedPhotoDetailDto;
  readonly activeVariant: PublicPhotoVariantDto | null;
  readonly hasFullVariant: boolean;
  readonly quality: ViewerImageQuality;
  readonly setQuality: (nextQuality: ViewerImageQuality) => void;
  readonly slides: readonly ViewerSlide[];
  readonly activeSlideIndex: number;
  readonly activeSlide: ViewerSlide | null;
  readonly hasMultipleSlides: boolean;
  readonly selectSlide: (index: number) => void;
  readonly nextSlide: () => void;
  readonly prevSlide: () => void;
  readonly isGifPaused: boolean;
  readonly toggleGifPaused: () => void;
  readonly isHudOpen: boolean;
  readonly toggleHud: () => void;
  readonly zoom: ReturnType<typeof useViewportZoom>;
  readonly handleZoomIn: () => void;
  readonly handleZoomOut: () => void;
  readonly handleResetZoom: () => void;
  readonly onExploreObject?: (query: string, realm: CelestialCategoryId) => void;
  readonly headingLevel: "h1" | "h2";
}

const ViewerContext = createContext<ViewerContextValue | null>(null);

export interface ViewerProviderProps {
  readonly photo: PublishedPhotoDetailDto;
  readonly children: ReactNode;
  readonly onExploreObject?: (query: string, realm: CelestialCategoryId) => void;
  readonly headingLevel?: "h1" | "h2";
}

/**
 * Compound state provider coordinating zoom/pan, Web/Original resolution switching,
 * companion group slides, and HUD panel visibility.
 */
export function ViewerProvider({
  photo,
  children,
  onExploreObject,
  headingLevel = "h1",
}: ViewerProviderProps) {
  const { announce } = useLiveAnnouncer();
  const zoom = useViewportZoom({
    minScale: 1,
    maxScale: 6,
    step: 0.5,
    doubleZoomScale: 2.5,
  });

  const webVariant = useMemo(
    () =>
      photo.variants.find((item) => item.kind === "web") ??
      photo.webVariant ??
      photo.variants.find((item) => item.kind === "thumb") ??
      photo.thumbVariant ??
      null,
    [photo],
  );

  const fullVariant = useMemo(
    () => photo.variants.find((item) => item.kind === "full") ?? null,
    [photo],
  );

  const hasFullVariant = Boolean(fullVariant);
  const [quality, setQualityState] = useState<ViewerImageQuality>(
    webVariant ? "web" : fullVariant ? "full" : "web",
  );
  const [isHudOpen, setIsHudOpen] = useState(true);
  const [activeSlideIndexState, setActiveSlideIndexState] = useState(0);
  const [isGifPaused, setIsGifPaused] = useState(false);

  const activeVariant =
    quality === "full" && fullVariant ? fullVariant : (webVariant ?? fullVariant);

  const slides = useMemo<ViewerSlide[]>(() => {
    const primarySlide: ViewerSlide = {
      id: "primary",
      isPrimary: true,
      kindLabel: "Principal",
      title: photo.title,
      caption: null,
      url: activeVariant?.url ?? "",
      thumbUrl: photo.thumbVariant?.url ?? activeVariant?.url ?? null,
      width: activeVariant?.width ?? null,
      height: activeVariant?.height ?? null,
      isAnimated: false,
    };

    const companionSlides: ViewerSlide[] = (photo.media ?? []).map((item) => {
      const kindLabel = getPhotoMediaKindLabelEs(item.kind);
      return {
        id: item.id,
        isPrimary: false,
        kindLabel,
        title: item.title?.trim() || kindLabel,
        caption: item.caption,
        url: item.url,
        thumbUrl: item.thumbUrl,
        width: item.width,
        height: item.height,
        isAnimated: item.isAnimated,
      };
    });

    return [primarySlide, ...companionSlides];
  }, [activeVariant, photo.media, photo.thumbVariant, photo.title]);

  const activeSlideIndex = Math.min(activeSlideIndexState, Math.max(0, slides.length - 1));
  const activeSlide = slides[activeSlideIndex] ?? null;
  const hasMultipleSlides = slides.length > 1;
  const resetZoom = zoom.reset;

  const selectSlide = useCallback(
    (index: number) => {
      if (slides.length === 0) return;
      const normalized = ((index % slides.length) + slides.length) % slides.length;
      setActiveSlideIndexState(normalized);
      setIsGifPaused(false);
      resetZoom();
      const target = slides[normalized];
      if (target) {
        announce(`Elemento ${normalized + 1} de ${slides.length}: ${target.title}`);
      }
    },
    [announce, resetZoom, slides],
  );

  const nextSlide = useCallback(() => {
    if (slides.length < 2) return;
    selectSlide(activeSlideIndex + 1);
  }, [activeSlideIndex, selectSlide, slides.length]);

  const prevSlide = useCallback(() => {
    if (slides.length < 2) return;
    selectSlide(activeSlideIndex - 1);
  }, [activeSlideIndex, selectSlide, slides.length]);

  const toggleGifPaused = useCallback(() => {
    const next = !isGifPaused;
    setIsGifPaused(next);
    announce(next ? "Animación GIF en pausa" : "Animación GIF en reproducción");
  }, [announce, isGifPaused]);

  const setQuality = useCallback(
    (nextQuality: ViewerImageQuality) => {
      if (nextQuality === "full" && !fullVariant) return;
      setQualityState(nextQuality);
      announce(
        nextQuality === "full"
          ? "Resolución original activada"
          : "Resolución web optimizada activada",
      );
    },
    [announce, fullVariant],
  );

  const toggleHud = useCallback(() => {
    const next = !isHudOpen;
    setIsHudOpen(next);
    announce(next ? "Ficha técnica HUD visible" : "Ficha técnica HUD oculta");
  }, [announce, isHudOpen]);

  const handleZoomIn = useCallback(() => {
    zoom.zoomIn();
    const nextPercent = Math.round(Math.min(6, zoom.scale + 0.5) * 100);
    announce(`Zoom ${nextPercent} %`);
  }, [announce, zoom]);

  const handleZoomOut = useCallback(() => {
    zoom.zoomOut();
    const nextPercent = Math.round(Math.max(1, zoom.scale - 0.5) * 100);
    announce(`Zoom ${nextPercent} %`);
  }, [announce, zoom]);

  const handleResetZoom = useCallback(() => {
    zoom.reset();
    announce("Vista restablecida al 100 %");
  }, [announce, zoom]);

  const value = useMemo<ViewerContextValue>(
    () => ({
      photo,
      activeVariant,
      hasFullVariant,
      quality,
      setQuality,
      slides,
      activeSlideIndex,
      activeSlide,
      hasMultipleSlides,
      selectSlide,
      nextSlide,
      prevSlide,
      isGifPaused,
      toggleGifPaused,
      isHudOpen,
      toggleHud,
      zoom,
      handleZoomIn,
      handleZoomOut,
      handleResetZoom,
      onExploreObject,
      headingLevel,
    }),
    [
      activeSlide,
      activeSlideIndex,
      activeVariant,
      handleResetZoom,
      handleZoomIn,
      handleZoomOut,
      hasFullVariant,
      hasMultipleSlides,
      headingLevel,
      isGifPaused,
      isHudOpen,
      nextSlide,
      onExploreObject,
      photo,
      prevSlide,
      quality,
      selectSlide,
      setQuality,
      slides,
      toggleGifPaused,
      toggleHud,
      zoom,
    ],
  );

  return <ViewerContext.Provider value={value}>{children}</ViewerContext.Provider>;
}

/**
 * Reads the active `ViewerProvider` context, throwing clearly if mounted outside it.
 */
export function useViewer(): ViewerContextValue {
  const ctx = useContext(ViewerContext);
  if (!ctx) {
    throw new Error("useViewer must be used within a ViewerProvider");
  }
  return ctx;
}
