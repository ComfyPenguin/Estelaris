// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { applyDrizzleMigrations, createInMemoryD1 } from "@tests/helpers/d1-sqlite";
import { createDb } from "@/db";
import { buildOpenNgcSeedSql, parseOpenNgcCsv } from "@/db/openngc";
import {
  catalogObjects,
  detectedObjects,
  equipmentProfiles,
  photoMedia,
  photos,
  photoVariants,
} from "@/db/schema";
import {
  fetchPublishedPhotoDetail,
  fetchPublishedPhotoFacets,
  fetchPublishedPhotosPage,
} from "@/server/data/photos";

function setupSeededDb() {
  const { sqlite, d1 } = createInMemoryD1();
  applyDrizzleMigrations(sqlite, path.resolve(process.cwd(), "drizzle"));
  const fixturePath = path.resolve(process.cwd(), "tests/fixtures/openngc-sample.csv");
  const csv = fs.readFileSync(fixturePath, "utf8");
  sqlite.exec(buildOpenNgcSeedSql(parseOpenNgcCsv(csv), 5));
  return createDb(d1);
}

describe("public photos DAL", () => {
  it("publishes process encodings as one view and flags video as animated", async () => {
    const db = setupSeededDb();
    await db.insert(photos).values({
      id: "demo",
      slug: "demo-test",
      title: "Test",
      status: "published",
      publishedAt: "2026-12-01T21:00:00Z",
    });
    for (const mimeType of ["video/mp4", "image/webp", "image/avif", "video/webm"]) {
      const ext = mimeType.split("/")[1]!;
      await db.insert(photoMedia).values({
        id: ext,
        photoId: "demo",
        kind: "process",
        mimeType,
        r2Key: `public/photos/demo/media/edit.${ext}`,
        sizeBytes: 100,
      });
    }
    const cdn = "https://cdn-dev.polaris.andypr.dev";
    const detail = await fetchPublishedPhotoDetail(db, cdn, "demo-test");
    expect(detail?.media.map((m) => m.id)).toEqual(["avif", "mp4", "webm", "webp"]);
    expect(detail?.media.filter((m) => m.isAnimated).map((m) => m.id)).toEqual(["mp4", "webm"]);
    expect(detail).toMatchObject({ mediaCount: 2, hasAnimatedMedia: true });
    const page = await fetchPublishedPhotosPage(db, cdn, { limit: 24 });
    expect(page.items[0]).toMatchObject({ mediaCount: 2, hasAnimatedMedia: true });
  });

  it("returns published cards with HTTPS R2 CDN URLs and strips private/solve variants", async () => {
    const db = setupSeededDb();

    await db.insert(equipmentProfiles).values({
      id: "rig-1",
      name: "Askar FRA400",
      telescope: "Askar FRA400",
      camera: "ASI2600MC",
      focalLengthMm: 400,
      apertureMm: 72,
    });

    await db.insert(photos).values([
      {
        id: "photo-1",
        slug: "andromeda-m31",
        title: "Galaxia de Andrómeda",
        description: "Mosaico en banda ancha",
        status: "published",
        publishedAt: "2026-12-01T21:00:00Z",
        exposureTotalSeconds: 14400,
        subframeCount: 48,
        subframeSeconds: 300,
        isoOrGain: "Gain 100",
        sensorTempC: -10,
        filtersSummary: "UV/IR Cut",
        equipmentProfileId: "rig-1",
        raDeg: 10.6847,
        decDeg: 41.2689,
        fovWidthDeg: 3.1,
        fovHeightDeg: 2.1,
        pixelScaleArcsec: 1.94,
        orientationDeg: 35.2,
      },
      {
        id: "photo-draft",
        slug: "andromeda-borrador",
        title: "Andrómeda en pruebas",
        status: "draft",
        publishedAt: "2026-12-02T21:00:00Z",
      },
    ]);

    await db.insert(photoVariants).values([
      {
        id: "v-thumb",
        photoId: "photo-1",
        kind: "thumb",
        r2Key: "public/photos/photo-1/thumb.webp",
        mimeType: "image/webp",
        width: 800,
        height: 533,
        sizeBytes: 42000,
      },
      {
        id: "v-web",
        photoId: "photo-1",
        kind: "web",
        r2Key: "public/photos/photo-1/web.webp",
        mimeType: "image/webp",
        width: 2400,
        height: 1600,
        sizeBytes: 340000,
      },
      {
        id: "v-solve",
        photoId: "photo-1",
        kind: "solve",
        r2Key: "private/staging/photo-1/solve.jpg",
        mimeType: "image/jpeg",
        width: 2000,
        height: 1333,
        sizeBytes: 210000,
      },
      {
        id: "v-draft-web",
        photoId: "photo-draft",
        kind: "web",
        r2Key: "private/staging/photo-draft/web.webp",
        mimeType: "image/webp",
        width: 2400,
        height: 1600,
        sizeBytes: 320000,
      },
    ]);

    await db.insert(detectedObjects).values({
      id: "det-1",
      photoId: "photo-1",
      catalogObjectId: "NGC0224",
      rawLabel: "M31",
      pixelX: 1200,
      pixelY: 800,
      raDeg: 10.684,
      decDeg: 41.269,
      confidence: 0.99,
      source: "astrometry",
    });

    await db.insert(photoMedia).values([
      {
        id: "media-2",
        photoId: "photo-1",
        kind: "annotated",
        title: "Estrellas etiquetadas",
        caption: "Núcleo de M31 y galaxias satélites M32 y M110.",
        r2Key: "public/photos/photo-1/media/m31-anotada.png",
        mimeType: "image/png",
        width: 1200,
        height: 800,
        sizeBytes: 310000,
        sortOrder: 2,
      },
      {
        id: "media-1",
        photoId: "photo-1",
        kind: "process",
        title: "Secuencia de procesado",
        caption: "De tomas crudas a estirado no lineal.",
        r2Key: "public/photos/photo-1/media/m31-proceso.gif",
        thumbR2Key: "public/photos/photo-1/media/m31-proceso-thumb.png",
        mimeType: "image/gif",
        width: 900,
        height: 600,
        sizeBytes: 1240000,
        sortOrder: 1,
      },
      {
        id: "media-staging",
        photoId: "photo-1",
        kind: "other",
        title: "Staging oculto",
        r2Key: "private/staging/photo-1/media/oculto.png",
        mimeType: "image/png",
        sizeBytes: 50000,
        sortOrder: 0,
      },
    ]);

    const page = await fetchPublishedPhotosPage(db, "https://cdn-dev.polaris.andypr.dev", {
      limit: 24,
    });

    expect(page.nextCursor).toBeNull();
    expect(page.items).toHaveLength(1);
    expect(page.items[0]).toMatchObject({
      slug: "andromeda-m31",
      primaryObjectLabel: "M31",
      primaryCategory: "galaxias",
      constellations: ["And"],
      mediaCount: 3,
      hasAnimatedMedia: true,
      thumbVariant: {
        kind: "thumb",
        url: "https://cdn-dev.polaris.andypr.dev/public/photos/photo-1/thumb.webp",
      },
      webVariant: {
        kind: "web",
        url: "https://cdn-dev.polaris.andypr.dev/public/photos/photo-1/web.webp",
      },
    });

    const detail = await fetchPublishedPhotoDetail(
      db,
      "https://cdn-dev.polaris.andypr.dev",
      "andromeda-m31",
    );
    expect(detail).not.toBeNull();
    expect(detail?.variants.map((v) => v.kind)).toEqual(["thumb", "web"]);
    expect(detail?.mediaCount).toBe(3);
    expect(detail?.hasAnimatedMedia).toBe(true);
    expect(detail?.media).toEqual([
      {
        id: "media-1",
        kind: "process",
        title: "Secuencia de procesado",
        caption: "De tomas crudas a estirado no lineal.",
        url: "https://cdn-dev.polaris.andypr.dev/public/photos/photo-1/media/m31-proceso.gif",
        thumbUrl:
          "https://cdn-dev.polaris.andypr.dev/public/photos/photo-1/media/m31-proceso-thumb.png",
        mimeType: "image/gif",
        width: 900,
        height: 600,
        sizeBytes: 1240000,
        sortOrder: 1,
        isAnimated: true,
      },
      {
        id: "media-2",
        kind: "annotated",
        title: "Estrellas etiquetadas",
        caption: "Núcleo de M31 y galaxias satélites M32 y M110.",
        url: "https://cdn-dev.polaris.andypr.dev/public/photos/photo-1/media/m31-anotada.png",
        thumbUrl: null,
        mimeType: "image/png",
        width: 1200,
        height: 800,
        sizeBytes: 310000,
        sortOrder: 2,
        isAnimated: false,
      },
    ]);
    expect(detail?.equipment?.name).toBe("Askar FRA400");
    expect(detail?.detectedObjects[0]?.catalogObject?.constellationName).toBe("Andrómeda");

    expect(
      await fetchPublishedPhotoDetail(
        db,
        "https://cdn-dev.polaris.andypr.dev",
        "andromeda-borrador",
      ),
    ).toBeNull();

    const facets = await fetchPublishedPhotoFacets(db);
    expect(facets.constellations).toEqual([{ code: "And", name: "Andrómeda" }]);
    expect(facets.categories).toEqual(["cielo-profundo", "galaxias"]);

    // Verify Solar System SOL-* designations resolve to human-readable Spanish commonName
    await db.insert(catalogObjects).values({
      id: "SOL-SATURN",
      designation: "SOL-SATURN",
      commonName: "Saturno",
      objectType: "Planet",
      constellation: "Aqr",
      searchText: "sol-saturn saturno planet",
      source: "manual",
    });
    await db.insert(photos).values({
      id: "photo-saturn",
      slug: "saturno-cassini",
      title: "Saturno y División de Cassini",
      status: "published",
      publishedAt: "2026-12-05T21:00:00Z",
    });
    await db.insert(detectedObjects).values({
      id: "det-saturn",
      photoId: "photo-saturn",
      catalogObjectId: "SOL-SATURN",
      rawLabel: "Saturno",
      source: "manual",
    });

    const planetaryPage = await fetchPublishedPhotosPage(db, "https://cdn-dev.polaris.andypr.dev", {
      category: "planetaria",
      limit: 24,
    });
    expect(planetaryPage.items[0]?.primaryObjectLabel).toBe("Saturno");
  });
});
