import { afterEach, describe, expect, it, vi } from "vitest";
import {
  POLARIS_CLOSE_GALLERY_EVENT,
  POLARIS_NAVIGATE_SECTOR_EVENT,
  POLARIS_STAGE_CHANGE_EVENT,
  dispatchPolarisCloseGallery,
  dispatchPolarisNavigateSector,
  dispatchPolarisStageChange,
} from "@/lib/observatory/navigation-events";

describe("Observatory navigation events", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("defines stable event names, stays safe without window, and dispatches typed browser events", () => {
    expect(POLARIS_CLOSE_GALLERY_EVENT).toBe("polaris:close-gallery");
    expect(POLARIS_NAVIGATE_SECTOR_EVENT).toBe("polaris:navigate-sector");
    expect(POLARIS_STAGE_CHANGE_EVENT).toBe("polaris:stage-change");

    // SSR guard: safe no-op when window is undefined
    expect(() => {
      dispatchPolarisCloseGallery();
      dispatchPolarisNavigateSector("planetaria");
      dispatchPolarisStageChange("explorador");
    }).not.toThrow();

    const target = new EventTarget();
    vi.stubGlobal("window", target);

    const onClose = vi.fn();
    const onNavigate = vi.fn();
    const onStage = vi.fn();

    target.addEventListener(POLARIS_CLOSE_GALLERY_EVENT, onClose);
    target.addEventListener(POLARIS_NAVIGATE_SECTOR_EVENT, onNavigate);
    target.addEventListener(POLARIS_STAGE_CHANGE_EVENT, onStage);

    dispatchPolarisCloseGallery();
    dispatchPolarisNavigateSector("planetaria");
    dispatchPolarisNavigateSector("cielo-profundo");
    dispatchPolarisStageChange("explorador");
    dispatchPolarisStageChange("cielo-profundo");

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onNavigate).toHaveBeenCalledTimes(2);
    expect((onNavigate.mock.calls[0]?.[0] as CustomEvent).detail).toEqual({
      realm: "planetaria",
    });
    expect((onNavigate.mock.calls[1]?.[0] as CustomEvent).detail).toEqual({
      realm: "cielo-profundo",
    });

    expect(onStage).toHaveBeenCalledTimes(2);
    expect((onStage.mock.calls[0]?.[0] as CustomEvent).detail).toEqual({
      sector: "explorador",
    });
    expect((onStage.mock.calls[1]?.[0] as CustomEvent).detail).toEqual({
      sector: "cielo-profundo",
    });
  });
});
