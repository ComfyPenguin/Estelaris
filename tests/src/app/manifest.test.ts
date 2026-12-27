import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";

describe("web app manifest", () => {
  it("declares Estelaris metadata, lunar dark theme colors, and app icons", () => {
    const result = manifest();

    expect(result.name).toBe("Estelaris — Observatorio de Astrofotografía");
    expect(result.short_name).toBe("Estelaris");
    expect(result.start_url).toBe("/");
    expect(result.display).toBe("standalone");
    expect(result.background_color).toBe("#101114");
    expect(result.theme_color).toBe("#101114");
    expect(result.icons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          src: "/icons/icon-192.png",
          sizes: "192x192",
          type: "image/png",
        }),
        expect.objectContaining({
          src: "/icons/icon-512.png",
          sizes: "512x512",
          type: "image/png",
        }),
      ]),
    );
  });
});
