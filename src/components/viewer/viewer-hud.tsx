"use client";

import type { Route } from "next";
import Link from "next/link";
import { ChevronDown, ArrowUpRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useViewer } from "@/components/viewer/viewer-provider";
import {
  formatDeclination,
  formatExposureDuration,
  formatFieldOfView,
  formatFocalRatio,
  formatOrientation,
  formatPixelScale,
  formatRightAscension,
  formatSubframes,
  getCategoryLabelEs,
} from "@/lib/astro/coordinates";
import { cn } from "@/lib/utils";

function formatLongDateEs(isoString: string | null): string | null {
  if (!isoString) return null;
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function TelemetryRow({ label, value }: { readonly label: string; readonly value: string | null }) {
  if (!value) return null;
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className="text-muted-foreground max-w-[52%] shrink-0 text-[13px]">{label}</dt>
      <dd className="text-foreground type-telemetry min-w-0 text-right text-xs leading-relaxed wrap-anywhere">
        {value}
      </dd>
    </div>
  );
}

function TechnicalSection({
  title,
  children,
  open,
  onOpen,
}: {
  readonly title: string;
  readonly children: ReactNode;
  readonly open: boolean;
  readonly onOpen: () => void;
}) {
  return (
    <details open={open} className="viewer-section group border-border border-t">
      <summary
        aria-disabled={open}
        onClick={(event) => {
          event.preventDefault();
          if (!open) onOpen();
        }}
        className="text-foreground hover:text-primary flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium transition-colors group-open:cursor-default [&::-webkit-details-marker]:hidden"
      >
        {title}
        <ChevronDown
          className="text-muted-foreground size-4 shrink-0 group-open:rotate-180 motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out"
          aria-hidden="true"
        />
      </summary>
      <div className="min-h-0 overflow-hidden">
        <div className="pb-4">{children}</div>
      </div>
    </details>
  );
}

/**
 * Technical sidebar displaying astrometric calibration, exposure settings, optical rig, and detected catalog objects.
 */
export function ViewerHud({ className }: { readonly className?: string }) {
  const { photo, headingLevel, onExploreObject } = useViewer();
  const HeadingTag = headingLevel;
  const SubheadingTag = headingLevel === "h1" ? "h2" : "h3";

  const raLabel = formatRightAscension(photo.raDeg);
  const decLabel = formatDeclination(photo.decDeg);
  const fovLabel = formatFieldOfView(photo.fovWidthDeg, photo.fovHeightDeg);
  const scaleLabel = formatPixelScale(photo.pixelScaleArcsec);
  const orientationLabel = formatOrientation(photo.orientationDeg);
  const hasAstrometry = Boolean(raLabel || decLabel || fovLabel || scaleLabel || orientationLabel);

  const exposureLabel = formatExposureDuration(photo.exposureTotalSeconds);
  const subframesLabel = formatSubframes(photo.subframeCount, photo.subframeSeconds);
  const tempLabel =
    typeof photo.sensorTempC === "number" && Number.isFinite(photo.sensorTempC)
      ? `${photo.sensorTempC} °C`
      : null;

  const hasExposure = Boolean(
    exposureLabel || subframesLabel || photo.isoOrGain || tempLabel || photo.filtersSummary,
  );
  const equipment = photo.equipment;
  const [selectedSection, setSelectedSection] = useState<
    "exposure" | "astrometry" | "equipment" | null
  >(null);
  const section = selectedSection ?? (hasExposure ? "exposure" : "astrometry");

  const focalRatioLabel = equipment
    ? formatFocalRatio(equipment.focalLengthMm, equipment.apertureMm)
    : null;

  const capturedLabel = formatLongDateEs(photo.capturedAt);
  const publishedLabel = formatLongDateEs(photo.publishedAt);

  const category = photo.primaryCategory ? getCategoryLabelEs(photo.primaryCategory) : null;
  const objectLabel = photo.primaryObjectLabel;
  const metadata = [
    objectLabel && !photo.title.includes(objectLabel) ? objectLabel : null,
    category,
    capturedLabel ?? (publishedLabel ? `Publicada el ${publishedLabel}` : null),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <aside aria-label="Ficha técnica" className={cn("min-w-0 wrap-anywhere", className)}>
      <header className="pb-6">
        <HeadingTag className="type-display text-foreground text-2xl leading-tight font-medium sm:text-3xl">
          {photo.title}
        </HeadingTag>
        {metadata && <p className="text-primary mt-2 text-[13px]">{metadata}</p>}
        {photo.description && (
          <p className="text-muted-foreground type-body mt-4 text-sm">{photo.description}</p>
        )}
      </header>

      {hasExposure && (
        <TechnicalSection
          title="Exposición y captura"
          open={section === "exposure"}
          onOpen={() => setSelectedSection("exposure")}
        >
          <dl>
            <TelemetryRow label="Integración total" value={exposureLabel} />
            <TelemetryRow label="Subexposiciones" value={subframesLabel} />
            <TelemetryRow label="ISO / Ganancia" value={photo.isoOrGain} />
            <TelemetryRow label="Temperatura sensor" value={tempLabel} />
            <TelemetryRow label="Filtros" value={photo.filtersSummary} />
          </dl>
        </TechnicalSection>
      )}

      <TechnicalSection
        title="Astrometría"
        open={section === "astrometry"}
        onOpen={() => setSelectedSection("astrometry")}
      >
        {hasAstrometry ? (
          <dl>
            <TelemetryRow label="Ascensión Recta (RA)" value={raLabel} />
            <TelemetryRow label="Declinación (Dec)" value={decLabel} />
            <TelemetryRow label="Campo de visión (FOV)" value={fovLabel} />
            <TelemetryRow label="Escala de píxel" value={scaleLabel} />
            <TelemetryRow label="Orientación" value={orientationLabel} />
          </dl>
        ) : (
          <p className="text-muted-foreground text-sm">
            Sin calibración astrométrica disponible para esta captura.
          </p>
        )}
      </TechnicalSection>

      {equipment && (
        <TechnicalSection
          title="Equipo óptico"
          open={section === "equipment"}
          onOpen={() => setSelectedSection("equipment")}
        >
          <dl>
            <TelemetryRow label="Perfil" value={equipment.name} />
            <TelemetryRow label="Telescopio" value={equipment.telescope} />
            <TelemetryRow label="Cámara" value={equipment.camera} />
            <TelemetryRow label="Montura" value={equipment.mount} />
            <TelemetryRow label="Rueda de filtros" value={equipment.filterWheel} />
            <TelemetryRow
              label="Distancia focal"
              value={equipment.focalLengthMm ? `${equipment.focalLengthMm} mm` : null}
            />
            <TelemetryRow
              label="Apertura"
              value={equipment.apertureMm ? `${equipment.apertureMm} mm` : null}
            />
            <TelemetryRow label="Relación focal" value={focalRatioLabel} />
            <TelemetryRow
              label="Tamaño de píxel"
              value={equipment.pixelPitchUm ? `${equipment.pixelPitchUm} μm` : null}
            />
          </dl>
        </TechnicalSection>
      )}

      {photo.detectedObjects.length > 0 && (
        <section aria-labelledby="hud-objects" className="border-border border-t pt-4">
          <SubheadingTag id="hud-objects" className="text-foreground text-sm font-medium">
            Objetos detectados
          </SubheadingTag>

          <ul className="divide-border mt-1 divide-y">
            {photo.detectedObjects.map((item) => {
              const cat = item.catalogObject;
              const designation = cat?.messier ?? cat?.designation ?? item.rawLabel;
              const secondaryName = cat?.commonName ?? (cat?.messier ? cat.designation : null);
              const targetRealm =
                (cat?.category ?? photo.primaryCategory) === "planetaria"
                  ? "planetaria"
                  : "cielo-profundo";

              return (
                <li key={item.id}>
                  <Link
                    href={
                      `/?escena=${targetRealm}&vista=galeria&q=${encodeURIComponent(designation)}` as Route
                    }
                    onClick={(event) => {
                      if (
                        onExploreObject &&
                        event.button === 0 &&
                        !event.metaKey &&
                        !event.ctrlKey &&
                        !event.shiftKey &&
                        !event.altKey
                      ) {
                        event.preventDefault();
                        onExploreObject(designation, targetRealm);
                      }
                    }}
                    className="group flex items-center justify-between gap-3 py-3 text-xs leading-relaxed"
                  >
                    <div className="min-w-0">
                      <p className="text-primary group-hover:text-foreground text-[13px] font-medium underline-offset-4 group-hover:underline">
                        {designation}
                        {secondaryName ? ` · ${secondaryName}` : ""}
                      </p>
                      <p className="text-muted-foreground mt-1">
                        {cat
                          ? [
                              cat.objectTypeLabel,
                              cat.constellationName,
                              typeof cat.magnitude === "number"
                                ? `mag ${cat.magnitude.toFixed(1)}`
                                : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")
                          : "Objeto identificado"}
                      </p>
                    </div>
                    <span className="sr-only">Explorar</span>
                    <ArrowUpRight
                      aria-hidden="true"
                      className="text-muted-foreground group-hover:text-foreground size-4 shrink-0"
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </aside>
  );
}
