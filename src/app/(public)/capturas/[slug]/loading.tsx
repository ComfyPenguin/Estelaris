import { ViewerSkeleton } from "@/components/viewer/viewer-skeleton";

export default function CaptureDetailLoading() {
  return (
    <main id="contenido-principal" tabIndex={-1} className="min-h-dvh outline-none">
      <div
        className="mx-auto max-w-7xl space-y-2 px-4 pt-18 pb-12 sm:px-8"
        aria-busy="true"
        aria-label="Cargando visor de captura"
      >
        <div className="flex h-10 items-center">
          <div className="bg-card h-4 w-36 rounded motion-safe:animate-pulse" />
        </div>
        <ViewerSkeleton />
      </div>
    </main>
  );
}
