import { describe, expect, it } from "vitest";
import {
    finnSaksadvarsler,
    reellMottakerRegel,
    reellMottakerRegelUkjentBidragsmottaker,
} from "../../../felles/saksregler";
import {
    BARN,
    BARN_MED_REGISTRERT_SAMHANDLER,
    BM,
    BP,
    barn,
    MYNDIG_BARN,
    MYNDIG_BARN_MED_RM,
    meldinger,
    parter,
} from "../../../felles/saksregler-testdata";

describe("regler for barnebidrag ved opprettelse", () => {
    it("godtar BP, BM og barn", () => {
        const sak = parter({ bp: BP, bm: BM, barn: [BARN] });
        expect(meldinger("Barnebidrag", sak)).toEqual([]);
    });

    it("godtar BP og BM uten barn", () => {
        const sak = parter({ bp: BP, bm: BM });
        expect(meldinger("Barnebidrag", sak)).toEqual([]);
    });

    it("krever barn når BM er ukjent", () => {
        const sak = parter({ bp: BP });
        expect(meldinger("Barnebidrag", sak)).toEqual(["barnliste: Du må velge minst ett barn."]);
    });

    it("krever reell mottaker for barn når BM er ukjent", () => {
        const sak = parter({ bp: BP, barn: [BARN] });
        expect(meldinger("Barnebidrag", sak)).toEqual([
            "barn: Reell mottaker må registreres når bidragsmottaker er ukjent",
        ]);
    });

    it("krever reell mottaker for myndig barn når BM er ukjent", () => {
        const sak = parter({ bp: BP, barn: [MYNDIG_BARN] });
        expect(meldinger("Barnebidrag", sak)).toEqual([
            "barn: Reell mottaker må registreres når bidragsmottaker er ukjent",
        ]);
    });

    it("godtar ukjent BM når alle barn har reell mottaker", () => {
        const sak = parter({ bp: BP, barn: [BARN_MED_REGISTRERT_SAMHANDLER, MYNDIG_BARN_MED_RM] });
        expect(meldinger("Barnebidrag", sak)).toEqual([]);
    });

    it("godtar myndig barn uten reell mottaker når BM er kjent", () => {
        const sak = parter({ bp: BP, bm: BM, barn: [MYNDIG_BARN] });
        expect(meldinger("Barnebidrag", sak)).toEqual([]);
    });

    it("godtar myndig barn med reell mottaker når BM er kjent", () => {
        const sak = parter({ bp: BP, bm: BM, barn: [MYNDIG_BARN_MED_RM] });
        expect(meldinger("Barnebidrag", sak)).toEqual([]);
    });

    it("gir ingen advarsel når BP og BM er kjent og saken ikke har barn", () => {
        expect(finnSaksadvarsler(parter({ bp: BP, bm: BM }), "Barnebidrag", "opprett")).toEqual([]);
    });

    it("gir ingen advarsel om manglende RM ved opprettelse, der det er en sperre", () => {
        expect(finnSaksadvarsler(parter({ bp: BP, barn: [BARN] }), "Barnebidrag", "opprett")).toEqual([]);
    });

    it("gir ingen aldersadvarsel for barn på 24 år", () => {
        const sak = parter({ bp: BP, bm: BM, barn: [barn(BARN.ident, { alder: 24 })] });
        expect(finnSaksadvarsler(sak, "Barnebidrag", "opprett")).toEqual([]);
    });

    it("har valgfri reell mottaker for mindreårige barn", () => {
        expect(reellMottakerRegel("Barnebidrag")(false)).toBe("valgfri");
    });

    it("bruker myndig barn som standard for valgfri reell mottaker", () => {
        expect(reellMottakerRegel("Barnebidrag")(true)).toBe("valgfri-med-barnet-som-standard");
    });

    it("krever reell mottaker for mindreårig barn når BM er ukjent", () => {
        expect(reellMottakerRegelUkjentBidragsmottaker(false)).toBe("påkrevd");
    });

    it("krever reell mottaker for myndig barn når BM er ukjent", () => {
        expect(reellMottakerRegelUkjentBidragsmottaker(true)).toBe("påkrevd");
    });
});
