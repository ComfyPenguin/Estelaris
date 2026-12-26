"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Search, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getCategoryLabelEs } from "@/lib/astro/coordinates";
import type { CelestialCategoryId } from "@/lib/observatory/catalog-preview";
import type { CatalogSearchItemDto } from "@/lib/schemas/catalog";
import type {
  PhotoCategory,
  PublishedPhotoFacetsDto,
  PublishedPhotosQuery,
} from "@/lib/schemas/photos";
import { cn } from "@/lib/utils";

export type GalleryActiveFilters = Partial<
  Pick<PublishedPhotosQuery, "category" | "constellation" | "query">
>;

export interface GalleryFiltersProps {
  readonly realm: CelestialCategoryId;
  readonly facets: PublishedPhotoFacetsDto;
  readonly filters: GalleryActiveFilters;
  readonly totalVisible: number;
  readonly isLoading?: boolean;
  readonly onFiltersChange: (nextFilters: GalleryActiveFilters) => void;
}

const DEEP_SKY_CATEGORIES: readonly Exclude<PhotoCategory, "planetaria">[] = [
  "cielo-profundo",
  "galaxias",
  "nebulosas",
  "cumulos",
];

const SEARCH_DEBOUNCE_MS = 250;

/**
 * Realm-isolated filters (`planetaria` vs `cielo-profundo`) with OpenNGC catalog autocomplete for deep sky.
 */
export function GalleryFilters({
  realm,
  facets,
  filters,
  totalVisible,
  isLoading = false,
  onFiltersChange,
}: GalleryFiltersProps) {
  const searchInputId = useId();
  const constellationId = useId();
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);

  const [editedSearch, setEditedSearch] = useState<{
    baseQuery: string | undefined;
    text: string;
  } | null>(null);
  const [suggestions, setSuggestions] = useState<CatalogSearchItemDto[]>([]);
  const [isSuggestOpen, setIsSuggestOpen] = useState(false);

  const isDeepSky = realm === "cielo-profundo";
  const searchValue =
    editedSearch && editedSearch.baseQuery === filters.query
      ? editedSearch.text
      : (filters.query ?? "");

  useEffect(() => {
    if (!isDeepSky) {
      return undefined;
    }

    const trimmed = searchValue.trim();
    if (trimmed.length < 2) {
      return undefined;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/catalog?q=${encodeURIComponent(trimmed)}&limit=8`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as { items?: CatalogSearchItemDto[] };
        const nextItems = Array.isArray(data.items) ? data.items : [];
        setSuggestions(nextItems);
        setIsSuggestOpen(nextItems.length > 0);
      } catch (error) {
        if ((error as Error).name !== "AbortError") {
          setSuggestions([]);
          setIsSuggestOpen(false);
        }
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isDeepSky, searchValue]);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node | null)) {
        setIsSuggestOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, []);

  const activeCategory: PhotoCategory = isDeepSky
    ? filters.category && filters.category !== "planetaria"
      ? filters.category
      : "cielo-profundo"
    : "planetaria";

  const hasActiveFilters = Boolean(
    (isDeepSky && activeCategory !== "cielo-profundo") || filters.constellation || filters.query,
  );

  const showConstellationSelect =
    isDeepSky || facets.constellations.length > 1 || Boolean(filters.constellation);

  function handleSelectDeepSkyCategory(category: Exclude<PhotoCategory, "planetaria">) {
    const nextCategory =
      category === activeCategory && category !== "cielo-profundo" ? "cielo-profundo" : category;
    onFiltersChange({
      ...filters,
      category: nextCategory,
    });
  }

  function handleConstellationChange(value: string) {
    onFiltersChange({
      ...filters,
      category: activeCategory,
      constellation: value || undefined,
    });
  }

  function handleSearchSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSuggestOpen(false);
    setEditedSearch(null);
    const trimmed = searchValue.trim();
    onFiltersChange({
      ...filters,
      category: activeCategory,
      query: trimmed || undefined,
    });
  }

  function handleSelectSuggestion(item: CatalogSearchItemDto) {
    const term = item.messier ?? item.designation;
    setEditedSearch(null);
    setSuggestions([]);
    setIsSuggestOpen(false);
    onFiltersChange({
      ...filters,
      category: activeCategory,
      query: term,
    });
  }

  function handleClearFilters() {
    setEditedSearch(null);
    setSuggestions([]);
    setIsSuggestOpen(false);
    onFiltersChange({ category: isDeepSky ? "cielo-profundo" : "planetaria" });
  }

  return (
    <section
      aria-label={isDeepSky ? "Filtros de cielo profundo" : "Filtros de observación planetaria"}
      className="border-border/80 bg-card/70 rounded-2xl border p-4 backdrop-blur-xl sm:p-5"
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {isDeepSky ? (
            <div
              className="flex flex-wrap items-center gap-2"
              role="group"
              aria-label="Tipo de objeto de cielo profundo"
            >
              {DEEP_SKY_CATEGORIES.map((category) => {
                const active = activeCategory === category;
                const label =
                  category === "cielo-profundo"
                    ? "Todo cielo profundo"
                    : getCategoryLabelEs(category);
                return (
                  <button
                    key={category}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectDeepSkyCategory(category)}
                    className={cn(
                      "min-h-9 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors duration-150",
                      active
                        ? "border-primary bg-primary text-primary-foreground font-semibold"
                        : "border-border/80 bg-background/75 text-muted-foreground hover:border-primary/45 hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-muted-foreground text-xs">
              Archivo planetario: planetas, Luna, eclipses y eventos del Sistema Solar.
            </p>
          )}

          <p className="text-muted-foreground type-telemetry text-xs">
            {isLoading
              ? "Actualizando archivo…"
              : `${totalVisible} ${totalVisible === 1 ? "captura" : "capturas"}`}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
          <div
            ref={containerRef}
            className={cn("relative", showConstellationSelect ? "md:col-span-6" : "md:col-span-9")}
          >
            <label
              htmlFor={searchInputId}
              className="text-muted-foreground mb-1.5 block text-xs font-medium"
            >
              {isDeepSky ? "Buscar por objeto, catálogo o título" : "Buscar captura planetaria"}
            </label>
            <form onSubmit={handleSearchSubmit} className="relative flex items-center gap-2">
              <div className="relative flex-1">
                <Search
                  className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id={searchInputId}
                  type="search"
                  value={searchValue}
                  placeholder={
                    isDeepSky ? "Ej. M31, NGC 7000, Orión…" : "Ej. Saturno, Luna, Júpiter…"
                  }
                  autoComplete="off"
                  role={isDeepSky ? "combobox" : undefined}
                  aria-expanded={
                    isDeepSky ? isSuggestOpen && searchValue.trim().length >= 2 : undefined
                  }
                  aria-controls={isDeepSky ? listboxId : undefined}
                  aria-autocomplete={isDeepSky ? "list" : undefined}
                  onChange={(event) => {
                    const nextText = event.target.value;
                    setEditedSearch({ baseQuery: filters.query, text: nextText });
                    if (nextText.trim().length < 2) {
                      setSuggestions([]);
                      setIsSuggestOpen(false);
                    }
                  }}
                  onFocus={() => {
                    if (isDeepSky && searchValue.trim().length >= 2 && suggestions.length > 0) {
                      setIsSuggestOpen(true);
                    }
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Escape" && isSuggestOpen) {
                      event.stopPropagation();
                      setIsSuggestOpen(false);
                    }
                  }}
                  className="border-input bg-background/65 text-foreground placeholder:text-muted-foreground/75 focus-visible:ring-ring h-10 w-full rounded-xl border pr-3 pl-9 text-sm backdrop-blur-sm outline-none focus-visible:ring-2"
                />
              </div>
              <Button
                type="submit"
                variant="secondary"
                size="default"
                className="h-10 shrink-0 rounded-xl"
              >
                Buscar
              </Button>
            </form>

            {isDeepSky &&
              isSuggestOpen &&
              searchValue.trim().length >= 2 &&
              suggestions.length > 0 && (
                <ul
                  id={listboxId}
                  role="listbox"
                  aria-label="Sugerencias del catálogo OpenNGC"
                  className="border-border bg-card/92 absolute z-30 mt-1.5 max-h-64 w-full overflow-y-auto rounded-xl border p-1.5 shadow-lg backdrop-blur-xl"
                >
                  {suggestions.map((item) => {
                    const primaryLabel = item.messier
                      ? `${item.messier} · ${item.designation}`
                      : item.designation;
                    return (
                      <li
                        key={item.id}
                        role="option"
                        aria-selected={false}
                        tabIndex={0}
                        onClick={() => handleSelectSuggestion(item)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            handleSelectSuggestion(item);
                          }
                        }}
                        className="hover:bg-accent focus-visible:bg-accent flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm outline-none"
                      >
                        <div className="min-w-0">
                          <span className="text-foreground type-telemetry font-medium">
                            {primaryLabel}
                          </span>
                          {item.commonName && (
                            <span className="text-muted-foreground ml-2 truncate text-xs">
                              {item.commonName}
                            </span>
                          )}
                        </div>
                        <span className="text-muted-foreground shrink-0 text-xs">
                          {item.constellationName ?? item.objectTypeLabel}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
          </div>

          {showConstellationSelect && (
            <div className="md:col-span-4">
              <label
                htmlFor={constellationId}
                className="text-muted-foreground mb-1.5 block text-xs font-medium"
              >
                Constelación
              </label>
              <select
                id={constellationId}
                value={filters.constellation ?? ""}
                onChange={(event) => handleConstellationChange(event.target.value)}
                className="border-input bg-background/65 text-foreground focus-visible:ring-ring h-10 w-full rounded-xl border px-3 text-sm backdrop-blur-sm outline-none focus-visible:ring-2"
              >
                <option value="">Todas las constelaciones</option>
                {facets.constellations.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div
            className={cn(
              "flex md:justify-end",
              showConstellationSelect ? "md:col-span-2" : "md:col-span-3",
            )}
          >
            {hasActiveFilters ? (
              <Button
                type="button"
                variant="outline"
                onClick={handleClearFilters}
                className="h-10 w-full rounded-xl md:w-auto"
              >
                <X className="size-4" aria-hidden="true" />
                <span>Limpiar filtros</span>
              </Button>
            ) : isDeepSky ? (
              <div className="text-muted-foreground/80 hidden h-10 items-center gap-1.5 text-xs md:inline-flex">
                <Sparkles className="text-primary size-3.5" aria-hidden="true" />
                <span>Catálogo OpenNGC</span>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
