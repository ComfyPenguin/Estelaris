import type { CelestialCategoryId } from "@/lib/observatory/catalog-preview";

export type EstelarisSector = "explorador" | CelestialCategoryId;

export const ESTELARIS_CLOSE_GALLERY_EVENT = "estelaris:close-gallery";
export const ESTELARIS_NAVIGATE_SECTOR_EVENT = "estelaris:navigate-sector";
export const ESTELARIS_STAGE_CHANGE_EVENT = "estelaris:stage-change";

export interface EstelarisNavigateSectorDetail {
  readonly realm: CelestialCategoryId;
}

export interface EstelarisStageChangeDetail {
  readonly sector: EstelarisSector;
}

/**
 * Requests closing any open integrated gallery overlay and returning cleanly to `/`.
 */
export function dispatchEstelarisCloseGallery(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(ESTELARIS_CLOSE_GALLERY_EVENT));
}

/**
 * Requests orbital flight to the target celestial sector and opening its integrated gallery on arrival.
 */
export function dispatchEstelarisNavigateSector(realm: CelestialCategoryId): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<EstelarisNavigateSectorDetail>(ESTELARIS_NAVIGATE_SECTOR_EVENT, {
      detail: { realm },
    }),
  );
}

/**
 * Broadcasts the currently active header sector so `PublicHeader` reflects live gallery/explorer state.
 */
export function dispatchEstelarisStageChange(sector: EstelarisSector): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<EstelarisStageChangeDetail>(ESTELARIS_STAGE_CHANGE_EVENT, {
      detail: { sector },
    }),
  );
}
