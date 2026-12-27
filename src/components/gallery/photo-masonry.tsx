"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { getConstellationNameEs } from "@/lib/astro/coordinates";
import type { CelestialCategoryId } from "@/lib/observatory/catalog-preview";
import type { PublishedPhotoCardDto } from "@/lib/schemas/photos";

export type MasonryAnimateFrom = "bottom" | "top" | "left" | "right" | "center" | "random" | "none";
export type MasonryHoverEffect = "zoom" | "lift" | "tilt" | "none";
export type MasonryCaptionMode = "hover" | "always" | "none";

export interface PhotoMasonryProps {
  readonly photos: readonly PublishedPhotoCardDto[];
  readonly realm: CelestialCategoryId;
  readonly onSelectPhoto: (photo: PublishedPhotoCardDto, triggerEl: HTMLElement | null) => void;
  readonly onReorder?: (photos: PublishedPhotoCardDto[]) => void;
  readonly columnWidth?: number;
  readonly gap?: number;
  readonly radius?: number;
  readonly animateFrom?: MasonryAnimateFrom;
  readonly stagger?: number;
  readonly duration?: number;
  readonly bounce?: number;
  readonly blurToFocus?: boolean;
  readonly hoverEffect?: MasonryHoverEffect;
  readonly focusOnHover?: boolean;
  readonly captions?: MasonryCaptionMode;
  readonly parallax?: number;
  readonly draggable?: boolean;
  readonly revealOnScroll?: boolean;
  readonly isModalOpen?: boolean;
}

interface Grid {
  count: number;
  size: number;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Tile extends Rect {
  id: string;
  photo: PublishedPhotoCardDto;
}

interface Layout {
  tiles: Tile[];
  height: number;
  columnCount: number;
}

interface Spring {
  x: number;
  y: number;
  s: number;
  vx: number;
  vy: number;
  vs: number;
  tx: number;
  ty: number;
  w: number;
  h: number;
  shown: boolean;
  dragging: boolean;
  blur: boolean;
  reveal: number;
  start: number;
}

interface Ghost {
  id: string;
  photo: PublishedPhotoCardDto;
  x: number;
  y: number;
  s: number;
  w: number;
  h: number;
}

interface Drag {
  id: string;
  pointerId: number;
  startX: number;
  startY: number;
  offsetX: number;
  offsetY: number;
  active: boolean;
  moved: boolean;
}

const DEFAULT_ASPECT = 0.67;
const FALLBACK_CONTAINER_WIDTH = 1024;
const DIRECTIONS = ["bottom", "top", "left", "right"] as const;
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function aspectOf(photo: PublishedPhotoCardDto): number {
  const variant = photo.thumbVariant ?? photo.webVariant;
  const width = variant?.width ?? 0;
  const height = variant?.height ?? 0;
  if (width > 0 && height > 0) {
    return clamp(height / width, 0.45, 2.2);
  }
  return DEFAULT_ASPECT;
}

function gridOf(width: number, columnWidth: number, gap: number): Grid {
  const minCols = width >= 340 ? 2 : 1;
  const count = Math.max(minCols, Math.floor((width + gap) / (Math.max(40, columnWidth) + gap)));
  const size = Math.max(1, (width - gap * (count - 1)) / count);
  return { count, size };
}

function place(
  heights: number[],
  photo: PublishedPhotoCardDto,
  grid: Grid,
  gap: number,
  commit: boolean,
): Rect {
  let column = 0;
  let top = Infinity;
  for (let col = 0; col < grid.count; col += 1) {
    const colHeight = heights[col] ?? 0;
    if (colHeight < top - 0.5) {
      top = colHeight;
      column = col;
    }
  }

  const w = grid.size;
  const h = Math.max(1, Math.round(w * aspectOf(photo)));
  if (commit) {
    heights[column] = top + h + gap;
  }

  return {
    x: Math.round(column * (grid.size + gap)),
    y: Math.round(top),
    w,
    h,
  };
}

function layoutOf(
  list: readonly PublishedPhotoCardDto[],
  width: number,
  columnWidth: number,
  gap: number,
): Layout {
  const grid = gridOf(width, columnWidth, gap);
  const heights = new Array<number>(grid.count).fill(0);

  const tiles: Tile[] = list.map((photo) => ({
    id: photo.id,
    photo,
    ...place(heights, photo, grid, gap, true),
  }));

  return {
    tiles,
    height: Math.max(0, Math.max(...heights, 0) - gap),
    columnCount: grid.count,
  };
}

function slotsFor(
  others: readonly PublishedPhotoCardDto[],
  dragged: PublishedPhotoCardDto,
  width: number,
  columnWidth: number,
  gap: number,
): Array<{ x: number; y: number }> {
  const grid = gridOf(width, columnWidth, gap);
  const heights = new Array<number>(grid.count).fill(0);
  const slots: Array<{ x: number; y: number }> = [];

  for (let index = 0; index <= others.length; index += 1) {
    const slot = place(heights, dragged, grid, gap, false);
    slots.push({ x: slot.x + slot.w / 2, y: slot.y + slot.h / 2 });
    const other = others[index];
    if (other) {
      place(heights, other, grid, gap, true);
    }
  }

  return slots;
}

function scrollerOf(element: HTMLElement | null): HTMLElement | null {
  let node = element?.parentElement ?? null;
  while (node && node !== document.body && node !== document.documentElement) {
    const overflow = getComputedStyle(node).overflowY;
    if (
      (overflow === "auto" || overflow === "scroll" || overflow === "overlay") &&
      node.scrollHeight > node.clientHeight
    ) {
      return node;
    }
    node = node.parentElement;
  }
  return null;
}

function buildSubtitle(photo: PublishedPhotoCardDto): string | null {
  const primaryConstellation = photo.constellations[0]
    ? getConstellationNameEs(photo.constellations[0])
    : null;
  const parts = [photo.primaryObjectLabel, primaryConstellation].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : null;
}

function activateTileBatch(
  batch: Array<{ id: string; spring: Spring }>,
  options: {
    readonly animateFrom: MasonryAnimateFrom;
    readonly stagger: number;
    readonly blurToFocus: boolean;
    readonly reducedMotion: boolean;
    readonly rootWidth: number;
    readonly rootHeight: number;
    readonly paint: (id: string, spring: Spring) => void;
    readonly kick: () => void;
  },
): void {
  if (batch.length === 0) return;

  batch.sort((a, b) => a.spring.ty - b.spring.ty || a.spring.tx - b.spring.tx);
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();

  batch.forEach(({ id, spring }, rank) => {
    spring.shown = true;
    spring.blur = options.blurToFocus;
    const distance = 48 + Math.min(spring.h, 240) * 0.25;
    spring.x = spring.tx;
    spring.y = spring.ty;
    spring.s = 0.96;

    const direction =
      options.animateFrom === "random"
        ? DIRECTIONS[Math.floor(Math.random() * DIRECTIONS.length)]
        : options.animateFrom;

    if (direction === "center") {
      spring.x = options.rootWidth / 2 - spring.w / 2;
      spring.y = options.rootHeight / 2 - spring.h / 2;
      spring.s = 0.7;
    } else if (direction === "bottom") {
      spring.y += distance;
    } else if (direction === "top") {
      spring.y -= distance;
    } else if (direction === "left") {
      spring.x -= distance;
    } else if (direction === "right") {
      spring.x += distance;
    }

    spring.vx = 0;
    spring.vy = 0;
    spring.vs = 0;
    spring.reveal = 0;
    spring.start = now + Math.min(rank, 14) * options.stagger * 1000;
    options.paint(id, spring);
  });

  if (!options.reducedMotion) {
    options.kick();
  }
}

/**
 * Photo-first spring-packed Masonry wall adapted from `@react-bits/Masonry-TS-TW` (0 extra npm deps).
 * Supports zoom/lift/tilt hover effects, sibling focus dimming, scroll parallax, desktop drag reordering,
 * and click-to-open expanded group viewer modal.
 */
export function PhotoMasonry({
  photos,
  realm,
  onSelectPhoto,
  onReorder,
  columnWidth = 240,
  gap = 10,
  radius = 10,
  animateFrom = "none",
  stagger = 0.05,
  duration = 0.6,
  bounce = 0.15,
  blurToFocus = true,
  hoverEffect = "zoom",
  focusOnHover = true,
  captions = "hover",
  parallax = 0.6,
  draggable = true,
  revealOnScroll = false,
  isModalOpen = false,
}: PhotoMasonryProps) {
  const reducedMotion = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const nodesRef = useRef(new Map<string, HTMLLIElement>());
  const springsRef = useRef(new Map<string, Spring>());
  const engineRef = useRef({ raf: 0, last: 0 });
  const prevColumnCountRef = useRef<number | null>(null);
  const previousRef = useRef(
    new Map<string, { photo: PublishedPhotoCardDto; w: number; h: number }>(),
  );
  const ghostsRef = useRef(new Map<string, HTMLDivElement>());
  const dragRef = useRef<Drag | null>(null);
  const suppressRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);
  const observerRef = useRef<IntersectionObserver | null>(null);
  const layoutHeightRef = useRef(0);

  const [widthState, setWidthState] = useState<{ measured: boolean; width: number }>({
    measured: false,
    width: FALLBACK_CONTAINER_WIDTH,
  });
  const [orderState, setOrderState] = useState<{ photosKey: string; ids: string[] } | null>(null);
  const [ghosts, setGhosts] = useState<Ghost[]>([]);

  const safeGap = Math.max(0, gap);
  const safeStagger = Math.max(0, stagger);
  const safeDuration = Math.max(0.05, duration);
  const safeBounce = clamp(bounce, 0, 0.9);
  const effectiveParallax = reducedMotion ? 0 : clamp(parallax, 0, 1);

  const photosKey = useMemo(() => photos.map((item) => item.id).join("\u0000"), [photos]);

  const ordered = useMemo(() => {
    if (!orderState || orderState.photosKey !== photosKey) {
      return photos;
    }
    const byId = new Map(photos.map((item) => [item.id, item]));
    const list = orderState.ids
      .filter((id) => byId.has(id))
      .map((id) => byId.get(id) as PublishedPhotoCardDto);
    for (const item of photos) {
      if (!orderState.ids.includes(item.id)) {
        list.push(item);
      }
    }
    return list;
  }, [orderState, photos, photosKey]);

  const layout = useMemo(
    () => layoutOf(ordered, widthState.width, columnWidth, safeGap),
    [columnWidth, ordered, safeGap, widthState.width],
  );

  const settingsRef = useRef({
    animateFrom,
    stagger: safeStagger,
    duration: safeDuration,
    bounce: safeBounce,
    blurToFocus,
    hoverEffect,
    focusOnHover,
    draggable,
    revealOnScroll,
    isModalOpen,
    reducedMotion,
    onReorder,
  });
  const orderedRef = useRef(ordered);
  const layoutParamsRef = useRef({
    width: widthState.width,
    columnWidth,
    gap: safeGap,
    photosKey,
  });

  useIsoLayoutEffect(() => {
    settingsRef.current = {
      animateFrom,
      stagger: safeStagger,
      duration: safeDuration,
      bounce: safeBounce,
      blurToFocus,
      hoverEffect,
      focusOnHover,
      draggable,
      revealOnScroll,
      isModalOpen,
      reducedMotion,
      onReorder,
    };
    orderedRef.current = ordered;
    layoutParamsRef.current = {
      width: widthState.width,
      columnWidth,
      gap: safeGap,
      photosKey,
    };
  }, [
    animateFrom,
    blurToFocus,
    columnWidth,
    draggable,
    focusOnHover,
    hoverEffect,
    isModalOpen,
    onReorder,
    ordered,
    photosKey,
    reducedMotion,
    revealOnScroll,
    safeBounce,
    safeDuration,
    safeGap,
    safeStagger,
    widthState.width,
  ]);

  const paintRef = useRef<(id: string, spring: Spring) => void>(() => {});
  const kickRef = useRef<() => void>(() => {});

  useIsoLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;

    const measureInitial = () => {
      const next = Math.round(root.getBoundingClientRect().width);
      setWidthState({
        measured: true,
        width: next > 0 ? next : FALLBACK_CONTAINER_WIDTH,
      });
    };

    measureInitial();
    if (typeof ResizeObserver === "undefined") {
      return undefined;
    }

    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const next = Math.round(entry.contentRect.width);
      if (next > 0) {
        setWidthState({ measured: true, width: next });
      }
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  useIsoLayoutEffect(() => {
    const paint = (id: string, spring: Spring) => {
      const node = nodesRef.current.get(id);
      if (!node) return;
      if (!spring.shown) {
        node.style.opacity = "0";
        return;
      }

      const t = spring.reveal;
      const eased = 1 - (1 - t) ** 3;
      const scale = spring.s + (1 - spring.s) * eased;

      node.style.opacity = String(t < 1 ? clamp(eased * 1.15, 0, 1) : 1);
      node.style.transform = `translate3d(${spring.x.toFixed(2)}px, ${spring.y.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;

      if (spring.blur && t < 1) {
        const blurPx = (1 - eased) * 8;
        node.style.filter = blurPx > 0.2 ? `blur(${blurPx.toFixed(1)}px)` : "";
      } else {
        spring.blur = false;
        if (node.style.filter) node.style.filter = "";
      }
    };

    const frame = (now: number) => {
      const engine = engineRef.current;
      engine.raf = 0;
      const dt = clamp((now - engine.last) / 1000, 0.001, 0.05);
      engine.last = now;
      const s = settingsRef.current;
      const stiffness = 170 + (1 - s.bounce) * 180;
      const damping = Math.max(2 * Math.sqrt(stiffness) + 4, 24);
      let active = false;

      springsRef.current.forEach((spring, id) => {
        if (!spring.shown) return;
        if (spring.dragging) {
          paint(id, spring);
          return;
        }
        if (now < spring.start) {
          active = true;
          return;
        }

        const ax = (spring.tx - spring.x) * stiffness - spring.vx * damping;
        const ay = (spring.ty - spring.y) * stiffness - spring.vy * damping;
        const as = (1 - spring.s) * stiffness - spring.vs * damping;

        spring.vx += ax * dt;
        spring.vy += ay * dt;
        spring.vs += as * dt;
        spring.x += spring.vx * dt;
        spring.y += spring.vy * dt;
        spring.s += spring.vs * dt;

        const resting =
          Math.abs(spring.x - spring.tx) < 0.25 &&
          Math.abs(spring.y - spring.ty) < 0.25 &&
          Math.abs(spring.s - 1) < 0.002 &&
          Math.abs(spring.vx) + Math.abs(spring.vy) < 0.5 &&
          Math.abs(spring.vs) < 0.01;

        if (resting) {
          spring.x = spring.tx;
          spring.y = spring.ty;
          spring.s = 1;
          spring.vx = 0;
          spring.vy = 0;
          spring.vs = 0;
        } else {
          active = true;
        }

        if (spring.reveal < 1) {
          spring.reveal = clamp((now - spring.start) / (s.duration * 1000), 0, 1);
          if (spring.reveal < 1) active = true;
        }

        paint(id, spring);
      });

      if (active) {
        engine.raf = requestAnimationFrame(frame);
      }
    };

    const kick = () => {
      const engine = engineRef.current;
      if (engine.raf || typeof window === "undefined") return;
      engine.last = performance.now();
      engine.raf = requestAnimationFrame(frame);
    };

    paintRef.current = paint;
    kickRef.current = kick;

    const currentEngine = engineRef.current;
    return () => {
      if (currentEngine.raf) {
        cancelAnimationFrame(currentEngine.raf);
        currentEngine.raf = 0;
      }
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
      }
    };
  }, []);

  // Track departing tiles for optional ghost fade-out animation
  useIsoLayoutEffect(() => {
    const previous = previousRef.current;
    const live = new Set(ordered.map((p) => p.id));
    const leaving: Ghost[] = [];

    previous.forEach((entry, id) => {
      if (live.has(id)) return;
      const spring = springsRef.current.get(id);
      previous.delete(id);
      springsRef.current.delete(id);
      if (!spring?.shown || settingsRef.current.reducedMotion) return;
      leaving.push({
        id,
        photo: entry.photo,
        x: spring.x,
        y: spring.y,
        s: spring.s,
        w: entry.w,
        h: entry.h,
      });
    });

    if (leaving.length > 0 && typeof HTMLElement !== "undefined") {
      setGhosts((current) => [...current.filter((ghost) => !live.has(ghost.id)), ...leaving]);
    }
  }, [ordered]);

  useEffect(() => {
    if (ghosts.length === 0) return undefined;

    ghosts.forEach((ghost) => {
      const node = ghostsRef.current.get(ghost.id);
      if (!node || node.getAttribute("data-leaving")) return;
      node.setAttribute("data-leaving", "");

      if (typeof node.animate !== "function" || settingsRef.current.reducedMotion) {
        setGhosts((current) => current.filter((entry) => entry.id !== ghost.id));
        return;
      }

      const from = `translate3d(${ghost.x}px, ${ghost.y}px, 0) scale(${ghost.s})`;
      const to = `translate3d(${ghost.x + ghost.w * 0.03}px, ${ghost.y + ghost.h * 0.03}px, 0) scale(${ghost.s * 0.92})`;
      const animation = node.animate(
        [
          { transform: from, opacity: 1 },
          { transform: to, opacity: 0 },
        ],
        { duration: 260, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" },
      );
      animation.finished
        .then(() => {
          setGhosts((current) => current.filter((entry) => entry.id !== ghost.id));
        })
        .catch(() => {
          setGhosts((current) => current.filter((entry) => entry.id !== ghost.id));
        });
    });

    return undefined;
  }, [ghosts]);

  // Synchronize tile positions and trigger entrance reveals only after measuring container width
  useIsoLayoutEffect(() => {
    if (!widthState.measured) return;

    const root = rootRef.current;
    const s = settingsRef.current;
    const skipEntrance = s.reducedMotion || s.animateFrom === "none";
    const columnCountChanged =
      prevColumnCountRef.current !== null && prevColumnCountRef.current !== layout.columnCount;
    const toRevealImmediate: Array<{ id: string; spring: Spring }> = [];
    const pendingScrollReveal: HTMLLIElement[] = [];

    layoutHeightRef.current = layout.height;

    for (const tile of layout.tiles) {
      const node = nodesRef.current.get(tile.id);
      let spring = springsRef.current.get(tile.id);

      if (!spring) {
        spring = {
          x: tile.x,
          y: tile.y,
          s: 1,
          vx: 0,
          vy: 0,
          vs: 0,
          tx: tile.x,
          ty: tile.y,
          w: tile.w,
          h: tile.h,
          shown: skipEntrance,
          dragging: false,
          blur: false,
          reveal: skipEntrance ? 1 : 0,
          start: 0,
        };
        springsRef.current.set(tile.id, spring);

        if (node) {
          node.style.transform = `translate3d(${tile.x}px, ${tile.y}px, 0)`;
          node.style.opacity = skipEntrance ? "1" : "0";
          node.style.filter = "";
        }
        if (!skipEntrance) {
          if (s.revealOnScroll && node && typeof IntersectionObserver !== "undefined") {
            pendingScrollReveal.push(node);
          } else {
            toRevealImmediate.push({ id: tile.id, spring });
          }
        }
      } else {
        spring.tx = tile.x;
        spring.ty = tile.y;
        spring.w = tile.w;
        spring.h = tile.h;
        if (!spring.dragging && (skipEntrance || columnCountChanged)) {
          spring.x = tile.x;
          spring.y = tile.y;
          spring.s = 1;
          spring.vx = 0;
          spring.vy = 0;
          spring.vs = 0;
          if (skipEntrance) {
            spring.shown = true;
            spring.reveal = 1;
            spring.blur = false;
          }
          if (node) {
            node.style.transform = `translate3d(${tile.x}px, ${tile.y}px, 0)`;
            node.style.opacity = spring.shown ? "1" : "0";
            node.style.filter = "";
          }
        } else if (!spring.shown && node) {
          if (s.revealOnScroll && typeof IntersectionObserver !== "undefined") {
            pendingScrollReveal.push(node);
          } else {
            toRevealImmediate.push({ id: tile.id, spring });
          }
        }
      }

      previousRef.current.set(tile.id, { photo: tile.photo, w: tile.w, h: tile.h });
    }

    prevColumnCountRef.current = layout.columnCount;

    if (root) {
      root.style.height = `${layout.height}px`;
    }

    observerRef.current?.disconnect();
    observerRef.current = null;

    if (toRevealImmediate.length > 0) {
      activateTileBatch(toRevealImmediate, {
        animateFrom: s.animateFrom,
        stagger: s.stagger,
        blurToFocus: s.blurToFocus,
        reducedMotion: s.reducedMotion,
        rootWidth: root?.clientWidth ?? widthState.width,
        rootHeight: root?.clientHeight ?? layout.height,
        paint: paintRef.current,
        kick: kickRef.current,
      });
    }

    if (pendingScrollReveal.length > 0 && typeof IntersectionObserver !== "undefined") {
      const observer = new IntersectionObserver(
        (entries) => {
          const visibleBatch: Array<{ id: string; spring: Spring }> = [];
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const id = entry.target.getAttribute("data-id");
            if (!id) continue;
            const spring = springsRef.current.get(id);
            observer.unobserve(entry.target);
            if (spring && !spring.shown) {
              visibleBatch.push({ id, spring });
            }
          }
          if (visibleBatch.length > 0) {
            const currentSettings = settingsRef.current;
            const currentRoot = rootRef.current;
            activateTileBatch(visibleBatch, {
              animateFrom: currentSettings.animateFrom,
              stagger: currentSettings.stagger,
              blurToFocus: currentSettings.blurToFocus,
              reducedMotion: currentSettings.reducedMotion,
              rootWidth: currentRoot?.clientWidth ?? layoutParamsRef.current.width,
              rootHeight: currentRoot?.clientHeight ?? layoutHeightRef.current,
              paint: paintRef.current,
              kick: kickRef.current,
            });
          }
        },
        {
          root: scrollerOf(root),
          rootMargin: "0px 0px 48px 0px",
          threshold: 0.05,
        },
      );
      observerRef.current = observer;
      for (const node of pendingScrollReveal) {
        observer.observe(node);
      }

      if (!s.reducedMotion && springsRef.current.size > 0) {
        kickRef.current();
      }

      return () => {
        observer.disconnect();
        if (observerRef.current === observer) {
          observerRef.current = null;
        }
      };
    }

    if (!s.reducedMotion && springsRef.current.size > 0) {
      kickRef.current();
    }
    return undefined;
  }, [layout, reducedMotion, revealOnScroll, widthState.measured, widthState.width]);

  // Scroll-linked inner image parallax across scrollable containers
  useEffect(() => {
    const clearParallax = () => {
      nodesRef.current.forEach((node) => {
        const layer = node.querySelector<HTMLElement>("[data-parallax]");
        if (layer) layer.style.transform = "";
      });
    };

    if (!effectiveParallax || !widthState.measured) {
      clearParallax();
      return undefined;
    }

    let raf = 0;
    const scroller = scrollerOf(rootRef.current);

    const update = () => {
      raf = 0;
      const frame = scroller
        ? scroller.getBoundingClientRect()
        : { top: 0, bottom: window.innerHeight };
      const top = Math.max(frame.top, 0);
      const bottom = Math.min(frame.bottom, window.innerHeight);
      const center = (top + bottom) / 2;

      nodesRef.current.forEach((node) => {
        const layer = node.querySelector<HTMLElement>("[data-parallax]");
        if (!layer) return;
        const rect = node.getBoundingClientRect();
        if (rect.bottom < top - 200 || rect.top > bottom + 200) return;
        const reach = effectiveParallax * 0.2 * rect.height;
        const shift = clamp(
          -(rect.top + rect.height / 2 - center) * effectiveParallax * 0.25,
          -reach,
          reach,
        );
        const scale = (1 + effectiveParallax * 0.4 + 0.002).toFixed(3);
        layer.style.transform = `translate3d(0, ${shift.toFixed(2)}px, 0) scale(${scale})`;
      });
    };

    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", schedule, { capture: true, passive: true });
    window.addEventListener("resize", schedule, { passive: true });

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", schedule, { capture: true });
      window.removeEventListener("resize", schedule);
    };
  }, [effectiveParallax, layout, widthState.measured]);

  const setDimmed = (activeId: string | null) => {
    nodesRef.current.forEach((node, id) => {
      if (activeId && id !== activeId) {
        node.setAttribute("data-dimmed", "");
      } else {
        node.removeAttribute("data-dimmed");
      }
    });
  };

  const dragHandlersRef = useRef<{
    move: (event: PointerEvent) => void;
    finish: () => void;
  } | null>(null);

  useEffect(() => {
    const moveDrag = (event: PointerEvent) => {
      const drag = dragRef.current;
      const root = rootRef.current;
      if (!drag || !root || event.pointerId !== drag.pointerId) return;

      if (!drag.active) {
        if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 6) return;
        const spring = springsRef.current.get(drag.id);
        if (!spring?.shown) return;
        drag.active = true;
        spring.dragging = true;
        spring.vx = 0;
        spring.vy = 0;
        spring.vs = 0;
        nodesRef.current.get(drag.id)?.setAttribute("data-dragging", "");
        root.setAttribute("data-dragging", "");
        setDimmed(null);
      }

      const rect = root.getBoundingClientRect();
      const spring = springsRef.current.get(drag.id);
      if (!spring) return;

      spring.x = event.clientX - rect.left - drag.offsetX;
      spring.y = event.clientY - rect.top - drag.offsetY;
      spring.s = 1;
      paintRef.current(drag.id, spring);

      const list = orderedRef.current;
      const dragged = list.find((item) => item.id === drag.id);
      const grid = layoutParamsRef.current;
      if (!dragged || !grid.width) return;

      const others = list.filter((item) => item.id !== drag.id);
      const slots = slotsFor(others, dragged, grid.width, grid.columnWidth, grid.gap);
      const cx = spring.x + spring.w / 2;
      const cy = spring.y + spring.h / 2;
      const current = list.indexOf(dragged);
      const currentSlot = slots[current];
      if (!currentSlot) return;

      let best = current;
      let nearest = Math.hypot(currentSlot.x - cx, currentSlot.y - cy);
      const threshold = nearest * 0.8 - 6;

      slots.forEach((slot, index) => {
        const distance = Math.hypot(slot.x - cx, slot.y - cy);
        if (distance < nearest && distance < threshold) {
          nearest = distance;
          best = index;
        }
      });

      if (best === current) return;
      const ids = others.map((item) => item.id);
      ids.splice(best, 0, drag.id);
      drag.moved = true;
      setOrderState({ photosKey: grid.photosKey, ids });
    };

    const finishDrag = () => {
      const drag = dragRef.current;
      const handlers = dragHandlersRef.current;
      if (handlers) {
        window.removeEventListener("pointermove", handlers.move);
        window.removeEventListener("pointerup", handlers.finish);
        window.removeEventListener("pointercancel", handlers.finish);
      }
      dragRef.current = null;
      if (!drag?.active) return;

      const spring = springsRef.current.get(drag.id);
      if (spring) spring.dragging = false;
      nodesRef.current.get(drag.id)?.removeAttribute("data-dragging");
      rootRef.current?.removeAttribute("data-dragging");

      suppressRef.current = true;
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
      }
      suppressTimerRef.current = window.setTimeout(() => {
        suppressRef.current = false;
        suppressTimerRef.current = null;
      }, 0);

      kickRef.current();
      if (drag.moved) {
        settingsRef.current.onReorder?.([...orderedRef.current]);
      }
    };

    dragHandlersRef.current = { move: moveDrag, finish: finishDrag };

    return () => {
      window.removeEventListener("pointermove", moveDrag);
      window.removeEventListener("pointerup", finishDrag);
      window.removeEventListener("pointercancel", finishDrag);
      dragHandlersRef.current = null;
    };
  }, []);

  const handlePointerDown = (event: ReactPointerEvent<HTMLElement>, id: string) => {
    const s = settingsRef.current;
    if (!s.draggable || s.isModalOpen || event.button !== 0 || event.pointerType === "touch") {
      return;
    }
    const root = rootRef.current;
    const spring = springsRef.current.get(id);
    const handlers = dragHandlersRef.current;
    if (!root || !spring || !handlers) return;

    const rect = root.getBoundingClientRect();
    dragRef.current = {
      id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      offsetX: event.clientX - rect.left - spring.x,
      offsetY: event.clientY - rect.top - spring.y,
      active: false,
      moved: false,
    };

    window.addEventListener("pointermove", handlers.move);
    window.addEventListener("pointerup", handlers.finish);
    window.addEventListener("pointercancel", handlers.finish);
  };

  const handlePointerEnter = (id: string) => {
    if (settingsRef.current.focusOnHover && !dragRef.current?.active) {
      setDimmed(id);
    }
  };

  const handlePointerLeave = (event: ReactPointerEvent<HTMLElement>) => {
    if (settingsRef.current.focusOnHover) {
      setDimmed(null);
    }
    event.currentTarget.style.removeProperty("--masonry-tilt-x");
    event.currentTarget.style.removeProperty("--masonry-tilt-y");
  };

  const handlePointerMoveTilt = (event: ReactPointerEvent<HTMLElement>) => {
    if (settingsRef.current.hoverEffect !== "tilt" || dragRef.current?.active) return;
    const card = event.currentTarget;
    const rect = card.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (event.clientX - rect.left) / rect.width - 0.5;
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    card.style.setProperty("--masonry-tilt-x", `${(-py * 10).toFixed(2)}deg`);
    card.style.setProperty("--masonry-tilt-y", `${(px * 10).toFixed(2)}deg`);
  };

  const handleTileClick = (
    event: ReactMouseEvent<HTMLAnchorElement>,
    photo: PublishedPhotoCardDto,
  ) => {
    if (suppressRef.current) {
      event.preventDefault();
      return;
    }
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    onSelectPhoto(photo, event.currentTarget);
  };

  const mode = hoverEffect;
  const captionMode = captions;

  return (
    <div
      ref={rootRef}
      data-hover={mode}
      className="group/masonry relative w-full"
      style={
        {
          height: layout.height,
          opacity: widthState.measured ? 1 : 0,
          "--masonry-radius": `${Math.max(0, radius)}px`,
        } as CSSProperties
      }
    >
      <ul
        aria-label={
          realm === "planetaria"
            ? "Galería fotográfica de planetario"
            : "Galería fotográfica de cielo profundo"
        }
        className="relative m-0 h-full w-full list-none p-0"
      >
        {layout.tiles.map((tile, tileIndex) => {
          const { photo } = tile;
          const imageVariant = photo.thumbVariant ?? photo.webVariant;
          const subtitle = buildSubtitle(photo);
          const detailHref = `/capturas/${photo.slug}?desde=${realm}`;

          return (
            <li
              key={photo.id}
              data-id={tile.id}
              ref={(node) => {
                if (node) nodesRef.current.set(tile.id, node);
                else nodesRef.current.delete(tile.id);
              }}
              style={{
                width: tile.w,
                height: tile.h,
              }}
              className="group/item absolute top-0 left-0 will-change-transform data-[dragging]:z-10"
            >
              <a
                href={detailHref}
                data-card=""
                draggable={false}
                aria-label={captionMode === "none" ? photo.title : undefined}
                onClick={(event) => handleTileClick(event, photo)}
                onPointerDown={(event) => handlePointerDown(event, tile.id)}
                onPointerEnter={() => handlePointerEnter(tile.id)}
                onPointerLeave={handlePointerLeave}
                onPointerMove={handlePointerMoveTilt}
                className="group/card focus-visible:ring-ring bg-card ring-border/80 hover:ring-primary/55 relative block h-full w-full [transform:perspective(900px)_rotateX(var(--masonry-tilt-x,0deg))_rotateY(var(--masonry-tilt-y,0deg))_translateY(var(--masonry-lift,0px))_scale(var(--masonry-scale,1))] cursor-pointer overflow-hidden rounded-[var(--masonry-radius,10px)] ring-1 outline-none select-none [-webkit-tap-highlight-color:transparent] [transition:transform_0.5s_cubic-bezier(0.2,0.8,0.2,1),box-shadow_0.5s_cubic-bezier(0.2,0.8,0.2,1),opacity_0.35s_ease] group-data-[dimmed]/item:opacity-35 group-data-[dragging]/item:cursor-grabbing group-data-[dragging]/item:shadow-[0_34px_60px_-26px_rgba(0,0,0,0.6)] group-data-[dragging]/item:[--masonry-scale:1.05] group-data-[hover=lift]/masonry:group-hover/item:shadow-[0_22px_40px_-22px_rgba(0,0,0,0.55)] group-data-[hover=lift]/masonry:group-hover/item:[--masonry-lift:-6px] group-data-[hover=lift]/masonry:group-hover/item:[--masonry-scale:1.02] group-data-[hover=tilt]/masonry:[transition:transform_0.25s_cubic-bezier(0.2,0.8,0.2,1),box-shadow_0.5s_cubic-bezier(0.2,0.8,0.2,1),opacity_0.35s_ease] group-data-[hover=tilt]/masonry:group-hover/item:shadow-[0_26px_44px_-24px_rgba(0,0,0,0.55)] group-data-[hover=tilt]/masonry:group-hover/item:[--masonry-scale:1.03] focus-visible:ring-2"
              >
                <span
                  data-media=""
                  className="relative isolate block h-full w-full overflow-hidden rounded-[var(--masonry-radius,10px)]"
                >
                  <span data-parallax="" className="absolute inset-0 block">
                    {imageVariant ? (
                      // eslint-disable-next-line @next/next/no-img-element -- Pre-optimized R2 CDN WebP variant with explicit aspect ratio
                      <img
                        src={imageVariant.url}
                        alt={photo.title}
                        width={imageVariant.width ?? Math.round(tile.w)}
                        height={imageVariant.height ?? Math.round(tile.h)}
                        loading={tileIndex < 16 ? "eager" : "lazy"}
                        draggable={false}
                        className="pointer-events-none block h-full w-full object-cover select-none [-webkit-user-drag:none] [transition:transform_0.8s_cubic-bezier(0.2,0.8,0.2,1)] group-data-[hover=zoom]/masonry:group-hover/item:[transform:scale(1.07)]"
                      />
                    ) : (
                      <div className="text-muted-foreground flex h-full w-full items-center justify-center px-3 text-center text-xs">
                        {photo.title}
                      </div>
                    )}
                  </span>

                  {captionMode !== "none" && (
                    <span
                      data-mode={captionMode}
                      className="text-foreground pointer-events-none absolute right-0 bottom-0 left-0 flex flex-col gap-0.5 bg-[linear-gradient(180deg,transparent_0%,rgba(16,17,20,0.52)_42%,rgba(16,17,20,0.94)_100%)] px-3.5 pt-10 pb-3 [transition:opacity_0.35s_ease,transform_0.5s_cubic-bezier(0.2,0.8,0.2,1)] data-[mode=hover]:translate-y-1.5 data-[mode=hover]:opacity-0 data-[mode=hover]:group-hover/item:translate-y-0 data-[mode=hover]:group-hover/item:opacity-100 data-[mode=hover]:group-focus-visible/card:translate-y-0 data-[mode=hover]:group-focus-visible/card:opacity-100"
                    >
                      <span className="font-display text-foreground line-clamp-1 text-sm font-normal tracking-wide">
                        {photo.title}
                      </span>
                      {subtitle && (
                        <span className="type-telemetry text-muted-foreground line-clamp-1 text-[11px]">
                          {subtitle}
                        </span>
                      )}
                    </span>
                  )}
                </span>
              </a>
            </li>
          );
        })}
      </ul>

      {ghosts.map((ghost) => {
        const ghostVariant = ghost.photo.thumbVariant ?? ghost.photo.webVariant;
        return (
          <div
            key={`ghost-${ghost.id}`}
            ref={(node) => {
              if (node) ghostsRef.current.set(ghost.id, node);
              else ghostsRef.current.delete(ghost.id);
            }}
            aria-hidden="true"
            style={{
              width: ghost.w,
              height: ghost.h,
              transform: `translate3d(${ghost.x}px, ${ghost.y}px, 0) scale(${ghost.s})`,
            }}
            className="bg-card pointer-events-none absolute top-0 left-0 overflow-hidden rounded-[var(--masonry-radius,10px)]"
          >
            {ghostVariant && (
              // eslint-disable-next-line @next/next/no-img-element -- Leaving ghost copy during Masonry filter transition
              <img
                src={ghostVariant.url}
                alt=""
                draggable={false}
                className="block h-full w-full object-cover"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
