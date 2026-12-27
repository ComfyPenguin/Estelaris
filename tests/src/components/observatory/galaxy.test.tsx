import { render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Galaxy from "@/components/observatory/galaxy";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function observeSky() {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
  let resize: () => void;
  let intersect: (visible: boolean) => void;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: IntersectionObserverCallback) {
        intersect = (isIntersecting) =>
          callback(
            [{ isIntersecting } as IntersectionObserverEntry],
            this as unknown as IntersectionObserver,
          );
      }
      observe() {}
      disconnect() {}
    },
  );
  const drawArrays = vi.fn();
  const uWarpCalls: number[] = [];
  const trackedUniforms = ["uWarp", "uSquash"];
  const gl = new Proxy(
    {
      drawArrays,
      getExtension: () => null,
      LINK_STATUS: 1,
      ACTIVE_UNIFORMS: 2,
      getProgramParameter: (_program: WebGLProgram, key: number) =>
        key === 1 ? true : key === 2 ? trackedUniforms.length : false,
      getActiveUniform: (_program: WebGLProgram, index: number) => ({
        name: trackedUniforms[index] ?? "",
      }),
      getUniformLocation: (_program: WebGLProgram, name: string) => name,
      uniform1f: (location: WebGLUniformLocation | null, value: number) => {
        if ((location as unknown as string) === "uWarp") {
          uWarpCalls.push(value);
        }
      },
    },
    {
      get: (target, key) => Reflect.get(target, key) ?? (() => ({})),
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((id) =>
    id === "webgl2" ? (gl as unknown as WebGL2RenderingContext) : null,
  );
  return {
    drawArrays,
    uWarpCalls,
    resize: () => resize(),
    intersect: (visible: boolean) => intersect(visible),
  };
}

it("draws the paused sky once on entry, then only for actual changes", () => {
  const { drawArrays, resize, intersect } = observeSky();
  const { rerender } = render(<Galaxy disableAnimation intro={false} />);
  vi.advanceTimersToNextFrame();
  resize();
  intersect(true);
  vi.advanceTimersToNextFrame();
  expect(drawArrays).toHaveBeenCalledTimes(1);

  rerender(<Galaxy disableAnimation intro={false} panOffset={0.75} />);
  resize();
  vi.advanceTimersToNextFrame();
  expect(drawArrays).toHaveBeenCalledTimes(2);
  intersect(false);
  rerender(<Galaxy disableAnimation intro={false} panOffset={1} />);
  vi.advanceTimersToNextFrame();
  expect(drawArrays).toHaveBeenCalledTimes(2);
  intersect(true);
  vi.advanceTimersToNextFrame();
  expect(drawArrays).toHaveBeenCalledTimes(3);
});

it("paces a stationary sky but responds to lateral motion on the very next frame", () => {
  const { drawArrays } = observeSky();
  const sky = {
    starSpeed: 0,
    rotationSpeed: 0,
    intro: false,
    mouseInteraction: false,
    clickWarp: false,
  };
  const { rerender } = render(<Galaxy {...sky} />);
  for (let i = 0; i < 12; i++) vi.advanceTimersToNextFrame();
  expect(drawArrays.mock.calls.length).toBeGreaterThan(1);
  expect(drawArrays.mock.calls.length).toBeLessThanOrEqual(5);

  drawArrays.mockClear();
  for (let i = 1; i <= 3; i++) {
    rerender(<Galaxy {...sky} panOffset={i / 10} panVelocity={0.75} />);
    vi.advanceTimersToNextFrame();
  }
  expect(drawArrays).toHaveBeenCalledTimes(3);
});

it("reacts to runtime prefers-reduced-motion changes and unsubscribes on unmount", () => {
  let matches = false;
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  vi.stubGlobal("matchMedia", () => ({
    get matches() {
      return matches;
    },
    media: "(prefers-reduced-motion: reduce)",
    onchange: null,
    addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.add(listener);
    },
    removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.delete(listener);
    },
    dispatchEvent: () => true,
  }));

  const { drawArrays } = observeSky();
  const { unmount } = render(<Galaxy intro={false} mouseInteraction={false} clickWarp={false} />);
  for (let i = 0; i < 4; i++) vi.advanceTimersToNextFrame();
  const activeCount = drawArrays.mock.calls.length;
  expect(activeCount).toBeGreaterThan(1);

  matches = true;
  for (const listener of listeners) {
    listener({ matches: true } as MediaQueryListEvent);
  }
  vi.advanceTimersToNextFrame();
  const pausedCount = drawArrays.mock.calls.length;
  for (let i = 0; i < 5; i++) vi.advanceTimersToNextFrame();
  expect(drawArrays).toHaveBeenCalledTimes(pausedCount);

  matches = false;
  for (const listener of listeners) {
    listener({ matches: false } as MediaQueryListEvent);
  }
  for (let i = 0; i < 4; i++) vi.advanceTimersToNextFrame();
  expect(drawArrays.mock.calls.length).toBeGreaterThan(pausedCount);

  unmount();
  expect(listeners.size).toBe(0);
});

it("responds immediately to controlled warpIntensity and disables warp when reduced motion or disableAnimation is active", () => {
  let matches = false;
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  vi.stubGlobal("matchMedia", () => ({
    get matches() {
      return matches;
    },
    media: "(prefers-reduced-motion: reduce)",
    onchange: null,
    addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.add(listener);
    },
    removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.delete(listener);
    },
    dispatchEvent: () => true,
  }));

  const { drawArrays, uWarpCalls } = observeSky();
  const sky = {
    starSpeed: 0,
    rotationSpeed: 0,
    intro: false,
    mouseInteraction: false,
    clickWarp: false,
  };
  const { rerender } = render(<Galaxy {...sky} warpIntensity={0.65} />);

  for (let i = 0; i < 3; i++) vi.advanceTimersToNextFrame();
  expect(drawArrays).toHaveBeenCalledTimes(3);
  expect(uWarpCalls.length).toBeGreaterThanOrEqual(3);
  expect(uWarpCalls.every((v) => Math.abs(v - 0.65) < 0.001)).toBe(true);

  uWarpCalls.length = 0;
  rerender(<Galaxy {...sky} warpIntensity={0.65} disableAnimation />);
  vi.advanceTimersToNextFrame();
  expect(uWarpCalls[uWarpCalls.length - 1]).toBe(0);

  uWarpCalls.length = 0;
  rerender(<Galaxy {...sky} warpIntensity={0.65} />);
  matches = true;
  for (const listener of listeners) {
    listener({ matches: true } as MediaQueryListEvent);
  }
  vi.advanceTimersToNextFrame();
  expect(uWarpCalls[uWarpCalls.length - 1]).toBe(0);
});

it("injects a decaying radial warp pulse when warpPulseNonce increments", () => {
  const { uWarpCalls } = observeSky();
  const sky = {
    starSpeed: 0,
    rotationSpeed: 0,
    intro: false,
    mouseInteraction: false,
    clickWarp: false,
  };
  const { rerender } = render(<Galaxy {...sky} warpPulseNonce={0} warpPulseStrength={0.45} />);

  vi.advanceTimersToNextFrame();
  expect(uWarpCalls[uWarpCalls.length - 1] ?? 0).toBe(0);

  uWarpCalls.length = 0;
  rerender(<Galaxy {...sky} warpPulseNonce={1} warpPulseStrength={0.45} />);
  for (let i = 0; i < 6; i++) vi.advanceTimersToNextFrame();

  expect(uWarpCalls.length).toBe(6);
  expect(uWarpCalls[0]).toBeGreaterThan(0.3);
  expect(uWarpCalls[5]).toBeLessThan(uWarpCalls[0]!);
});
