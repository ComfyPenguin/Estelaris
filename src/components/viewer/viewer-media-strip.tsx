"use client";

import { Badge } from "@/components/ui/badge";
import { useViewer } from "@/components/viewer/viewer-provider";
import { cn } from "@/lib/utils";

/**
 * Horizontal thumbnail switcher for multi-media capture groups (final photo, processing GIF, annotated stars).
 */
export function ViewerMediaStrip({ className }: { readonly className?: string }) {
  const { slides, activeSlideIndex, activeSlide, hasMultipleSlides, selectSlide } = useViewer();

  if (!hasMultipleSlides) {
    return null;
  }

  return (
    <div className={cn("space-y-2.5", className)}>
      {activeSlide && !activeSlide.isPrimary && activeSlide.caption && (
        <div className="border-border/70 bg-card/70 flex flex-wrap items-center gap-2 rounded-xl border px-3.5 py-2 text-xs backdrop-blur-xl">
          <Badge variant="secondary" className="shrink-0">
            {activeSlide.kindLabel}
          </Badge>
          <p className="text-muted-foreground">{activeSlide.caption}</p>
        </div>
      )}

      <div
        role="group"
        aria-label="Elementos del grupo de la captura"
        className="flex gap-2.5 overflow-x-auto pb-1"
      >
        {slides.map((slide, index) => {
          const isActive = index === activeSlideIndex;
          const previewSrc = slide.thumbUrl ?? slide.url;

          return (
            <button
              key={slide.id}
              type="button"
              aria-pressed={isActive}
              aria-label={`${slide.title} (${slide.kindLabel})`}
              onClick={() => selectSlide(index)}
              className={cn(
                "group focus-visible:ring-ring flex shrink-0 items-center gap-2.5 rounded-xl border p-1.5 pr-3 text-left transition-colors outline-none focus-visible:ring-2",
                isActive
                  ? "border-primary bg-card/78 ring-primary/45 ring-1 backdrop-blur-md"
                  : "border-border/70 bg-card/62 hover:border-border hover:bg-accent/70 backdrop-blur-md",
              )}
            >
              <div className="bg-background relative h-12 w-16 shrink-0 overflow-hidden rounded-lg">
                {previewSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element -- Pre-optimized R2 CDN thumbnail preview
                  <img
                    src={previewSrc}
                    alt=""
                    aria-hidden="true"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="bg-background/60 h-full w-full" aria-hidden="true" />
                )}
                {slide.isAnimated && (
                  <span className="type-telemetry bg-background/85 text-foreground ring-border/70 absolute right-1 bottom-1 rounded px-1 py-0.5 text-[9px] font-semibold tracking-wider uppercase ring-1">
                    GIF
                  </span>
                )}
              </div>

              <div className="min-w-0">
                <p
                  className={cn(
                    "type-telemetry text-[10px] font-medium tracking-wider uppercase",
                    isActive ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  {slide.kindLabel}
                </p>
                <p className="text-foreground max-w-36 truncate text-xs font-medium">
                  {slide.title}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
