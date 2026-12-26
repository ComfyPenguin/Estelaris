import { type NextRequest } from "next/server";
import { publicPhotoKeySchema, publicPhotoMediaKeySchema } from "@/lib/schemas/uploads";
import { getR2Bucket } from "@/server/env";

/**
 * Local-only R2 media proxy active exclusively when `NODE_ENV=development` and `LOCAL_R2_MEDIA_PROXY=true`.
 * Never commits to production routes or serves `private/staging/` artifacts.
 */
export async function GET(_request: NextRequest, context: { params: Promise<{ key: string[] }> }) {
  if (process.env.NODE_ENV !== "development") {
    return new Response("Not Found", { status: 404 });
  }

  const { key } = await context.params;
  const rawKey = key.join("/");
  const parsedKey = publicPhotoKeySchema.safeParse(rawKey);
  const parsedMediaKey = parsedKey.success ? null : publicPhotoMediaKeySchema.safeParse(rawKey);
  const validatedKey = parsedKey.success
    ? parsedKey.data
    : parsedMediaKey?.success
      ? parsedMediaKey.data
      : null;
  if (!validatedKey) {
    return new Response("Not Found", { status: 404 });
  }

  const bucket = await getR2Bucket();
  const object = await bucket.get(validatedKey);
  if (!object) {
    return new Response("Not Found", { status: 404 });
  }

  const body = await object.arrayBuffer();
  const headers = new Headers();
  headers.set("Content-Type", object.httpMetadata?.contentType ?? "application/octet-stream");
  headers.set("Content-Length", String(body.byteLength));
  headers.set("Cache-Control", "no-store");

  return new Response(body, {
    status: 200,
    headers,
  });
}
