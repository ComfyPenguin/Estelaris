import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ESTELARIS_CLOSE_GALLERY_EVENT,
  ESTELARIS_NAVIGATE_SECTOR_EVENT,
  ESTELARIS_STAGE_CHANGE_EVENT,
  dispatchEstelarisCloseGallery,
  dispatchEstelarisNavigateSector,
  dispatchEstelarisStageChange,
} from "@/lib/observatory/navigation-events";

describe("Observatory navigation events", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("defines stable event names, stays safe without window, and dispatches typed browser events", () => {
    expect(ESTELARIS_CLOSE_GALLERY_EVENT).toBe("estelaris:close-gallery");
    expect(ESTELARIS_NAVIGATE_SECTOR_EVENT).toBe("estelaris:navigate-sector");
    expect(ESTELARIS_STAGE_CHANGE_EVENT).toBe("estelaris:stage-change");

    // SSR guard: safe no-op when window is undefined
    expect(() => {
      dispatchEstelarisCloseGallery();
      dispatchEstelarisNavigateSector("planetaria");
      dispatchEstelarisStageChange("explorador");
    }).not.toThrow();

    const target = new EventTarget();
    vi.stubGlobal("window", target);

    const onClose = vi.fn();
    const onNavigate = vi.fn();
    const onStage = vi.fn();

    target.addEventListener(ESTELARIS_CLOSE_GALLERY_EVENT, onClose);
    target.addEventListener(ESTELARIS_NAVIGATE_SECTOR_EVENT, onNavigate);
    target.addEventListener(ESTELARIS_STAGE_CHANGE_EVENT, onStage);

    dispatchEstelarisCloseGallery();
    dispatchEstelarisNavigateSector("planetaria");
    dispatchEstelarisNavigateSector("cielo-profundo");
    dispatchEstelarisStageChange("explorador");
    dispatchEstelarisStageChange("cielo-profundo");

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
