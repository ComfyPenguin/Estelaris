"use client";

import { Film, Image as PhotoIcon, ScanSearch, Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useViewer } from "@/components/viewer/viewer-provider";
import { cn } from "@/lib/utils";

const views = {
  photo: { label: "Foto", Icon: PhotoIcon },
  details: { label: "Detalles", Icon: ScanSearch },
  process: { label: "Proceso", Icon: Film },
};

export function ViewerMediaStrip() {
  const { view, availableViews, selectView, poster, isVideo, isPaused, togglePlayback } =
    useViewer();
  if (availableViews.length === 1) return null;

  const activeIndex = availableViews.indexOf(view);

  return (
    <>
      <div
        role="group"
        aria-label="Vistas de la captura"
        className={cn(
          "border-border bg-background/70 col-start-2 row-start-1 max-w-full min-w-0 justify-self-center rounded-full border p-1",
          availableViews.length === 2 ? "w-62" : "w-92 min-[680px]:w-[clamp(18rem,39vw,23rem)]",
        )}
      >
        <div className="relative grid auto-cols-fr grid-flow-col">
          <span
            aria-hidden="true"
            className="bg-primary/15 ring-primary/25 pointer-events-none absolute inset-y-0 left-0 rounded-full ring-1 ring-inset motion-safe:transition-transform motion-safe:duration-250 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              width: `${100 / availableViews.length}%`,
              transform: `translateX(${activeIndex * 100}%)`,
            }}
          />
          {availableViews.map((id) => {
            const { label, Icon } = views[id];
            return (
              <button
                key={id}
                type="button"
                aria-pressed={view === id}
                onClick={() => selectView(id)}
                className="text-muted-foreground hover:text-foreground aria-pressed:text-foreground @container relative inline-flex min-h-10 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-full px-1 text-xs font-medium transition-colors duration-150 focus-visible:-outline-offset-2 sm:gap-2 sm:text-[13px]"
              >
                <Icon className="hidden size-4 shrink-0 @min-[5rem]:block" aria-hidden="true" />
                {label}
              </button>
            );
          })}
        </div>
      </div>
      {(isVideo || poster) && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="col-start-3 row-start-1 min-h-11 min-w-11 justify-self-end rounded-full"
          onClick={togglePlayback}
        >
          {isPaused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
          <span className="sr-only min-[680px]:not-sr-only">
            {isPaused ? "Reproducir" : "Pausar"} {isVideo ? "vídeo" : "GIF"}
          </span>
        </Button>
      )}
    </>
  );
}
