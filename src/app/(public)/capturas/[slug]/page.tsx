import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PublicFooter } from "@/components/layout/public-footer";
import { ViewerProvider } from "@/components/viewer/viewer-provider";
import { ViewerMediaStrip } from "@/components/viewer/viewer-media-strip";
import { ViewerHeader, ViewerWorkspace } from "@/components/viewer/viewer-workspace";
import { slugSchema } from "@/lib/schemas/photos";
import { getPublishedPhotoDetail } from "@/server/data/photos";

export const dynamic = "force-dynamic";

interface CaptureDetailPageProps {
  readonly params: Promise<{ slug: string }>;
  readonly searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: CaptureDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const parsedSlug = slugSchema.safeParse(slug);
  if (!parsedSlug.success) {
    return { title: "Captura no encontrada" };
  }

  const photo = await getPublishedPhotoDetail(parsedSlug.data);
  if (!photo) {
    return { title: "Captura no encontrada" };
  }

  const ogImage = photo.webVariant ?? photo.thumbVariant;
  const description =
    photo.description ??
    `Observación astronómica ${photo.primaryObjectLabel ? `de ${photo.primaryObjectLabel} ` : ""}con telemetría astrométrica y equipo óptico en Estelaris.`;

  return {
    title: photo.title,
    description,
    openGraph: {
      title: `${photo.title} · Estelaris`,
      description,
      type: "article",
      ...(ogImage
        ? {
            images: [
              {
                url: ogImage.url,
                ...(ogImage.width ? { width: ogImage.width } : {}),
                ...(ogImage.height ? { height: ogImage.height } : {}),
                alt: photo.title,
              },
            ],
          }
        : {}),
    },
  };
}

export default async function CaptureDetailPage({ params, searchParams }: CaptureDetailPageProps) {
  const [{ slug }, resolvedSearch] = await Promise.all([
    params,
    searchParams ?? Promise.resolve({} as Record<string, string | string[] | undefined>),
  ]);
  const parsedSlug = slugSchema.safeParse(slug);
  if (!parsedSlug.success) {
    notFound();
  }

  const photo = await getPublishedPhotoDetail(parsedSlug.data);
  if (!photo) {
    notFound();
  }

  const rawDesde = resolvedSearch.desde;
  const desde = Array.isArray(rawDesde) ? rawDesde[0] : rawDesde;
  const backRealm =
    desde === "planetaria" || (desde !== "cielo-profundo" && photo.primaryCategory === "planetaria")
      ? "planetaria"
      : "cielo-profundo";
  const backHref = `/?escena=${backRealm}&vista=galeria` as Route;
  const backLabel = backRealm === "planetaria" ? "Volver a Planetario" : "Volver a Cielo profundo";

  return (
    <>
      <main
        id="contenido-principal"
        tabIndex={-1}
        className="min-h-[calc(100dvh-5rem)] outline-none [--viewer-header-height:8.5rem]"
      >
        <div className="mx-auto max-w-7xl space-y-3 px-4 pt-19 pb-12 sm:px-8">
          <ViewerProvider key={photo.id} photo={photo}>
            <ViewerHeader
              back={
                <nav aria-label="Ruta de navegación">
                  <Link
                    href={backHref}
                    className="text-primary hover:text-foreground hover:bg-accent inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full px-2 text-[13px] font-medium transition-colors"
                  >
                    <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
                    <span className="max-md:group-has-[[role=group]]/header:sr-only">
                      {backLabel}
                    </span>
                  </Link>
                </nav>
              }
            >
              <ViewerMediaStrip />
            </ViewerHeader>
            <ViewerWorkspace />
          </ViewerProvider>
        </div>
      </main>
      <PublicFooter />
    </>
  );
}
