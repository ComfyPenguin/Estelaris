import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PublicFooter } from "@/components/layout/public-footer";

describe("PublicFooter", () => {
  it("renders the Spanish footer with observatory domain and navigation anchors", () => {
    render(<PublicFooter />);

    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
    expect(screen.getByText(/polaris\.andypr\.dev/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Volver al cielo orbital" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.getByRole("link", { name: "Planetario" })).toHaveAttribute(
      "href",
      "/?escena=planetaria&vista=galeria",
    );
    expect(screen.getByRole("link", { name: "Cielo profundo" })).toHaveAttribute(
      "href",
      "/?escena=cielo-profundo&vista=galeria",
    );
  });
});
