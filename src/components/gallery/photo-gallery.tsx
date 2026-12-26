"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Loader2, SlidersHorizontal, Telescope, X } from "lucide-react";
import { useLiveAnnouncer } from "@/components/a11y/live-announcer";
import { GalleryFilters, type GalleryActiveFilters } from "@/components/gallery/gallery-filters";
import { PhotoMasonry } from "@/components/gallery/photo-masonry";
import { Button } from "@/components/ui/button";
import { CaptureDetailModal } from "@/components/viewer/capture-detail-modal";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { getCategoryLabelEs } from "@/lib/astro/coordinates";
import type { CelestialCategoryId } from "@/lib/observatory/catalog-preview";
import {
  slugSchema,
  type PhotoCategory,
  type PublishedPhotoCardDto,
  type PublishedPhotoFacetsDto,
} from "@/lib/schemas/photos";
import { cn } from "@/lib/utils";

export interface PhotoGalleryProps {
  readonly realm: CelestialCategoryId;
  readonly initialPhotos?: PublishedPhotoCardDto[];
  readonly initialNextCursor?: string | null;
  readonly initialFacets?: PublishedPhotoFacetsDto;
  readonly initialFilters?: GalleryActiveFilters;
  readonly initialCaptureSlug?: string | null;
  readonly onSwitchRealm?: (
    nextRealm: CelestialCategoryId,
    nextFilters?: GalleryActiveFilters,
  ) => void;
  readonly onClose?: () => void;
}

const DEEP_SKY_SUBCATEGORIES: ReadonlySet<PhotoCategory> = new Set([
  "cielo-profundo",
  "galaxias",
  "nebulosas",
  "cumulos",
]);

const SKELETON_ASPECTS = [
  "aspect-[4/5]",
  "aspect-[3/2]",
  "aspect-square",
  "aspect-[4/3]",
  "aspect-[16/10]",
  "aspect-[3/4]",
] as const;

function normalizeFiltersForRealm(
  realm: CelestialCategoryId,
  candidate?: GalleryActiveFilters,
): GalleryActiveFilters {
  if (realm === "planetaria") {
    return {
      category: "planetaria",
      constellation: candidate?.constellation,
      query: candidate?.query,
    };
  }

  const category =
    candidate?.category && DEEP_SKY_SUBCATEGORIES.has(candidate.category)
      ? candidate.category
      : "cielo-profundo";

  return {
    category,
    constellation: candidate?.constellation,
    query: candidate?.query,
  };
}

function hasNonDefaultFilters(realm: CelestialCategoryId, filters?: GalleryActiveFilters): boolean {
  if (!filters) return false;
  return Boolean(
    (realm === "cielo-profundo" && filters.category && filters.category !== "cielo-profundo") ||
    filters.constellation ||
    filters.query,
  );
}

function countActiveFilters(realm: CelestialCategoryId, filters: GalleryActiveFilters): number {
  let count = 0;
  if (realm === "cielo-profundo" && filters.category && filters.category !== "cielo-profundo") {
    count += 1;
  }
  if (filters.constellation) count += 1;
  if (filters.query) count += 1;
  return count;
}

function buildApiQueryString(
  realm: CelestialCategoryId,
  filters: GalleryActiveFilters,
  cursor?: string | null,
): string {
  const normalized = normalizeFiltersForRealm(realm, filters);
  const params = new URLSearchParams();
  params.set("category", normalized.category ?? realm);
  if (normalized.constellation) params.set("constellation", normalized.constellation);
  if (normalized.query) params.set("q", normalized.query);
  if (cursor) params.set("cursor", cursor);
  return params.toString();
}

function buildBrowserUrl(
  realm: CelestialCategoryId,
  filters: GalleryActiveFilters,
  captureSlug?: string | null,
): string {
  const normalized = normalizeFiltersForRealm(realm, filters);
  const params = new URLSearchParams();
  params.set("escena", realm);
  params.set("vista", "galeria");
  if (
    realm === "cielo-profundo" &&
    normalized.category &&
    normalized.category !== "cielo-profundo"
  ) {
    params.set("tipo", normalized.category);
  }
  if (normalized.constellation) params.set("constellation", normalized.constellation);
  if (normalized.query) params.set("q", normalized.query);
  if (captureSlug) params.set("captura", captureSlug);
  return `/?${params.toString()}`;
}

function formatResultAnnouncement(count: number): string {
  if (count === 0) return "Sin capturas encontradas";
  if (count === 1) return "1 captura encontrada";
  return `${count} capturas encontradas`;
}

/**
 * Photo-first React Bits Masonry astrophotography gallery with collapsible filters
 * and an expanded group viewer modal over the scene.
 */
export function PhotoGallery({
  realm,
  initialPhotos,
  initialNextCursor = null,
  initialFacets,
  initialFilters,
  initialCaptureSlug = null,
  onSwitchRealm,
  onClose,
}: PhotoGalleryProps) {
  const reducedMotion = useReducedMotion();
  const { announce } = useLiveAnnouncer();
  const filtersPanelId = useId();

  const normalizedInitialFilters = normalizeFiltersForRealm(realm, initialFilters);
  const hasInitialData = initialPhotos !== undefined;

  const [photos, setPhotos] = useState<PublishedPhotoCardDto[]>(initialPhotos ?? []);
  const [nextCursor, setNextCursor] = useState<string | null>(initialNextCursor);
  const [facets, setFacets] = useState<PublishedPhotoFacetsDto>(
    initialFacets ?? {
      categories: realm === "planetaria" ? ["planetaria"] : ["cielo-profundo"],
      constellations: [],
    },
  );
  const [filters, setFilters] = useState<GalleryActiveFilters>(normalizedInitialFilters);
  const [filtersOpen, setFiltersOpen] = useState(() =>
    hasNonDefaultFilters(realm, normalizedInitialFilters),
  );
  const [isLoading, setIsLoading] = useState(!hasInitialData);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [selectedCaptureSlug, setSelectedCaptureSlug] = useState<string | null>(
    initialCaptureSlug ?? null,
  );
  const [selectedPreviewPhoto, setSelectedPreviewPhoto] = useState<PublishedPhotoCardDto | null>(
    null,
  );

  const abortRef = useRef<AbortController | null>(null);
  const lastTriggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (hasInitialData) {
      return () => {
        abortRef.current?.abort();
      };
    }

    const controller = new AbortController();
    abortRef.current = controller;

    const loadInitial = async () => {
      try {
        const qs = buildApiQueryString(realm, normalizedInitialFilters);
        const response = await fetch(`/api/photos?${qs}`, {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error("No se pudieron cargar las capturas");
        }
        const data = (await response.json()) as {
          items: PublishedPhotoCardDto[];
          nextCursor: string | null;
          facets?: PublishedPhotoFacetsDto;
        };
        setPhotos(data.items);
        setNextCursor(data.nextCursor);
        if (data.facets) {
          setFacets(data.facets);
        }
        announce(formatResultAnnouncement(data.items.length));
      } catch (error) {
        if ((error as Error).name !== "AbortError") {
          setErrorMessage("No fue posible consultar el archivo de capturas.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    void loadInitial();

    return () => {
      controller.abort();
      abortRef.current?.abort();
    };
    // Initial auto-fetch runs only when mounted without server-supplied initialPhotos (keyed by realm).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      const rawCaptura = params.get("captura");
      const parsedCaptura = rawCaptura ? slugSchema.safeParse(rawCaptura) : null;
      setSelectedCaptureSlug(parsedCaptura?.success ? parsedCaptura.data : null);
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const fetchFilteredPhotos = useCallback(
    async (nextCandidate: GalleryActiveFilters) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const nextFilters = normalizeFiltersForRealm(realm, nextCandidate);
      setFilters(nextFilters);
      setIsLoading(true);
      setErrorMessage(null);

      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", buildBrowserUrl(realm, nextFilters, null));
      }

      try {
        const qs = buildApiQueryString(realm, nextFilters);
        const response = await fetch(`/api/photos?${qs}`, {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error("No se pudieron cargar las capturas");
        }

        const data = (await response.json()) as {
          items: PublishedPhotoCardDto[];
          nextCursor: string | null;
          facets?: PublishedPhotoFacetsDto;
        };

        setPhotos(data.items);
        setNextCursor(data.nextCursor);
        if (data.facets) {
          setFacets(data.facets);
        }
        announce(formatResultAnnouncement(data.items.length));
      } catch (error) {
        if ((error as Error).name !== "AbortError") {
          setErrorMessage("No fue posible consultar el archivo de capturas.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    },
    [announce, realm],
  );

  async function handleLoadMore() {
    if (!nextCursor || isLoadingMore) return;
    setIsLoadingMore(true);
    setErrorMessage(null);

    try {
      const qs = buildApiQueryString(realm, filters, nextCursor);
      const response = await fetch(`/api/photos?${qs}`);
      if (!response.ok) {
        throw new Error("No se pudieron cargar más capturas");
      }

      const data = (await response.json()) as {
        items: PublishedPhotoCardDto[];
        nextCursor: string | null;
      };

      const seen = new Set(photos.map((item) => item.id));
      const appended = data.items.filter((item) => !seen.has(item.id));
      const nextTotal = photos.length + appended.length;

      setPhotos((prev) => {
        const prevSeen = new Set(prev.map((item) => item.id));
        const nextAppended = data.items.filter((item) => !prevSeen.has(item.id));
        return [...prev, ...nextAppended];
      });
      setNextCursor(data.nextCursor);
      announce(formatResultAnnouncement(nextTotal));
    } catch {
      setErrorMessage("No fue posible cargar la siguiente página de capturas.");
    } finally {
      setIsLoadingMore(false);
    }
  }

  const handleSelectPhoto = useCallback(
    (photo: PublishedPhotoCardDto, triggerEl: HTMLElement | null) => {
      lastTriggerRef.current = triggerEl;
      setSelectedPreviewPhoto(photo);
      setSelectedCaptureSlug(photo.slug);
      if (typeof window !== "undefined") {
        window.history.pushState(null, "", buildBrowserUrl(realm, filters, photo.slug));
      }
    },
    [filters, realm],
  );

  const handleCloseModal = useCallback(() => {
    setSelectedCaptureSlug(null);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", buildBrowserUrl(realm, filters, null));
    }
    window.requestAnimationFrame(() => {
      lastTriggerRef.current?.focus({ preventScroll: true });
    });
  }, [filters, realm]);

  const handleExploreObject = useCallback(
    (query: string, targetRealm: CelestialCategoryId) => {
      setSelectedCaptureSlug(null);
      setSelectedPreviewPhoto(null);

      const nextFilters: GalleryActiveFilters = {
        category: targetRealm === "planetaria" ? "planetaria" : "cielo-profundo",
        query,
      };

      if (targetRealm !== realm && onSwitchRealm) {
        onSwitchRealm(targetRealm, nextFilters);
        return;
      }

      setFiltersOpen(true);
      void fetchFilteredPhotos(nextFilters);
    },
    [fetchFilteredPhotos, onSwitchRealm, realm],
  );

  const activeFilterCount = countActiveFilters(realm, filters);
  const hasActiveFilters = activeFilterCount > 0;
  const activePreviewForSlug =
    selectedPreviewPhoto?.slug === selectedCaptureSlug
      ? selectedPreviewPhoto
      : (photos.find((item) => item.slug === selectedCaptureSlug) ?? null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <p className="text-muted-foreground type-telemetry text-xs text-shadow-[0_1px_8px_rgba(16,17,20,0.8)]">
            {isLoading
              ? "Actualizando archivo…"
              : `${photos.length} ${photos.length === 1 ? "captura" : "capturas"}`}
          </p>

          {!filtersOpen && hasActiveFilters && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {realm === "cielo-profundo" &&
                filters.category &&
                filters.category !== "cielo-profundo" && (
                  <span className="border-primary bg-primary text-primary-foreground rounded-full border px-2.5 py-0.5 text-[11px] font-semibold">
                    {getCategoryLabelEs(filters.category)}
                  </span>
                )}
              {filters.constellation && (
                <span className="border-primary/35 bg-card/75 text-primary rounded-full border px-2.5 py-0.5 text-[11px] backdrop-blur-md">
                  {facets.constellations.find((c) => c.code === filters.constellation)?.name ??
                    filters.constellation}
                </span>
              )}
              {filters.query && (
                <span className="border-primary/35 bg-card/75 text-primary type-telemetry rounded-full border px-2.5 py-0.5 text-[11px] backdrop-blur-md">
                  {filters.query}
                </span>
              )}
              <button
                type="button"
                onClick={() =>
                  void fetchFilteredPhotos({
                    category: realm === "planetaria" ? "planetaria" : "cielo-profundo",
                  })
                }
                className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] transition-colors"
              >
                <X className="size-3" aria-hidden="true" />
                <span>Limpiar</span>
              </button>
            </div>
          )}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-expanded={filtersOpen}
          aria-controls={filtersPanelId}
          onClick={() => setFiltersOpen((prev) => !prev)}
          className={cn(
            "bg-card/68 gap-2 rounded-full backdrop-blur-xl",
            (filtersOpen || activeFilterCount > 0) && "border-primary/60",
          )}
        >
          <SlidersHorizontal className="size-3.5" aria-hidden="true" />
          <span>Filtros</span>
          {activeFilterCount > 0 && (
            <span className="bg-primary text-primary-foreground type-telemetry inline-flex size-4 items-center justify-center rounded-full text-[10px] font-semibold">
              {activeFilterCount}
            </span>
          )}
        </Button>
      </div>

      <AnimatePresence initial={false}>
        {filtersOpen && (
          <motion.div
            id={filtersPanelId}
            initial={reducedMotion ? false : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={
              reducedMotion ? { duration: 0 } : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }
            }
          >
            <GalleryFilters
              realm={realm}
              facets={facets}
              filters={filters}
              totalVisible={photos.length}
              isLoading={isLoading}
              onFiltersChange={fetchFilteredPhotos}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {errorMessage && (
        <div
          role="alert"
          className="border-border bg-card/70 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 text-sm backdrop-blur-xl"
        >
          <p className="text-foreground">{errorMessage}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void fetchFilteredPhotos(filters)}
          >
            Reintentar
          </Button>
        </div>
      )}

      {isLoading && photos.length === 0 ? (
        <div
          aria-busy="true"
          aria-label="Cargando capturas del observatorio"
          className="columns-1 gap-3 space-y-3 sm:columns-2 lg:columns-3 xl:columns-4"
        >
          {SKELETON_ASPECTS.map((aspectClass, index) => (
            <div
              key={index}
              className={`border-border/50 bg-card/55 mb-3 w-full animate-pulse break-inside-avoid rounded-xl border ${aspectClass}`}
            />
          ))}
        </div>
      ) : photos.length > 0 ? (
        <PhotoMasonry
          photos={photos}
          realm={realm}
          columnWidth={240}
          gap={10}
          radius={10}
          animateFrom="bottom"
          stagger={0.05}
          duration={1}
          bounce={0.15}
          blurToFocus
          hoverEffect="zoom"
          focusOnHover={false}
          captions="always"
          parallax={1}
          draggable={false}
          revealOnScroll
          isModalOpen={Boolean(selectedCaptureSlug)}
          onSelectPhoto={handleSelectPhoto}
        />
      ) : hasActiveFilters ? (
        <div className="border-border/80 bg-card/70 flex flex-col items-center justify-center gap-4 rounded-2xl border px-6 py-16 text-center backdrop-blur-xl">
          <Telescope className="text-primary size-8" aria-hidden="true" />
          <div className="space-y-1.5">
            <h2 className="font-display text-foreground text-xl font-medium">
              No hay capturas que coincidan con los filtros actuales
            </h2>
            <p className="text-muted-foreground max-w-md text-sm">
              Prueba otra constelación, categoría o designación para explorar este sector del cielo.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              void fetchFilteredPhotos({
                category: realm === "planetaria" ? "planetaria" : "cielo-profundo",
              })
            }
          >
            Limpiar filtros
          </Button>
        </div>
      ) : (
        <div className="border-border/80 bg-card/70 flex flex-col items-center justify-center gap-4 rounded-2xl border px-6 py-16 text-center backdrop-blur-xl">
          <Telescope className="text-primary size-8" aria-hidden="true" />
          <div className="space-y-1.5">
            <h2 className="font-display text-foreground text-xl font-medium">
              Archivo en preparación
            </h2>
            <p className="text-muted-foreground max-w-md text-sm">
              {realm === "planetaria"
                ? "Todavía no hay capturas planetarias publicadas en el observatorio."
                : "Todavía no hay capturas de cielo profundo publicadas en el observatorio."}
            </p>
          </div>
          {onClose && (
            <Button type="button" variant="outline" onClick={onClose}>
              Volver a la escena 3D
            </Button>
          )}
        </div>
      )}

      {nextCursor && (
        <div className="flex justify-center pt-4">
          <Button
            type="button"
            variant="outline"
            disabled={isLoadingMore}
            onClick={handleLoadMore}
            className="min-w-52 rounded-full"
          >
            {isLoadingMore && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            <span>{isLoadingMore ? "Cargando capturas…" : "Cargar más capturas"}</span>
          </Button>
        </div>
      )}

      <CaptureDetailModal
        slug={selectedCaptureSlug}
        previewPhoto={activePreviewForSlug}
        realm={realm}
        onClose={handleCloseModal}
        onExploreObject={handleExploreObject}
      />
    </div>
  );
}
