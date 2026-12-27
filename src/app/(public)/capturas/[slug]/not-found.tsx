import type { Route } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function CaptureNotFoundPage() {
  return (
    <main
      id="contenido-principal"
      tabIndex={-1}
      className="flex min-h-dvh items-center justify-center px-4 pt-20 pb-16 outline-none sm:px-8"
    >
      <div className="flex max-w-md flex-col items-center gap-6 text-center">
        <div className="space-y-2">
          <h1 className="text-foreground type-display text-2xl font-normal sm:text-3xl">
            Captura no encontrada
          </h1>
          <p className="text-muted-foreground type-body text-sm">
            Esta astrofotografía no está disponible en el archivo público o todavía no ha sido
            publicada.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button asChild>
            <Link href={"/?escena=cielo-profundo&vista=galeria" as Route}>Explorar galería</Link>
          </Button>
          <Button asChild variant="ghost">
            <Link href="/">Volver al observatorio</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
