"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useViewer } from "@/components/viewer/viewer-provider";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { useViewerGestures } from "@/hooks/use-viewer-gestures";
import { getPhotoMediaKindLabelEs } from "@/lib/schemas/photos";
import { cn } from "@/lib/utils";

interface Frame {
  view: ReturnType<typeof useViewer>["view"];
  src: string;
  alt: string;
  width: number;
  height: number;
  videoType?: string;
  alternate?: string;
  poster?: string;
}

function MediaLayer({
  frame,
  previous,
  fading,
  onReady,
  onError,
  onFinish,
}: {
  frame: Frame;
  previous?: boolean;
  fading?: boolean;
  onReady?: () => void;
  onError?: () => void;
  onFinish?: () => void;
}) {
  const { isPaused, pausePlayback, onVideoError } = useViewer();
  const videoRef = useRef<HTMLVideoElement>(null);
  const { src, alt, width, height, videoType, alternate, poster } = frame;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (previous || isPaused) {
      if (!video.paused) video.pause();
    } else if (video.paused && video.readyState >= 2) {
      void video.play().catch(pausePlayback);
    }
  }, [previous, isPaused, pausePlayback]);

  const attributes = {
    width,
    height,
    "aria-hidden": previous,
    className: cn(
      "size-full object-contain",
      previous && "bg-background pointer-events-none absolute inset-0",
      fading && "animate-[viewer-fade-out_240ms_ease-out_forwards]",
    ),
    onAnimationEnd: fading ? onFinish : undefined,
  };

  if (videoType) {
    return (
      <video
        {...attributes}
        ref={videoRef}
        aria-label={alt}
        muted
        loop
        playsInline
        autoPlay={!isPaused && !previous}
        preload="auto"
        poster={poster}
        onLoadedData={onReady}
        onError={(event) => {
          if (!previous && event.target === event.currentTarget) onVideoError();
        }}
      >
        <source
          src={src}
          type={videoType}
          onError={previous || alternate ? undefined : onVideoError}
        />
        {alternate && (
          <source src={alternate} type="video/mp4" onError={previous ? undefined : onVideoError} />
        )}
      </video>
    );
  }

  const image = (
    // eslint-disable-next-line @next/next/no-img-element -- Pre-optimized R2 media
    <img
      {...attributes}
      src={src}
      alt={previous ? "" : alt}
      fetchPriority="high"
      draggable={false}
      onLoad={onReady}
      onError={onError}
    />
  );
  return alternate ? (
    <picture className="contents">
      <source srcSet={alternate} type="image/avif" />
      {image}
    </picture>
  ) : (
    image
  );
}

function ViewerMedia({ frame, onError }: { frame: Frame; onError?: () => void }) {
  const reducedMotion = useReducedMotion();
  const [visible, setVisible] = useState(frame);
  const [fadingTo, setFadingTo] = useState<string | null>(null);
  const changingView = visible.view !== frame.view;

  if (fadingTo !== null && fadingTo !== frame.src) setFadingTo(null);

  function finish() {
    setVisible(frame);
    setFadingTo(null);
  }

  return (
    <>
      <MediaLayer
        key={frame.view}
        frame={frame}
        onReady={() => {
          if (!changingView && visible.src === frame.src) return;
          if (reducedMotion || !changingView) finish();
          else setFadingTo(frame.src);
        }}
        onError={onError ?? finish}
      />
      {changingView && (
        <MediaLayer
          key={visible.view}
          frame={visible}
          previous
          fading={fadingTo === frame.src}
          onFinish={finish}
        />
      )}
    </>
  );
}

export function ViewerCanvas({ className }: { readonly className?: string }) {
  const helpId = useId();
  const {
    photo,
    view,
    availableViews,
    media,
    selectView,
    poster,
    isPaused,
    isVideo,
    alternate,
    videoUnavailable,
  } = useViewer();
  const [originalFailed, setOriginalFailed] = useState(false);
  const full = photo.variants.find((variant) => variant.kind === "full");
  const primary =
    photo.webVariant ??
    photo.variants.find((variant) => variant.kind === "web") ??
    full ??
    photo.thumbVariant ??
    photo.variants.find((variant) => variant.kind === "thumb");
  const displayWidth = primary?.width ?? 2400;
  const displayHeight = primary?.height ?? 1600;
  const width = media?.width ?? displayWidth;
  const height = media?.height ?? displayHeight;
  const zoomable = !isVideo && !videoUnavailable && !media?.isAnimated;
  const { handlers, isZoomed, isAnimating, scale, reset, transform } = useViewerGestures(
    view,
    zoomable,
    width / height,
    (step) => {
      const next = availableViews[availableViews.indexOf(view) + step];
      if (next) selectView(next);
    },
  );
  const zoomLabel = `${Number(scale.toFixed(1))}×`;
  const title = media && (media.title?.trim() || getPhotoMediaKindLabelEs(media.kind));
  const alt = title ? `${photo.title} — ${title}` : photo.title;
  const useOriginal = !media && isZoomed && !originalFailed && full && full.url !== primary?.url;
  const src = useOriginal
    ? full.url
    : !isVideo && poster && isPaused
      ? poster
      : (media?.url ?? primary?.url);

  return (
    <figure className={cn("min-w-0", className)}>
      <div
        {...handlers}
        role="region"
        tabIndex={zoomable ? 0 : undefined}
        aria-label={`Visor de ${photo.title}`}
        aria-describedby={zoomable ? helpId : undefined}
        data-zoomed={isZoomed}
        style={{ aspectRatio: `${displayWidth} / ${displayHeight}` }}
        className={cn(
          "relative flex max-h-[62svh] min-h-48 w-full items-center justify-center overflow-hidden rounded-lg bg-black/30 select-none focus-visible:-outline-offset-2 lg:max-h-[max(20rem,calc(100svh-var(--viewer-header-height,5rem)-1.5rem))] lg:min-h-[min(55svh,32rem)]",
          isZoomed
            ? "cursor-grab touch-none active:cursor-grabbing"
            : zoomable
              ? "cursor-zoom-in touch-pan-y"
              : "[touch-action:pan-y_pinch-zoom]",
        )}
      >
        {videoUnavailable ? (
          <p role="status" className="text-muted-foreground text-sm">
            No se pudo reproducir el vídeo.
          </p>
        ) : src ? (
          <div
            className={cn(
              "relative size-full",
              zoomable && "will-change-transform",
              isAnimating &&
                "motion-safe:transition-transform motion-safe:duration-240 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]",
            )}
            style={{ transform }}
          >
            <ViewerMedia
              frame={{
                src,
                alt,
                view,
                width,
                height,
                videoType: isVideo ? media?.mimeType : undefined,
                alternate: alternate?.url,
                poster: poster ?? undefined,
              }}
              onError={useOriginal ? () => setOriginalFailed(true) : undefined}
            />
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">Imagen de alta resolución no disponible.</p>
        )}
        {isZoomed && (
          <button
            type="button"
            onClick={reset}
            aria-label={`Restablecer zoom (${zoomLabel})`}
            className="border-border/70 bg-background/80 text-foreground hover:bg-background/95 absolute right-3 bottom-3 z-10 inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-3 text-xs font-medium backdrop-blur-md transition-colors focus-visible:-outline-offset-2 motion-safe:animate-[viewer-pill-in_180ms_cubic-bezier(0.22,1,0.36,1)]"
          >
            <span className="type-telemetry tabular-nums">{zoomLabel}</span>
            <RotateCcw className="text-muted-foreground size-3.5 shrink-0" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">Restablecer</span>
          </button>
        )}
      </div>
      {zoomable && (
        <span id={helpId} className="sr-only">
          Haz clic, usa Ctrl o Cmd con la rueda, pellizca con dos dedos o pulsa + y − para ampliar.
          Arrastra o usa las flechas para desplazarte. Pulsa 0 o Escape para restablecer.
        </span>
      )}
    </figure>
  );
}
