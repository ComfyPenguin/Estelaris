import type { Route } from "next";
import Image from "next/image";
import Link from "next/link";

/**
 * Public Spanish observatory footer returning cleanly to the interactive orbital sky and realm galleries.
 */
export function PublicFooter() {
  return (
    <footer className="border-border/70 bg-card border-t">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-8 text-sm sm:flex-row sm:items-center sm:px-8">
        <div className="space-y-1.5">
          <Image
            src="/brand/logo-lunar.svg"
            alt="Estelaris"
            width={123}
            height={20}
            className="h-5 w-auto"
          />
          <p className="text-muted-foreground text-xs">
            Observatorio digital de astrofotografía de cielo profundo · estelaris.space
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-xs">
          <Link
            href="/"
            className="text-primary hover:text-foreground underline-offset-4 transition-colors duration-150 hover:underline"
          >
            Volver al cielo orbital
          </Link>
          <Link
            href={"/?escena=planetaria&vista=galeria" as Route}
            className="text-primary hover:text-foreground underline-offset-4 transition-colors duration-150 hover:underline"
          >
            Planetario
          </Link>
          <Link
            href={"/?escena=cielo-profundo&vista=galeria" as Route}
            className="text-primary hover:text-foreground underline-offset-4 transition-colors duration-150 hover:underline"
          >
            Cielo profundo
          </Link>
          <span className="text-muted-foreground/80 type-telemetry">© 2026 Estelaris</span>
        </div>
      </div>
    </footer>
  );
}
