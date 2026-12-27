import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useViewerGestures } from "@/hooks/use-viewer-gestures";

function GestureHarness({
  view = "photo",
  zoomable = true,
  stepView = vi.fn(),
}: {
  view?: string;
  zoomable?: boolean;
  stepView?: (step: number) => void;
}) {
  const { handlers, isZoomed, isAnimating, scale, reset, transform } = useViewerGestures(
    view,
    zoomable,
    1.5,
    stepView,
  );
  return (
    <div
      {...handlers}
      data-testid="stage"
      data-zoomed={isZoomed}
      data-animating={isAnimating}
      data-scale={scale}
      data-transform={transform ?? ""}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- Test harness element */}
      <img src="/test.webp" alt="Captura" />
      {isZoomed && (
        <button type="button" onClick={reset}>
          Restablecer zoom
        </button>
      )}
    </div>
  );
}

describe("useViewerGestures", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("never intercepts plain wheel scrolling at 1x or while zoomed", () => {
    render(<GestureHarness />);
    const stage = screen.getByTestId("stage");

    // Plain scroll up and down at 1x must remain uncanceled and not zoom
    expect(fireEvent.wheel(stage, { deltaY: -120 })).toBe(true);
    expect(fireEvent.wheel(stage, { deltaY: 120 })).toBe(true);
    expect(stage).toHaveAttribute("data-zoomed", "false");

    // Zoom in via Ctrl+wheel (also how trackpad pinch is delivered) without transition lag
    expect(fireEvent.wheel(stage, { deltaY: -120, ctrlKey: true })).toBe(false);
    expect(stage).toHaveAttribute("data-zoomed", "true");
    expect(stage).toHaveAttribute("data-animating", "false");

    // Plain scroll up and down while zoomed must still remain uncanceled
    const scaleAfterCtrlZoom = stage.getAttribute("data-scale");
    expect(fireEvent.wheel(stage, { deltaY: 120 })).toBe(true);
    expect(fireEvent.wheel(stage, { deltaY: -120 })).toBe(true);
    expect(stage.getAttribute("data-scale")).toBe(scaleAfterCtrlZoom);

    // Cmd/Meta+wheel also zooms smoothly and prevents default
    expect(fireEvent.wheel(stage, { deltaY: 120, metaKey: true })).toBe(false);
  });

  it("zooms on single click, tolerates double click, preserves drag panning, and resets on clean click or pill", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-27T00:00:00Z"));
    render(<GestureHarness />);
    const stage = screen.getByTestId("stage");
    const image = screen.getByRole("img");

    // Single click zooms in immediately with smooth animation to match cursor-zoom-in
    fireEvent.click(image, { clientX: 120, clientY: 80 });
    expect(stage).toHaveAttribute("data-zoomed", "true");
    expect(stage).toHaveAttribute("data-animating", "true");

    // A quick second click (double-click habit) does not immediately cancel zoom-in
    vi.advanceTimersByTime(120);
    fireEvent.click(image, { clientX: 120, clientY: 80 });
    expect(stage).toHaveAttribute("data-zoomed", "true");

    // Dragging while zoomed pans without transition lag and does not reset zoom on click
    vi.advanceTimersByTime(500);
    fireEvent.pointerDown(image, {
      pointerId: 1,
      pointerType: "mouse",
      button: 0,
      clientX: 120,
      clientY: 80,
    });
    fireEvent.pointerMove(stage, {
      pointerId: 1,
      pointerType: "mouse",
      clientX: 180,
      clientY: 110,
    });
    expect(stage).toHaveAttribute("data-animating", "false");
    fireEvent.pointerUp(stage, { pointerId: 1, pointerType: "mouse", clientX: 180, clientY: 110 });
    fireEvent.click(stage, { clientX: 180, clientY: 110 });
    expect(stage).toHaveAttribute("data-zoomed", "true");

    // Clicking a nested button resets zoom smoothly without re-zooming
    const resetButton = screen.getByRole("button", { name: "Restablecer zoom" });
    fireEvent.click(resetButton);
    expect(stage).toHaveAttribute("data-zoomed", "false");
    expect(stage).toHaveAttribute("data-animating", "true");

    // Single click zooms in again, and a clean click (without drag) after debounce zooms back out
    vi.advanceTimersByTime(500);
    fireEvent.click(image, { clientX: 120, clientY: 80 });
    expect(stage).toHaveAttribute("data-zoomed", "true");
    vi.advanceTimersByTime(500);
    fireEvent.pointerDown(image, {
      pointerId: 2,
      pointerType: "mouse",
      button: 0,
      clientX: 120,
      clientY: 80,
    });
    fireEvent.pointerUp(stage, { pointerId: 2, pointerType: "mouse", clientX: 120, clientY: 80 });
    fireEvent.click(image, { clientX: 120, clientY: 80 });
    expect(stage).toHaveAttribute("data-zoomed", "false");
  });

  it("toggles zoom on double tap without triggering single-tap click zoom or view swipe", () => {
    const stepView = vi.fn();
    render(<GestureHarness stepView={stepView} />);
    const stage = screen.getByTestId("stage");
    const image = screen.getByRole("img");

    const tap = (clientX: number, clientY: number) => {
      fireEvent.touchStart(image, { touches: [{ clientX, clientY }] });
      return fireEvent.touchEnd(image, {
        touches: [],
        changedTouches: [{ clientX, clientY }],
      });
    };

    // Single touch tap + synthetic browser click must NOT zoom on mobile
    expect(tap(150, 150)).toBe(true);
    fireEvent.click(image, { clientX: 150, clientY: 150 });
    expect(stage).toHaveAttribute("data-zoomed", "false");

    // Second tap within 300ms toggles zoom and prevents native browser double-tap zoom
    expect(tap(154, 152)).toBe(false);
    expect(stage).toHaveAttribute("data-zoomed", "true");
    expect(stepView).not.toHaveBeenCalled();

    // Another double tap resets back to 1x so touch scroll is released
    tap(150, 150);
    expect(tap(150, 150)).toBe(false);
    expect(stage).toHaveAttribute("data-zoomed", "false");
  });
});
