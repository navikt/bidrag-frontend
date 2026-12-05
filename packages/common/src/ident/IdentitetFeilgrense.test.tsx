import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { IdentitetFeilgrense } from "./IdentitetFeilgrense";
import { KanoniskPersonidentitetError } from "./KanoniskPersonidentitet";

function renderEtterFeil(feil: Error) {
    const grense = new IdentitetFeilgrense({ children: "innhold" });
    grense.state = IdentitetFeilgrense.getDerivedStateFromError(feil);
    return grense.render();
}

describe("IdentitetFeilgrense", () => {
    it("viser meldingen som en advarsel når identene til personen ikke kan hentes", () => {
        const html = renderToStaticMarkup(
            renderEtterFeil(
                new KanoniskPersonidentitetError(
                    "Kunne ikke hente identene til personen fra bidrag-person. Prøv igjen senere.",
                ),
            ),
        );

        expect(html).toContain("Kunne ikke hente identene til personen fra bidrag-person. Prøv igjen senere.");
        expect(html).not.toContain("innhold");
    });

    it("sender andre feil videre", () => {
        const annenFeil = new Error("noe annet feilet");

        expect(() => renderEtterFeil(annenFeil)).toThrow(annenFeil);
    });

    it("viser innholdet når ingenting har feilet", () => {
        expect(renderToStaticMarkup(<IdentitetFeilgrense>innhold</IdentitetFeilgrense>)).toBe("innhold");
    });
});
