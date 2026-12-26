"use client";

import type { Route } from "next";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ExternalLink, Layers, Loader2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ViewerProvider } from "@/components/viewer/viewer-provider";
import { ViewerWorkspace } from "@/components/viewer/viewer-workspace";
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
  readonly realm: CelestialCategoryId;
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
  readonly realm: CelestialCategoryId;
  readonly onClose: () => void;
  readonly onExploreObject?: (query: string, realm: CelestialCategoryId) => void;
}

function CaptureDetailDialog({
  slug,
  previewPhoto,
  realm,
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
  const groupItemCount = activePhoto?.mediaCount ?? previewPhoto?.mediaCount ?? 1;
  const directHref = `/capturas/${slug}?desde=${realm}` as Route;
  const dialogLabel =
    detailForSlug?.title ?? previewPhoto?.title ?? "Vista ampliada de captura astronómica";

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
      className="bg-background/68 fixed inset-0 z-50 overflow-y-auto backdrop-blur-lg"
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
        className="mx-auto max-w-[1440px] space-y-5 px-4 pt-6 pb-14 sm:px-8 sm:pt-8"
      >
        <div className="border-border/75 bg-card/70 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 backdrop-blur-xl">
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClose}
              className="rounded-full"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              <span>Volver a la galería</span>
            </Button>

            {groupItemCount > 1 && (
              <Badge variant="secondary" className="type-telemetry gap-1.5">
                <Layers className="size-3" aria-hidden="true" />
                <span>{`Grupo · ${groupItemCount} elementos`}</span>
              </Badge>
            )}

            {isLoadingDetail && activePhoto && (
              <span className="text-muted-foreground inline-flex items-center gap-1.5 text-xs">
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                <span>Cargando telemetría y medios…</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={directHref}
              className="border-border/75 bg-background/60 text-primary hover:border-primary/50 hover:text-foreground focus-visible:ring-ring inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium backdrop-blur-md transition-colors outline-none focus-visible:ring-2"
            >
              <span>Enlace directo</span>
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </Link>

            <Button
              ref={closeButtonRef}
              type="button"
              variant="outline"
              size="icon"
              aria-label="Cerrar visor"
              onClick={onClose}
              className="rounded-full"
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>

        {hasError && (
          <div
            role="alert"
            className="border-border bg-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 text-sm"
          >
            <p className="text-foreground">
              No se pudo cargar la ficha técnica ni los medios del grupo de esta captura.
            </p>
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

        {activePhoto ? (
          <ViewerProvider
            key={activePhoto.id}
            photo={activePhoto}
            headingLevel="h2"
            onExploreObject={onExploreObject}
          >
            <ViewerWorkspace />
          </ViewerProvider>
        ) : isLoadingDetail ? (
          <div
            aria-busy="true"
            aria-label="Cargando ficha de la captura"
            className="grid grid-cols-1 gap-6 lg:grid-cols-12"
          >
            <div className="border-border/60 bg-card/60 h-[62dvh] min-h-[380px] animate-pulse rounded-2xl border lg:col-span-8" />
            <div className="border-border/60 bg-card/60 h-[62dvh] min-h-[380px] animate-pulse rounded-2xl border lg:col-span-4" />
          </div>
        ) : null}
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
  realm,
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
          realm={realm}
          onClose={onClose}
          onExploreObject={onExploreObject}
        />
      )}
    </AnimatePresence>,
    document.body,
  );
}
