import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { IdentitetFeilgrense, IdentitetFeilgrenseInnhold } from "./IdentitetFeilgrense";
import { KanoniskPersonidentitetError } from "./KanoniskPersonidentitet";

const identitetFeil = new KanoniskPersonidentitetError(
    "Kunne ikke hente identene til personen fra bidrag-person. Prøv igjen senere.",
);

function grenseEtterFeil(feil: Error, nullstillSpørringer = vi.fn(), nullstillNår: unknown = "2600001") {
    const grense = new IdentitetFeilgrenseInnhold({ children: "innhold", nullstillNår, nullstillSpørringer });
    grense.state = IdentitetFeilgrenseInnhold.getDerivedStateFromError(feil);
    grense.setState = (endring) => {
        grense.state = { ...grense.state, ...(endring as object) };
    };
    return grense;
}

describe("IdentitetFeilgrense", () => {
    it("viser meldingen og Prøv igjen som en advarsel når identene til personen ikke kan hentes", () => {
        const html = renderToStaticMarkup(grenseEtterFeil(identitetFeil).render());

        expect(html).toContain("Kunne ikke hente identene til personen fra bidrag-person. Prøv igjen senere.");
        expect(html).toContain("Prøv igjen</");
        expect(html).not.toContain("innhold");
    });

    it("sender andre feil videre", () => {
        const annenFeil = new Error("noe annet feilet");

        expect(() => grenseEtterFeil(annenFeil).render()).toThrow(annenFeil);
    });

    it("viser innholdet når ingenting har feilet", () => {
        expect(renderToStaticMarkup(<IdentitetFeilgrense>innhold</IdentitetFeilgrense>)).toBe("innhold");
    });

    it("nullstiller feilen og spørringene når Prøv igjen velges", () => {
        const nullstillSpørringer = vi.fn();
        const grense = grenseEtterFeil(identitetFeil, nullstillSpørringer);

        grense.prøvIgjen();

        expect(nullstillSpørringer).toHaveBeenCalledOnce();
        expect(grense.state.feil).toBeNull();
    });

    it("nullstiller feilen når nullstillNår endres, for eksempel ved en ny sak", () => {
        const nullstillSpørringer = vi.fn();
        const grense = grenseEtterFeil(identitetFeil, nullstillSpørringer, "2600002");

        grense.componentDidUpdate({ nullstillNår: "2600001", nullstillSpørringer });

        expect(nullstillSpørringer).toHaveBeenCalledOnce();
        expect(grense.state.feil).toBeNull();
    });

    it("beholder feilen når nullstillNår er den samme", () => {
        const nullstillSpørringer = vi.fn();
        const grense = grenseEtterFeil(identitetFeil, nullstillSpørringer, "2600001");

        grense.componentDidUpdate({ nullstillNår: "2600001", nullstillSpørringer });

        expect(nullstillSpørringer).not.toHaveBeenCalled();
        expect(grense.state.feil).toBe(identitetFeil);
    });
});
