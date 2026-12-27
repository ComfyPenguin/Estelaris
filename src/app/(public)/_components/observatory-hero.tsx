"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useLiveAnnouncer } from "@/components/a11y/live-announcer";
import { type GalleryActiveFilters } from "@/components/gallery/gallery-filters";
import { PhotoGallery } from "@/components/gallery/photo-gallery";
import { OrbitalNav } from "@/components/observatory/orbital-nav";
import { Button } from "@/components/ui/button";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import {
  type CelestialCategoryId,
  OBSERVATORY_CATEGORIES,
  getCategoryById,
  normalizeWheelDelta,
} from "@/lib/observatory/catalog-preview";
import {
  ESTELARIS_CLOSE_GALLERY_EVENT,
  ESTELARIS_NAVIGATE_SECTOR_EVENT,
  type EstelarisNavigateSectorDetail,
  dispatchEstelarisStageChange,
} from "@/lib/observatory/navigation-events";
import {
  STARFIELD_PAN_SPAN,
  computePanEnvelope,
  computeWarpIntensity,
} from "@/lib/observatory/pan-curve";
import { parsePublishedPhotosSearchParams, slugSchema } from "@/lib/schemas/photos";

const INTRO_DURATION_SECONDS = 3.8;
const DEEP_SKY_DURATION_SECONDS = 2.0;
const GALLERY_REALM_SWITCH_SECONDS = 1.45;
type Stop = 0 | 1 | 2; // Earth, Saturn, deep sky

const Galaxy = dynamic(() => import("@/components/observatory/galaxy"), { ssr: false });

const DynamicStarfieldCanvas = dynamic(
  () => import("@/components/observatory/starfield-canvas").then((mod) => mod.StarfieldCanvas),
  { ssr: false },
);

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

interface InitialStageState {
  readonly stop: Stop;
  readonly blackHole: boolean;
  readonly galleryRealm: CelestialCategoryId | null;
  readonly galleryFilters: GalleryActiveFilters;
  readonly galleryCaptureSlug: string | null;
}

function resolveStageFromSearchParams(params: URLSearchParams): InitialStageState {
  const escena = params.get("escena");
  const vista = params.get("vista");
  const tipo = params.get("tipo") ?? params.get("category");
  const rawCaptura = params.get("captura");
  const parsedCaptura = rawCaptura ? slugSchema.safeParse(rawCaptura) : null;
  const galleryCaptureSlug =
    vista === "galeria" && parsedCaptura?.success ? parsedCaptura.data : null;

  const parsed = parsePublishedPhotosSearchParams(params);
  const galleryFilters: GalleryActiveFilters = parsed.success
    ? {
        category: parsed.data.category,
        constellation: parsed.data.constellation,
        query: parsed.data.query,
      }
    : {};

  if (escena === "cielo-profundo") {
    return {
      stop: 2,
      blackHole: true,
      galleryRealm: vista === "galeria" ? "cielo-profundo" : null,
      galleryFilters,
      galleryCaptureSlug,
    };
  }

  if (escena === "planetaria") {
    return {
      stop: 1,
      blackHole: false,
      galleryRealm: vista === "galeria" ? "planetaria" : null,
      galleryFilters,
      galleryCaptureSlug,
    };
  }

  if (vista === "galeria") {
    const isPlanetary = tipo === "planetaria";
    return {
      stop: isPlanetary ? 1 : 2,
      blackHole: !isPlanetary,
      galleryRealm: isPlanetary ? "planetaria" : "cielo-profundo",
      galleryFilters,
      galleryCaptureSlug,
    };
  }

  return {
    stop: 0,
    blackHole: false,
    galleryRealm: null,
    galleryFilters,
    galleryCaptureSlug: null,
  };
}

function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

/**
 * Interactive Spanish observatory hero driving the continuous WebGL voyage:
 * Earth orbit -> Saturn (Planetario) -> Black Hole (Cielo profundo),
 * with an embedded realm-isolated gallery entering directly within the scene.
 */
export function ObservatoryHero() {
  const searchParams = useSearchParams();
  const initialStage = resolveStageFromSearchParams(new URLSearchParams(searchParams.toString()));

  const reducedMotion = useReducedMotion();
  const { announce } = useLiveAnnouncer();

  const [destination, setDestination] = useState<Stop>(initialStage.stop);
  const destinationRef = useRef<Stop>(initialStage.stop);
  const [progress, setProgress] = useState<number>(initialStage.stop);
  const progressRef = useRef<number>(initialStage.stop);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const galleryHeadingRef = useRef<HTMLHeadingElement>(null);
  const focusOnArrival = useRef(false);
  const pendingGalleryOnArrivalRef = useRef<CelestialCategoryId | null>(null);
  const isGalleryOpenRef = useRef<boolean>(initialStage.galleryRealm !== null);
  const reducedMotionRef = useRef(reducedMotion);
  const lastWheelFlightRef = useRef(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const [blackHoleRequested, setBlackHoleRequested] = useState(initialStage.blackHole);
  const [earthReady, setEarthReady] = useState(false);
  const [saturnReady, setSaturnReady] = useState(false);
  const [hoveredBody, setHoveredBody] = useState<"planetaria" | "black-hole" | null>(null);
  const [travelDirection, setTravelDirection] = useState<-1 | 1>(1);
  const [gallerySlideDirection, setGallerySlideDirection] = useState<-1 | 0 | 1>(0);
  const [warpPulse, setWarpPulse] = useState<{
    nonce: number;
    strength: number;
    direction: "forward" | "backward";
  }>({
    nonce: 0,
    strength: 0,
    direction: "forward",
  });

  const [activeGalleryRealm, setActiveGalleryRealm] = useState<CelestialCategoryId | null>(
    initialStage.galleryRealm,
  );
  const [galleryInitialFilters, setGalleryInitialFilters] = useState<GalleryActiveFilters>(
    initialStage.galleryFilters,
  );
  const [galleryCaptureSlug, setGalleryCaptureSlug] = useState<string | null>(
    initialStage.galleryCaptureSlug,
  );

  const isTraveling = progress !== destination;
  const introProgress = Math.min(progress, 1);
  const scrollProgress = Math.max(0, progress - 1);
  const isIntroActive = progress < 1;
  const isDeepSky = scrollProgress >= 0.5;
  const current = isDeepSky ? OBSERVATORY_CATEGORIES[1]! : OBSERVATORY_CATEGORIES[0]!;
  const isGalleryOpen = activeGalleryRealm !== null;
  const showEarthPoster = isIntroActive && !earthReady;
  const showSaturnPoster = !isIntroActive && !isDeepSky && !saturnReady;
  const showPoster = showEarthPoster || showSaturnPoster;

  useEffect(() => {
    destinationRef.current = destination;
  }, [destination]);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    isGalleryOpenRef.current = activeGalleryRealm !== null;
    dispatchEstelarisStageChange(activeGalleryRealm ?? "explorador");
  }, [activeGalleryRealm]);

  const triggerWarpPulse = useCallback((strength: number, direction: "forward" | "backward") => {
    if (reducedMotionRef.current) return;
    setWarpPulse((prev) => ({
      nonce: prev.nonce + 1,
      strength,
      direction,
    }));
  }, []);

  const activateGalleryOverlay = useCallback(
    (realm: CelestialCategoryId, pulseStrength: number) => {
      setGallerySlideDirection(0);
      setGalleryCaptureSlug(null);
      setGalleryInitialFilters({
        category: realm === "planetaria" ? "planetaria" : "cielo-profundo",
      });
      setActiveGalleryRealm(realm);
      isGalleryOpenRef.current = true;
      if (pulseStrength > 0) {
        triggerWarpPulse(pulseStrength, "forward");
      }
      if (typeof window !== "undefined") {
        window.history.pushState(null, "", `/?escena=${realm}&vista=galeria`);
      }
      announce(
        realm === "planetaria"
          ? "Galería de planetario abierta"
          : "Galería de cielo profundo abierta",
      );
      window.requestAnimationFrame(() => {
        galleryHeadingRef.current?.focus({ preventScroll: true });
      });
    },
    [announce, triggerWarpPulse],
  );

  useEffect(() => {
    const from = progressRef.current;
    if (from === destination) return;

    const span = Math.abs(destination - from);
    const duration = reducedMotion
      ? 180
      : isGalleryOpenRef.current
        ? 1000 * GALLERY_REALM_SWITCH_SECONDS
        : span > 1
          ? 1000 * (INTRO_DURATION_SECONDS * 0.72 + DEEP_SKY_DURATION_SECONDS * 0.85)
          : 1000 *
            (from < 1 || destination < 1 ? INTRO_DURATION_SECONDS : DEEP_SKY_DURATION_SECONDS);

    let started: number | undefined;
    let frame = 0;
    const tick = (now: number) => {
      started ??= now;
      const elapsed = clamp01((now - started) / duration);
      const next = elapsed === 1 ? destination : from + (destination - from) * elapsed;
      progressRef.current = next;
      setProgress(next);
      if (elapsed < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        const pendingRealm = pendingGalleryOnArrivalRef.current;
        pendingGalleryOnArrivalRef.current = null;
        if (pendingRealm && destination !== 0) {
          activateGalleryOverlay(pendingRealm, 0.36);
        } else {
          announce(destination === 2 ? "Cielo profundo" : "Planetario");
        }
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [activateGalleryOverlay, announce, destination, reducedMotion]);

  useEffect(() => {
    if (focusOnArrival.current && !isTraveling && !isGalleryOpen) {
      headingRef.current?.focus({ preventScroll: true });
      focusOnArrival.current = false;
    }
  }, [isGalleryOpen, isTraveling]);

  const closeGallery = useCallback(() => {
    pendingGalleryOnArrivalRef.current = null;
    setGallerySlideDirection(0);
    setActiveGalleryRealm(null);
    isGalleryOpenRef.current = false;
    setGalleryInitialFilters({});
    setGalleryCaptureSlug(null);
    triggerWarpPulse(0.32, "backward");
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", "/");
    }
    announce("Regresando a la escena orbital");
    window.requestAnimationFrame(() => {
      headingRef.current?.focus({ preventScroll: true });
    });
  }, [announce, triggerWarpPulse]);

  const openGallery = useCallback(
    (realm: CelestialCategoryId) => {
      if (isTraveling || isIntroActive) return;
      pendingGalleryOnArrivalRef.current = null;
      activateGalleryOverlay(realm, 0.46);
    },
    [activateGalleryOverlay, isIntroActive, isTraveling],
  );

  const switchGalleryRealm = useCallback(
    (nextRealm: CelestialCategoryId, nextFilters?: GalleryActiveFilters) => {
      const nextStop: Stop = nextRealm === "cielo-profundo" ? 2 : 1;
      const dir: -1 | 1 = nextStop >= progressRef.current ? 1 : -1;
      pendingGalleryOnArrivalRef.current = null;
      setGallerySlideDirection(dir);
      setTravelDirection(dir);
      if (nextRealm === "cielo-profundo") {
        setBlackHoleRequested(true);
      }
      if (reducedMotionRef.current) {
        progressRef.current = nextStop;
        setProgress(nextStop);
      }
      destinationRef.current = nextStop;
      setDestination(nextStop);

      const resolvedFilters: GalleryActiveFilters = {
        category:
          nextFilters?.category ?? (nextRealm === "planetaria" ? "planetaria" : "cielo-profundo"),
        constellation: nextFilters?.constellation,
        query: nextFilters?.query,
      };
      setGalleryCaptureSlug(null);
      setGalleryInitialFilters(resolvedFilters);
      setActiveGalleryRealm(nextRealm);
      isGalleryOpenRef.current = true;
      if (typeof window !== "undefined") {
        const params = new URLSearchParams({
          escena: nextRealm,
          vista: "galeria",
        });
        if (resolvedFilters.query) params.set("q", resolvedFilters.query);
        if (resolvedFilters.constellation)
          params.set("constellation", resolvedFilters.constellation);
        window.history.replaceState(null, "", `/?${params.toString()}`);
      }
      announce(
        nextRealm === "planetaria"
          ? "Cambiado a galería de planetario"
          : "Cambiado a galería de cielo profundo",
      );
    },
    [announce],
  );

  const travelTo = useCallback((next: Stop) => {
    if (progressRef.current !== destinationRef.current) return;
    focusOnArrival.current = true;
    setTravelDirection(next >= progressRef.current ? 1 : -1);
    if (next === 2) setBlackHoleRequested(true);
    destinationRef.current = next;
    setDestination(next);
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      pendingGalleryOnArrivalRef.current = null;
      const next = resolveStageFromSearchParams(new URLSearchParams(window.location.search));
      if (next.stop === 2) setBlackHoleRequested(true);
      if (next.stop > 0) {
        progressRef.current = next.stop;
        setProgress(next.stop);
        destinationRef.current = next.stop;
        setDestination(next.stop);
      }
      setGallerySlideDirection(0);
      setActiveGalleryRealm(next.galleryRealm);
      isGalleryOpenRef.current = next.galleryRealm !== null;
      setGalleryInitialFilters(next.galleryFilters);
      setGalleryCaptureSlug(next.galleryCaptureSlug);
    };

    const handleResetToExplorer = () => {
      pendingGalleryOnArrivalRef.current = null;
      setGallerySlideDirection(0);
      if (isGalleryOpenRef.current) {
        triggerWarpPulse(0.32, "backward");
      }
      setActiveGalleryRealm(null);
      isGalleryOpenRef.current = false;
      setGalleryInitialFilters({});
      setGalleryCaptureSlug(null);
      if (window.location.search) {
        window.history.replaceState(null, "", "/");
      }
    };

    const handleNavigateSector = (event: Event) => {
      const detail = (event as CustomEvent<EstelarisNavigateSectorDetail>).detail;
      const targetRealm = detail?.realm;
      if (!targetRealm) return;

      if (isGalleryOpenRef.current) {
        switchGalleryRealm(targetRealm);
        return;
      }

      const targetStop: Stop = targetRealm === "cielo-profundo" ? 2 : 1;
      if (progressRef.current === targetStop && destinationRef.current === targetStop) {
        activateGalleryOverlay(targetRealm, 0.46);
        return;
      }

      pendingGalleryOnArrivalRef.current = targetRealm;
      setTravelDirection(targetStop >= progressRef.current ? 1 : -1);
      if (targetStop === 2) {
        setBlackHoleRequested(true);
      }
      destinationRef.current = targetStop;
      setDestination(targetStop);
    };

    window.addEventListener("popstate", handlePopState);
    window.addEventListener(ESTELARIS_CLOSE_GALLERY_EVENT, handleResetToExplorer);
    window.addEventListener(ESTELARIS_NAVIGATE_SECTOR_EVENT, handleNavigateSector);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener(ESTELARIS_CLOSE_GALLERY_EVENT, handleResetToExplorer);
      window.removeEventListener(ESTELARIS_NAVIGATE_SECTOR_EVENT, handleNavigateSector);
    };
  }, [activateGalleryOverlay, switchGalleryRealm, triggerWarpPulse]);

  useEffect(() => {
    if (!isGalleryOpen) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        !document.querySelector('[role="dialog"]') &&
        !document.querySelector('[role="listbox"]')
      ) {
        closeGallery();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [closeGallery, isGalleryOpen]);

  useEffect(() => {
    if (isIntroActive || isGalleryOpen || isTraveling) return undefined;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isEditableKeyboardTarget(event.target)) return;
      if (document.querySelector('[role="dialog"], [role="listbox"]')) return;

      if (event.key === "ArrowRight" && destinationRef.current !== 2) {
        event.preventDefault();
        travelTo(2);
      } else if (event.key === "ArrowLeft" && destinationRef.current !== 1) {
        event.preventDefault();
        travelTo(1);
      }
    };

    const handleWheel = (event: WheelEvent) => {
      if (document.querySelector('[role="dialog"], [role="listbox"]')) return;
      const now = performance.now();
      if (now - lastWheelFlightRef.current < 420) return;
      const delta = normalizeWheelDelta(event.deltaX, event.deltaY, event.deltaMode);
      if (Math.abs(delta) < 36) return;

      if (delta > 0 && destinationRef.current !== 2) {
        lastWheelFlightRef.current = now;
        travelTo(2);
      } else if (delta < 0 && destinationRef.current !== 1) {
        lastWheelFlightRef.current = now;
        travelTo(1);
      }
    };

    const handleTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) {
        touchStartRef.current = null;
        return;
      }
      const touch = event.touches[0];
      if (!touch) return;
      touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    };

    const handleTouchEnd = (event: TouchEvent) => {
      const start = touchStartRef.current;
      touchStartRef.current = null;
      if (!start) return;
      const touch = event.changedTouches[0];
      if (!touch) return;

      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (Math.abs(dx) <= 56 || Math.abs(dx) <= Math.abs(dy) * 1.4) return;

      if (dx < 0 && destinationRef.current !== 2) {
        travelTo(2);
      } else if (dx > 0 && destinationRef.current !== 1) {
        travelTo(1);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("wheel", handleWheel, { passive: true });
    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchend", handleTouchEnd, { passive: true });
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("wheel", handleWheel);
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchend", handleTouchEnd);
    };
  }, [isGalleryOpen, isIntroActive, isTraveling, travelTo]);

  const photoCategory = isDeepSky ? "cielo profundo" : "planetas";

  const isCruisingToSaturn = !reducedMotion && introProgress > 0.04 && introProgress < 0.92;
  const saturnScrimOpacity = 1 - smoothstep(0.03, 0.2, scrollProgress);
  const deepSkyScrimOpacity = smoothstep(0.78, 0.97, scrollProgress);
  const scrollCopyOpacity = scrollProgress < 0.5 ? saturnScrimOpacity : deepSkyScrimOpacity;
  const panEnvelope = computePanEnvelope(scrollProgress, reducedMotion);
  const starfieldPanOffset = panEnvelope.panProgress * STARFIELD_PAN_SPAN;
  const starfieldPanDirection = destination === 2 ? 1 : -1;
  const starfieldPanVelocity =
    isTraveling && !isIntroActive && !reducedMotion
      ? panEnvelope.panSpeed * starfieldPanDirection
      : 0;
  const starfieldWarpIntensity = computeWarpIntensity({
    introProgress,
    scrollProgress,
    isIntroActive,
    isTraveling,
    reducedMotion,
  });

  const transition = reducedMotion
    ? { duration: 0 }
    : { duration: 0.44, ease: [0.16, 1, 0.3, 1] as const };

  const galleryCategoryMeta = activeGalleryRealm ? getCategoryById(activeGalleryRealm) : null;
  const activeBodyKind = isDeepSky ? "black-hole" : "planetaria";
  const isHoveringActiveBody =
    !isIntroActive && !isTraveling && !isGalleryOpen && hoveredBody === activeBodyKind;

  return (
    <section
      id="explorador"
      role="region"
      aria-label="Explorador orbital de categorías celestes"
      className="relative bg-black"
    >
      <div className="relative h-dvh min-h-[600px] overflow-hidden">
        <Galaxy
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          panOffset={starfieldPanOffset}
          panVelocity={starfieldPanVelocity}
          warpIntensity={starfieldWarpIntensity}
          warpPulseNonce={warpPulse.nonce}
          warpPulseStrength={warpPulse.strength}
          direction={warpPulse.direction}
          density={1.15}
          glowIntensity={0.2}
          flareIntensity={0}
          starSpeed={0}
          mouseRepulsion={false}
          clickWarp={false}
          hueShift={40}
          starSize={0.3}
          twinkleIntensity={0.16}
          speed={0.02}
          rotationSpeed={0}
          layers={3}
          mouseInteraction={false}
          intro={false}
          transparent={false}
          disableAnimation={reducedMotion || showPoster}
          dpr={1}
        />

        {/* Shared 3D WebGL stage receding smoothly when the integrated gallery opens */}
        <motion.div
          animate={
            isGalleryOpen
              ? reducedMotion
                ? { opacity: 0.82 }
                : { opacity: isTraveling ? 0.94 : 0.86, scale: 1.085 }
              : { opacity: 1, scale: 1 }
          }
          transition={
            reducedMotion
              ? { duration: 0 }
              : {
                  duration: isGalleryOpen ? 0.58 : 0.44,
                  ease: [0.16, 1, 0.3, 1],
                }
          }
          className="absolute inset-0 will-change-transform"
        >
          <DynamicStarfieldCanvas
            introProgress={introProgress}
            isIntroActive={isIntroActive}
            scrollProgress={scrollProgress}
            blackHoleRequested={blackHoleRequested}
            paused={reducedMotion || showPoster || (isGalleryOpen && !isTraveling)}
            reducedMotion={reducedMotion}
            onEarthReadyChange={setEarthReady}
            onSaturnReadyChange={setSaturnReady}
            onBodyHoverChange={setHoveredBody}
            onSceneClick={
              isIntroActive || isTraveling || isGalleryOpen
                ? undefined
                : () => openGallery(current.id)
            }
          />
          {showEarthPoster && (
            <picture className="pointer-events-none absolute inset-0 bg-black">
              <source media="(max-aspect-ratio: 3/5)" srcSet="/earth-mobile.webp" />
              <source media="(aspect-ratio < 1/1)" srcSet="/earth-tablet.webp" />
              <source media="(min-aspect-ratio: 2/1)" srcSet="/earth-wide.webp" />
              <img
                src="/earth.webp"
                alt="Planeta Tierra desde órbita baja con luces nocturnas y la Luna al fondo"
                width={1440}
                height={810}
                fetchPriority="high"
                className="h-full w-full object-cover object-[75%_80%] portrait:object-[78%_76%]"
              />
            </picture>
          )}
          {showSaturnPoster && (
            <picture className="pointer-events-none absolute inset-0 bg-black">
              <source media="(max-aspect-ratio: 3/5)" srcSet="/saturn-mobile.webp" />
              <source media="(aspect-ratio < 1/1)" srcSet="/saturn-tablet.webp" />
              <source media="(min-aspect-ratio: 2/1)" srcSet="/saturn-wide.webp" />
              <img
                src="/saturn.webp"
                alt="Saturno a contraluz con sus anillos de hielo"
                width={1440}
                height={810}
                fetchPriority="high"
                className="h-full w-full object-cover object-[83.5%_78%] portrait:object-[81%_88%]"
              />
            </picture>
          )}
        </motion.div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(0,0,0,0.55),transparent_65%)] mask-[linear-gradient(180deg,transparent_24%,black_38%)]"
          style={{ opacity: isGalleryOpen ? 0 : saturnScrimOpacity }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(0deg,rgba(0,0,0,0.92)_20%,transparent_54%)] md:bg-[radial-gradient(ellipse_at_100%_75%,rgba(0,0,0,0.72),transparent_55%)]"
          style={{ opacity: isGalleryOpen ? 0 : deepSkyScrimOpacity }}
        />

        <div
          hidden={isGalleryOpen}
          className="pointer-events-none relative z-10 mx-auto flex h-full max-w-7xl flex-col justify-between px-4 pt-20 pb-6 sm:px-8 sm:pt-24 sm:pb-8"
        >
          {/* Asymmetric off-center editorial copy kept clear of Earth, Saturn, Black Hole, and Sun */}
          {isIntroActive ? (
            <div className="mt-24 mb-auto flex max-w-md flex-col items-start text-left sm:mt-20 md:my-auto md:pt-12">
              <div
                className={`flex flex-col items-start transition-all duration-500 ${
                  isCruisingToSaturn
                    ? "pointer-events-none -translate-y-1.5 scale-[0.96] opacity-0"
                    : "translate-y-0 scale-100 opacity-100"
                }`}
              >
                <h1 className="font-display text-foreground type-display text-2xl leading-[1.18] font-normal sm:text-4xl">
                  Del observatorio terrestre al cielo profundo
                </h1>
                <p className="text-muted-foreground type-body mt-4 max-w-sm text-sm sm:text-base">
                  El viaje al observatorio comienza en la órbita terrestre.
                </p>
              </div>
              <div className="pointer-events-auto mt-6 flex items-center gap-3">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isTraveling}
                  onClick={() => travelTo(1)}
                  className="border-primary/50 bg-card/65 hover:bg-accent text-primary hover:text-foreground backdrop-blur-xl"
                >
                  {isTraveling ? "En tránsito a Saturno…" : "Entrar al observatorio"}
                </Button>
              </div>
            </div>
          ) : (
            <div
              style={{ opacity: scrollCopyOpacity }}
              className={`flex max-w-md flex-col items-start text-left transition-opacity duration-200 ${
                isDeepSky
                  ? "mt-auto mb-4 md:mb-[7dvh] md:ml-auto md:max-w-[38vw] md:items-end md:text-right max-[23rem]:[&_p]:text-xs max-[23rem]:[&_p]:tracking-normal"
                  : "mt-24 mb-auto sm:mt-20 md:my-auto md:pt-14"
              }`}
            >
              <motion.div
                key={current.id}
                initial={reducedMotion ? false : { opacity: 0, x: travelDirection * 22 }}
                animate={{ opacity: 1, x: 0 }}
                transition={transition}
                className={`flex flex-col items-start ${isDeepSky ? "md:items-end" : ""}`}
              >
                <h1
                  ref={headingRef}
                  tabIndex={-1}
                  className={`font-display text-foreground type-display font-normal uppercase focus:outline-none focus-visible:outline-none ${
                    isDeepSky
                      ? "text-[clamp(1.625rem,8.5vw,2.25rem)] max-md:leading-tight md:text-5xl"
                      : "text-4xl sm:text-5xl"
                  }`}
                >
                  {current.title}
                </h1>
                <p className="text-muted-foreground mt-1.5 text-sm font-medium tracking-wide">
                  {current.subtitle}
                </p>
              </motion.div>

              <div
                className={`pointer-events-auto mt-5 flex flex-wrap items-center gap-3 ${
                  isDeepSky ? "md:justify-end" : ""
                }`}
              >
                <button
                  type="button"
                  disabled={isTraveling}
                  onClick={() => openGallery(current.id)}
                  className={`bg-primary text-primary-foreground hover:bg-foreground inline-flex min-h-11 items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold shadow-sm transition-all duration-150 ${
                    isHoveringActiveBody
                      ? "ring-primary/50 ring-offset-background ring-2 ring-offset-2"
                      : ""
                  }`}
                >
                  <span>{`Ver fotos de ${photoCategory}`}</span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {!isIntroActive && (
            <div className="pointer-events-none flex items-center justify-center">
              <OrbitalNav
                scrollProgress={scrollProgress}
                isDeepSky={isDeepSky}
                isTraveling={isTraveling}
                reducedMotion={reducedMotion}
                onSelectStop={(stop) => travelTo(stop)}
              />
            </div>
          )}
        </div>

        {/* Continuous in-scene animated gallery overlay with dedicated non-scrolling frosted backdrop */}
        <AnimatePresence>
          {activeGalleryRealm && galleryCategoryMeta && (
            <motion.div
              key="gallery-backdrop"
              aria-hidden="true"
              initial={reducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: isTraveling && !reducedMotion ? 0.62 : 1 }}
              exit={{
                opacity: 0,
                transition: reducedMotion ? { duration: 0 } : { duration: 0.24 },
              }}
              transition={reducedMotion ? { duration: 0 } : { duration: 0.36, ease: "easeOut" }}
              className="bg-background/44 pointer-events-none fixed inset-0 z-30 backdrop-blur-md"
            />
          )}
          {activeGalleryRealm && galleryCategoryMeta && (
            <motion.div
              key="gallery-scroll-shell"
              role="region"
              aria-label={
                activeGalleryRealm === "planetaria"
                  ? "Galería de planetario"
                  : "Galería de cielo profundo"
              }
              initial={reducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{
                opacity: 0,
                transition: reducedMotion ? { duration: 0 } : { duration: 0.22 },
              }}
              transition={reducedMotion ? { duration: 0 } : { duration: 0.28, ease: "easeOut" }}
              className="fixed inset-0 z-30 overflow-y-auto"
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeGalleryRealm}
                  initial={
                    reducedMotion
                      ? false
                      : gallerySlideDirection !== 0
                        ? { opacity: 0, x: gallerySlideDirection * 44, scale: 0.985 }
                        : { opacity: 0, y: 18, scale: 0.968 }
                  }
                  animate={{ opacity: 1, x: 0, scale: 1, y: 0 }}
                  exit={
                    reducedMotion
                      ? { opacity: 0 }
                      : gallerySlideDirection !== 0
                        ? {
                            opacity: 0,
                            x: -gallerySlideDirection * 32,
                            scale: 0.985,
                            transition: { duration: 0.22, ease: "easeIn" },
                          }
                        : {
                            opacity: 0,
                            y: 12,
                            scale: 0.98,
                            transition: { duration: 0.2, ease: "easeIn" },
                          }
                  }
                  transition={
                    reducedMotion ? { duration: 0 } : { duration: 0.38, ease: [0.16, 1, 0.3, 1] }
                  }
                  className="mx-auto max-w-[1520px] space-y-4 px-3 pt-18 pb-14 sm:px-6 sm:pt-20"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={closeGallery}
                        className="bg-card/65 rounded-full backdrop-blur-xl"
                      >
                        <ArrowLeft className="size-4" aria-hidden="true" />
                        <span>
                          {activeGalleryRealm === "planetaria"
                            ? "Volver a Saturno"
                            : "Volver a cielo profundo"}
                        </span>
                      </Button>

                      <h2
                        ref={galleryHeadingRef}
                        tabIndex={-1}
                        className="font-display text-foreground type-display text-xl font-normal uppercase text-shadow-[0_1px_10px_rgba(16,17,20,0.75)] focus:outline-none focus-visible:outline-none sm:text-2xl"
                      >
                        {galleryCategoryMeta.title}
                      </h2>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        switchGalleryRealm(
                          activeGalleryRealm === "planetaria" ? "cielo-profundo" : "planetaria",
                        )
                      }
                      className="group bg-card/65 rounded-full backdrop-blur-xl"
                    >
                      {activeGalleryRealm === "cielo-profundo" && (
                        <ArrowLeft
                          className="size-4 transition-transform duration-200 group-hover:-translate-x-0.5"
                          aria-hidden="true"
                        />
                      )}
                      <span>
                        {activeGalleryRealm === "planetaria"
                          ? "Ir a Cielo profundo"
                          : "Ir a Planetario"}
                      </span>
                      {activeGalleryRealm === "planetaria" && (
                        <ArrowRight
                          className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      )}
                    </Button>
                  </div>

                  <PhotoGallery
                    key={activeGalleryRealm}
                    realm={activeGalleryRealm}
                    initialFilters={galleryInitialFilters}
                    initialCaptureSlug={galleryCaptureSlug}
                    onSwitchRealm={switchGalleryRealm}
                    onClose={closeGallery}
                  />
                </motion.div>
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
