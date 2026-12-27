"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type TouchEvent,
} from "react";
import { useViewportZoom } from "@/hooks/use-viewport-zoom";

type Gesture =
  | { kind: "swipe" | "pan"; x: number; y: number; startX: number; startY: number; moved: boolean }
  | { kind: "pinch"; distance: number; scale: number };

interface PointerDrag {
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  dragged: boolean;
}

const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_DISTANCE_PX = 36;
const CLICK_TOGGLE_DEBOUNCE_MS = 350;
const TOUCH_CLICK_GUARD_MS = 500;
const TAP_SLOP_PX = 12;
const DRAG_SLOP_PX = 5;

function isInteractiveTarget(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest("button, a"));
}

export function useViewerGestures(
  view: string,
  zoomable: boolean,
  aspect: number,
  stepView: (step: number) => void,
) {
  const ref = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const pointerDrag = useRef<PointerDrag | null>(null);
  const suppressNextClick = useRef(false);
  const lastTap = useRef<{ time: number; x: number; y: number } | null>(null);
  const lastTouchAt = useRef(0);
  const lastClickToggleAt = useRef(0);
  const [isAnimating, setIsAnimating] = useState(false);
  const [prevView, setPrevView] = useState(view);
  if (prevView !== view) {
    setPrevView(view);
    setIsAnimating(false);
  }
  const zoom = useViewportZoom({ resetKey: view });
  const { scale, zoomAtPoint, panBy, setViewportSize, toggleDoubleZoom, reset } = zoom;

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    gesture.current = null;
    pointerDrag.current = null;
    suppressNextClick.current = false;
    lastTap.current = null;
    const measure = () => {
      const rect = element.getBoundingClientRect();
      const width = element.clientWidth || rect.width;
      const height = element.clientHeight || rect.height;
      setViewportSize({
        width,
        height,
        contentWidth: Math.min(width, height * aspect),
        contentHeight: Math.min(height, width / aspect),
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [aspect, view, setViewportSize]);

  useEffect(() => {
    const element = ref.current;
    if (!element || !zoomable) return;

    const zoomAt = (nextScale: number, x: number, y: number) => {
      const rect = element.getBoundingClientRect();
      element.focus({ preventScroll: true });
      zoomAtPoint(nextScale, x - rect.left, y - rect.top);
    };

    function wheel(event: WheelEvent) {
      // Leave plain wheel events untouched so page and modal scrolling are never hijacked.
      // Trackpad pinch gestures arrive as wheel events with ctrlKey=true.
      if (!event.deltaY || (!event.ctrlKey && !event.metaKey)) return;
      event.preventDefault();
      setIsAnimating(false);
      const delta = event.deltaMode === 0 ? event.deltaY : event.deltaY * 16;
      zoomAt(scale * Math.exp(-delta * 0.01), event.clientX, event.clientY);
    }

    function move(event: globalThis.TouchEvent) {
      const start = gesture.current;
      const a = event.touches[0];
      const b = event.touches[1];
      if (!start || !a || start.kind === "swipe") return;
      if (event.cancelable) event.preventDefault();
      setIsAnimating(false);
      if (start.kind === "pinch" && b) {
        const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        zoomAt(
          (start.scale * distance) / start.distance,
          (a.clientX + b.clientX) / 2,
          (a.clientY + b.clientY) / 2,
        );
      } else if (start.kind === "pan") {
        panBy(a.clientX - start.x, a.clientY - start.y);
        const moved =
          start.moved || Math.hypot(a.clientX - start.startX, a.clientY - start.startY) >= 10;
        gesture.current = {
          kind: "pan",
          x: a.clientX,
          y: a.clientY,
          startX: start.startX,
          startY: start.startY,
          moved,
        };
      }
    }

    // React registers wheel and touchmove passively. Only cancel gestures handled here.
    element.addEventListener("wheel", wheel, { passive: false });
    element.addEventListener("touchmove", move, { passive: false });
    return () => {
      element.removeEventListener("wheel", wheel);
      element.removeEventListener("touchmove", move);
    };
  }, [zoomable, scale, zoomAtPoint, panBy]);

  function onTouchStart(event: TouchEvent) {
    lastTouchAt.current = Date.now();
    if (isInteractiveTarget(event.target)) {
      gesture.current = null;
      return;
    }
    const a = event.touches[0];
    const b = event.touches[1];
    if (zoomable && a && b && event.touches.length === 2) {
      lastTap.current = null;
      gesture.current = {
        kind: "pinch",
        scale,
        distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
      };
    } else if (a && event.touches.length === 1) {
      gesture.current = {
        kind: zoom.isZoomed ? "pan" : "swipe",
        x: a.clientX,
        y: a.clientY,
        startX: a.clientX,
        startY: a.clientY,
        moved: false,
      };
    } else {
      lastTap.current = null;
      gesture.current = null;
    }
  }

  function onTouchEnd(event: TouchEvent) {
    const now = Date.now();
    lastTouchAt.current = now;
    const start = gesture.current;
    gesture.current = null;
    const end = event.changedTouches[0];
    if (!start || !end || event.touches.length || start.kind === "pinch") {
      lastTap.current = null;
      return;
    }
    const dx = end.clientX - start.startX;
    const dy = end.clientY - start.startY;
    if (start.kind === "swipe" && Math.abs(dx) >= 44 && Math.abs(dx) >= Math.abs(dy) * 1.5) {
      lastTap.current = null;
      if (event.cancelable) event.preventDefault();
      stepView(dx < 0 ? 1 : -1);
      return;
    }
    if (zoomable && !start.moved && Math.hypot(dx, dy) < TAP_SLOP_PX) {
      const prev = lastTap.current;
      if (
        prev &&
        now - prev.time <= DOUBLE_TAP_MS &&
        Math.hypot(end.clientX - prev.x, end.clientY - prev.y) <= DOUBLE_TAP_DISTANCE_PX
      ) {
        lastTap.current = null;
        if (event.cancelable) event.preventDefault();
        setIsAnimating(true);
        const element = ref.current;
        if (element) {
          const rect = element.getBoundingClientRect();
          element.focus({ preventScroll: true });
          toggleDoubleZoom(end.clientX - rect.left, end.clientY - rect.top);
        } else {
          toggleDoubleZoom();
        }
      } else {
        lastTap.current = { time: now, x: end.clientX, y: end.clientY };
      }
      return;
    }
    lastTap.current = null;
  }

  function onClick(event: MouseEvent<HTMLDivElement>) {
    if (!zoomable || isInteractiveTarget(event.target)) return;
    if (suppressNextClick.current) {
      suppressNextClick.current = false;
      return;
    }
    const now = Date.now();
    if (now - lastTouchAt.current < TOUCH_CLICK_GUARD_MS) return;
    if (now - lastClickToggleAt.current < CLICK_TOGGLE_DEBOUNCE_MS) return;
    lastClickToggleAt.current = now;
    setIsAnimating(true);
    const element = ref.current;
    if (element) {
      const rect = element.getBoundingClientRect();
      element.focus({ preventScroll: true });
      toggleDoubleZoom(event.clientX - rect.left, event.clientY - rect.top);
    } else {
      toggleDoubleZoom();
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    if (!zoomable || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "+" || event.key === "=") {
      setIsAnimating(true);
      zoom.zoomIn();
    } else if (event.key === "-") {
      setIsAnimating(true);
      zoom.zoomOut();
    } else if (!zoom.isZoomed) return;
    else if (event.key === "Escape" || event.key === "0") resetZoom();
    else if (event.key === "ArrowRight") {
      setIsAnimating(true);
      panBy(-48, 0);
    } else if (event.key === "ArrowLeft") {
      setIsAnimating(true);
      panBy(48, 0);
    } else if (event.key === "ArrowUp") {
      setIsAnimating(true);
      panBy(0, 48);
    } else if (event.key === "ArrowDown") {
      setIsAnimating(true);
      panBy(0, -48);
    } else return;
    event.preventDefault();
    event.stopPropagation();
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (
      !zoom.isZoomed ||
      event.pointerType === "touch" ||
      event.button !== 0 ||
      isInteractiveTarget(event.target)
    ) {
      return;
    }
    pointerDrag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      dragged: false,
    };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const drag = pointerDrag.current;
    if (!drag || event.pointerType === "touch" || drag.pointerId !== event.pointerId) return;
    if (!drag.dragged) {
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < DRAG_SLOP_PX) {
        return;
      }
      drag.dragged = true;
      setIsAnimating(false);
      try {
        event.currentTarget.setPointerCapture?.(event.pointerId);
      } catch {
        // Ignore synthetic or already-released pointers.
      }
    }
    panBy(event.clientX - drag.lastX, event.clientY - drag.lastY);
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
  }

  function onPointerEnd(event: PointerEvent<HTMLDivElement>) {
    const drag = pointerDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (drag.dragged) {
      suppressNextClick.current = true;
    }
    pointerDrag.current = null;
  }

  function resetZoom() {
    pointerDrag.current = null;
    suppressNextClick.current = false;
    lastClickToggleAt.current = 0;
    setIsAnimating(true);
    reset();
    if (ref.current?.contains(document.activeElement)) {
      ref.current.focus({ preventScroll: true });
    }
  }

  return {
    scale,
    isZoomed: zoom.isZoomed,
    isAnimating,
    reset: resetZoom,
    transform: zoomable ? `translate3d(${zoom.x}px, ${zoom.y}px, 0) scale(${scale})` : undefined,
    handlers: {
      ref,
      onClick,
      onTouchStart,
      onTouchEnd,
      onTouchCancel: () => {
        gesture.current = null;
        lastTap.current = null;
      },
      onPointerDown,
      onPointerMove,
      onPointerUp: onPointerEnd,
      onPointerCancel: onPointerEnd,
      onKeyDown,
    },
  };
}
