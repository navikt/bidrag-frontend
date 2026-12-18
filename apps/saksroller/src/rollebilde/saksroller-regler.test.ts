import { describe, expect, it } from "vitest";
import { finnSaksadvarsler, validerSak } from "../felles/saksregler";
import {
    BARN,
    BARN_2,
    BARN_MED_REGISTRERT_SAMHANDLER,
    BARN_MED_REGISTRERT_SAMHANDLER_2,
    BARN_MED_SAMHANDLER,
    BM,
    BP,
    barn,
    MYNDIG_BARN,
    parter,
} from "../felles/saksregler-testdata";

describe("regler ved endring av sak", () => {
    it("farskap med flere barn sperrer ikke", () => {
        expect(validerSak(parter({ bm: BM, barn: [BARN, BARN_2] }), "Farskap", "endre")).toEqual([]);
    });

    it("farskap med myndig barn uten RM sperrer ikke", () => {
        expect(validerSak(parter({ bm: BM, barn: [BARN, MYNDIG_BARN] }), "Farskap", "endre")).toEqual([]);
    });

    it("barnebidrag uten BM sperrer ikke barn uten RM", () => {
        expect(validerSak(parter({ bp: BP, barn: [BARN, MYNDIG_BARN] }), "Barnebidrag", "endre")).toEqual([]);
    });

    it("farskap med flere barn gir advarsel", () => {
        expect(finnSaksadvarsler(parter({ bm: BM, barn: [BARN, BARN_2] }), "Farskap", "endre")).toEqual([
            { gjelder: "barnliste", melding: "En farskapssak bør bare gjelde ett barn." },
        ]);
    });

    it("farskap med ett barn gir ingen advarsel", () => {
        expect(finnSaksadvarsler(parter({ bm: BM, barn: [BARN] }), "Farskap", "endre")).toEqual([]);
    });

    it("oppfostringsbidrag med flere barn gir advarsel", () => {
        const sak = parter({ bp: BP, barn: [BARN_MED_REGISTRERT_SAMHANDLER, BARN_MED_REGISTRERT_SAMHANDLER_2] });
        expect(finnSaksadvarsler(sak, "Oppfostringsbidrag", "endre")).toEqual([
            { gjelder: "barnliste", melding: "En oppfostringsbidragssak bør bare gjelde ett barn." },
        ]);
    });

    it("barnebidrag med flere barn gir ingen advarsel", () => {
        expect(finnSaksadvarsler(parter({ bp: BP, bm: BM, barn: [BARN, BARN_2] }), "Barnebidrag", "endre")).toEqual([]);
    });

    it("farskap uten barn gir advarsel", () => {
        expect(finnSaksadvarsler(parter({ bm: BM }), "Farskap", "endre").map((advarsel) => advarsel.melding)).toEqual([
            "Saken har ingen barn.",
        ]);
    });

    it("oppfostringsbidrag uten barn gir advarsel", () => {
        expect(
            finnSaksadvarsler(parter({ bp: BP }), "Oppfostringsbidrag", "endre").map((advarsel) => advarsel.melding),
        ).toEqual(["Saken har ingen barn."]);
    });

    it("lagret barn over 24 år gir ingen advarsel", () => {
        const sak = parter({ bp: BP, bm: BM, barn: [barn(BARN.ident, { alder: 30, erLagret: true })] });
        expect(finnSaksadvarsler(sak, "Barnebidrag", "endre")).toEqual([]);
    });

    it("barn uten RM i sak uten BM gir advarsel", () => {
        const sak = parter({ bp: BP, barn: [barn(BARN.ident, { navn: "Ola" }), BARN_MED_SAMHANDLER] });
        expect(finnSaksadvarsler(sak, "Barnebidrag", "endre").map((advarsel) => advarsel.melding)).toEqual([
            "Ola har ingen reell mottaker, og saken mangler bidragsmottaker.",
        ]);
    });

    it("oppfostringsbidrag uten BM gir ingen RM-advarsel", () => {
        expect(finnSaksadvarsler(parter({ bp: BP, barn: [BARN] }), "Oppfostringsbidrag", "endre")).toEqual([]);
    });
});
