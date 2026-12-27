import type { Route } from "next";
import { redirect } from "next/navigation";
import { parsePublishedPhotosSearchParams } from "@/lib/schemas/photos";

export const dynamic = "force-dynamic";

interface CapturasPageProps {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function CapturasPage({ searchParams }: CapturasPageProps) {
  const rawParams = await searchParams;
  const parsed = parsePublishedPhotosSearchParams(rawParams);
  const filters = parsed.success ? parsed.data : null;

  const escena = filters?.category === "planetaria" ? "planetaria" : "cielo-profundo";
  const nextParams = new URLSearchParams({
    escena,
    vista: "galeria",
  });

  if (filters?.category && filters.category !== escena) {
    nextParams.set("tipo", filters.category);
  }
  if (filters?.constellation && escena === "cielo-profundo") {
    nextParams.set("constellation", filters.constellation);
  }
  if (filters?.query) {
    nextParams.set("q", filters.query);
  }

  redirect(`/?${nextParams.toString()}` as Route);
}
