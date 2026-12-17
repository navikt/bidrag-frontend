import { describe, expect, it } from "vitest";
import { finnSaksadvarsler, reellMottakerRegel } from "../../../felles/saksregler";
import { BARN, BARN_2, BM, MYNDIG_BARN, meldinger, parter } from "../../../felles/saksregler-testdata";

describe("regler for farskap ved opprettelse", () => {
    it.each([
        { beskrivelse: "BM og ett barn", sak: parter({ bm: BM, barn: [BARN] }), forventet: [] },
        { beskrivelse: "uten BM", sak: parter({ barn: [BARN] }), forventet: ["BM: Du må registrere bidragsmottaker"] },
        { beskrivelse: "uten barn", sak: parter({ bm: BM }), forventet: [] },
        {
            beskrivelse: "to barn",
            sak: parter({ bm: BM, barn: [BARN, BARN_2] }),
            forventet: ["barnliste: En farskapssak kan bare gjelde ett barn."],
        },
        { beskrivelse: "myndig barn uten RM", sak: parter({ bm: BM, barn: [MYNDIG_BARN] }), forventet: [] },
    ])("$beskrivelse", ({ sak, forventet }) => {
        expect(meldinger("Farskap", sak)).toEqual(forventet);
    });

    it("gir advarsel når saken opprettes uten barn", () => {
        expect(finnSaksadvarsler(parter({ bm: BM }), "Farskap", "opprett").map((advarsel) => advarsel.melding)).toEqual(
            ["Du har ikke valgt barn. Saken blir opprettet uten barn."],
        );
    });

    it("gir ingen advarsel om flere barn ved opprettelse, der det er en sperre", () => {
        expect(finnSaksadvarsler(parter({ bm: BM, barn: [BARN, BARN_2] }), "Farskap", "opprett")).toEqual([]);
    });

    it("gir riktig regel for reell mottaker for mindreårige og myndige barn", () => {
        expect(reellMottakerRegel("Farskap")(false)).toBeUndefined();
        expect(reellMottakerRegel("Farskap")(true)).toBe("valgfri-med-barnet-som-standard");
    });
});
