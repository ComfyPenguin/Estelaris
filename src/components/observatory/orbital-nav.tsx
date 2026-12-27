"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface OrbitalNavProps {
  readonly scrollProgress: number;
  readonly isDeepSky: boolean;
  readonly isTraveling: boolean;
  readonly reducedMotion: boolean;
  readonly onSelectStop: (stop: 1 | 2) => void;
}

function PlanetGlyph({ className }: { readonly className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      className={className}
      aria-hidden="true"
    >
      <circle cx="8" cy="8" r="3.2" />
      <ellipse cx="8" cy="8" rx="6.6" ry="2.1" transform="rotate(-22 8 8)" />
    </svg>
  );
}

function SingularityGlyph({ className }: { readonly className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      className={className}
      aria-hidden="true"
    >
      <circle cx="8" cy="8" r="2.2" fill="currentColor" stroke="none" />
      <circle cx="8" cy="8" r="4.6" strokeOpacity="0.7" />
      <path d="M2.2 8a5.8 5.8 0 0 1 11.6 0" strokeOpacity="0.38" />
    </svg>
  );
}

/**
 * Minimalist frosted-glass orbital waypoint dock connecting Planetario (Saturn)
 * and Cielo profundo (Gargantua) with a live trajectory beacon.
 */
export function OrbitalNav({
  scrollProgress,
  isDeepSky,
  isTraveling,
  reducedMotion,
  onSelectStop,
}: OrbitalNavProps) {
  const clampedProgress = Math.max(
    0,
    Math.min(1, Number.isFinite(scrollProgress) ? scrollProgress : 0),
  );

  return (
    <nav
      aria-label="Navegación orbital"
      className="border-border/75 bg-card/65 pointer-events-auto mx-auto inline-flex max-w-full items-center gap-1 rounded-full border p-1.5 backdrop-blur-xl sm:gap-2"
    >
      <button
        type="button"
        disabled={isTraveling}
        aria-current={!isDeepSky ? "location" : undefined}
        aria-label={isTraveling ? "En tránsito" : isDeepSky ? "Volver a Saturno" : undefined}
        onClick={() => {
          if (isDeepSky && !isTraveling) {
            onSelectStop(1);
          }
        }}
        className={cn(
          "group inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-200 sm:px-4 sm:text-sm",
          !isDeepSky
            ? "border-primary/35 bg-primary/14 text-foreground cursor-default border"
            : "text-muted-foreground hover:bg-accent/70 hover:text-foreground border border-transparent",
          isTraveling && "cursor-not-allowed opacity-70",
        )}
      >
        {isDeepSky && (
          <ArrowLeft
            className="size-3.5 shrink-0 transition-transform duration-200 group-hover:-translate-x-0.5"
            aria-hidden="true"
          />
        )}
        <PlanetGlyph className="size-3.5 shrink-0" />
        <span>{isDeepSky ? "Saturno" : "Planetario"}</span>
      </button>

      <div
        aria-hidden="true"
        data-orbital-progress={String(clampedProgress)}
        data-traveling={String(isTraveling)}
        className="relative mx-1 flex h-4 w-10 shrink-0 items-center sm:mx-2 sm:w-28"
      >
        <span className="bg-border/80 relative h-px w-full overflow-hidden rounded-full">
          <span
            className={cn(
              "bg-primary/65 block h-full origin-left",
              !reducedMotion && "transition-transform duration-75",
            )}
            style={{ transform: `scaleX(${clampedProgress})` }}
          />
        </span>
        <span className="bg-border/90 absolute left-0 size-1.5 -translate-x-1/2 rounded-full" />
        <span className="bg-border/90 absolute right-0 size-1.5 translate-x-1/2 rounded-full" />
        <span
          className={cn(
            "bg-foreground ring-primary/30 absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2",
            isTraveling && !reducedMotion && "ring-primary/55 scale-125",
          )}
          style={{ left: `${clampedProgress * 100}%` }}
        />
      </div>

      <button
        type="button"
        disabled={isTraveling}
        aria-current={isDeepSky ? "location" : undefined}
        aria-label={isTraveling ? "En tránsito" : !isDeepSky ? "Ir a cielo profundo" : undefined}
        onClick={() => {
          if (!isDeepSky && !isTraveling) {
            onSelectStop(2);
          }
        }}
        className={cn(
          "group inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-200 sm:px-4 sm:text-sm",
          isDeepSky
            ? "border-primary/35 bg-primary/14 text-foreground cursor-default border"
            : "text-muted-foreground hover:bg-accent/70 hover:text-foreground border border-transparent",
          isTraveling && "cursor-not-allowed opacity-70",
        )}
      >
        <SingularityGlyph className="size-3.5 shrink-0" />
        <span>Cielo profundo</span>
        {!isDeepSky && (
          <ArrowRight
            className="size-3.5 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        )}
      </button>
    </nav>
  );
}
