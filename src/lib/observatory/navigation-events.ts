import type { CelestialCategoryId } from "@/lib/observatory/catalog-preview";

export type PolarisSector = "explorador" | CelestialCategoryId;

export const POLARIS_CLOSE_GALLERY_EVENT = "polaris:close-gallery";
export const POLARIS_NAVIGATE_SECTOR_EVENT = "polaris:navigate-sector";
export const POLARIS_STAGE_CHANGE_EVENT = "polaris:stage-change";

export interface PolarisNavigateSectorDetail {
  readonly realm: CelestialCategoryId;
}

export interface PolarisStageChangeDetail {
  readonly sector: PolarisSector;
}

/**
 * Requests closing any open integrated gallery overlay and returning cleanly to `/`.
 */
export function dispatchPolarisCloseGallery(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(POLARIS_CLOSE_GALLERY_EVENT));
}

/**
 * Requests orbital flight to the target celestial sector and opening its integrated gallery on arrival.
 */
export function dispatchPolarisNavigateSector(realm: CelestialCategoryId): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<PolarisNavigateSectorDetail>(POLARIS_NAVIGATE_SECTOR_EVENT, {
      detail: { realm },
    }),
  );
}

/**
 * Broadcasts the currently active header sector so `PublicHeader` reflects live gallery/explorer state.
 */
export function dispatchPolarisStageChange(sector: PolarisSector): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<PolarisStageChangeDetail>(POLARIS_STAGE_CHANGE_EVENT, {
      detail: { sector },
    }),
  );
}
