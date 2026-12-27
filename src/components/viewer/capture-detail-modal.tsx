"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ViewerProvider } from "@/components/viewer/viewer-provider";
import { ViewerSkeleton } from "@/components/viewer/viewer-skeleton";
import { ViewerMediaStrip } from "@/components/viewer/viewer-media-strip";
import { ViewerHeader, ViewerWorkspace } from "@/components/viewer/viewer-workspace";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import type { CelestialCategoryId } from "@/lib/observatory/catalog-preview";
import type {
  PublicPhotoVariantDto,
  PublishedPhotoCardDto,
  PublishedPhotoDetailDto,
} from "@/lib/schemas/photos";

export interface CaptureDetailModalProps {
  readonly slug: string | null;
  readonly previewPhoto: PublishedPhotoCardDto | null;
  readonly onClose: () => void;
  readonly onExploreObject?: (query: string, realm: CelestialCategoryId) => void;
}

function buildFallbackDetail(preview: PublishedPhotoCardDto): PublishedPhotoDetailDto {
  const variants: PublicPhotoVariantDto[] = [];
  if (preview.webVariant) variants.push(preview.webVariant);
  if (preview.thumbVariant) variants.push(preview.thumbVariant);

  return {
    ...preview,
    isoOrGain: null,
    sensorTempC: null,
    pixelScaleArcsec: null,
    orientationDeg: null,
    equipment: null,
    variants,
    media: [],
    detectedObjects: [],
  };
}

interface CaptureDetailDialogProps {
  readonly slug: string;
  readonly previewPhoto: PublishedPhotoCardDto | null;
  readonly onClose: () => void;
  readonly onExploreObject?: (query: string, realm: CelestialCategoryId) => void;
}

function CaptureDetailDialog({
  slug,
  previewPhoto,
  onClose,
  onExploreObject,
}: CaptureDetailDialogProps) {
  const reducedMotion = useReducedMotion();
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const [loadedDetail, setLoadedDetail] = useState<PublishedPhotoDetailDto | null>(null);
  const [hasError, setHasError] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);

  const detailForSlug = loadedDetail?.slug === slug ? loadedDetail : null;
  const isLoadingDetail = !detailForSlug && !hasError;

  useEffect(() => {
    const controller = new AbortController();
    const loadDetail = async () => {
      try {
        const response = await fetch(`/api/photos/${encodeURIComponent(slug)}`, {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error("No se pudo cargar el detalle");
        }
        const payload = (await response.json()) as { photo: PublishedPhotoDetailDto };
        if (!controller.signal.aborted) {
          setLoadedDetail(payload.photo);
          setHasError(false);
        }
      } catch (error) {
        if ((error as Error).name !== "AbortError") {
          setHasError(true);
        }
      }
    };

    void loadDetail();
    return () => controller.abort();
  }, [retryNonce, slug]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus({ preventScroll: true });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (event.target instanceof Element && event.target.closest('[data-zoomed="true"]')) return;
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown, { capture: true });
    };
  }, [onClose]);

  const fallbackDetail = useMemo(
    () => (previewPhoto && previewPhoto.slug === slug ? buildFallbackDetail(previewPhoto) : null),
    [previewPhoto, slug],
  );

  const activePhoto = detailForSlug ?? fallbackDetail;
  const dialogLabel =
    detailForSlug?.title ?? previewPhoto?.title ?? "Vista ampliada de captura astronómica";

  const header = (
    <>
      <ViewerHeader
        back={
          <>
            <Button
              ref={closeButtonRef}
              type="button"
              variant="ghost"
              onClick={onClose}
              className="min-h-11 min-w-11 rounded-full px-2 text-[13px] transition-colors"
            >
              <ArrowLeft aria-hidden="true" />
              <span className="max-[680px]:group-has-[[role=group]]/header:sr-only">
                Volver a la galería
              </span>
            </Button>
            {isLoadingDetail && activePhoto && (
              <span role="status" aria-label="Cargando ficha">
                <Loader2 className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
              </span>
            )}
          </>
        }
      >
        {activePhoto && <ViewerMediaStrip />}
      </ViewerHeader>
      {hasError && (
        <div
          role="alert"
          className="border-border flex flex-wrap items-center justify-between gap-3 border-y py-3 text-sm"
        >
          <p className="text-foreground">No se pudo cargar el detalle de la captura.</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setHasError(false);
              setRetryNonce((prev) => prev + 1);
            }}
          >
            Reintentar
          </Button>
        </div>
      )}
    </>
  );

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={dialogLabel}
      initial={reducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={
        reducedMotion
          ? { opacity: 0 }
          : { opacity: 0, transition: { duration: 0.22, ease: "easeIn" } }
      }
      transition={reducedMotion ? { duration: 0 } : { duration: 0.26, ease: "easeOut" }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      className="bg-background/95 fixed inset-0 z-50 overflow-y-auto overscroll-contain backdrop-blur-lg"
    >
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, scale: 0.945, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={
          reducedMotion
            ? { opacity: 0 }
            : { opacity: 0, scale: 0.97, y: 6, transition: { duration: 0.2, ease: "easeIn" } }
        }
        transition={reducedMotion ? { duration: 0 } : { duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            onClose();
          }
        }}
        className="mx-auto max-w-[1440px] space-y-4 px-4 pt-2 pb-8 sm:px-8 sm:pt-4"
      >
        {activePhoto ? (
          <ViewerProvider
            key={activePhoto.id}
            photo={activePhoto}
            headingLevel="h2"
            onExploreObject={onExploreObject}
          >
            {header}
            <ViewerWorkspace />
          </ViewerProvider>
        ) : (
          <>
            {header}
            {isLoadingDetail && (
              <div aria-busy="true" aria-label="Cargando ficha de la captura">
                <ViewerSkeleton />
              </div>
            )}
          </>
        )}
      </motion.div>
    </motion.div>
  );
}

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

/**
 * Full-screen expanded capture group viewer modal portaled to `document.body` above gallery/header stacking contexts.
 */
export function CaptureDetailModal({
  slug,
  previewPhoto,
  onClose,
  onExploreObject,
}: CaptureDetailModalProps) {
  const isClient = useIsClient();
  if (!isClient) {
    return null;
  }

  return createPortal(
    <AnimatePresence>
      {slug && (
        <CaptureDetailDialog
          key={slug}
          slug={slug}
          previewPhoto={previewPhoto}
          onClose={onClose}
          onExploreObject={onExploreObject}
        />
      )}
    </AnimatePresence>,
    document.body,
  );
}
