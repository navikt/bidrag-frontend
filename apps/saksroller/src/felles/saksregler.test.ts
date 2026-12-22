import { describe, expect, it } from "vitest";
import { finnSaksadvarsler, sakstypeForArbeidsfordeling, validerSak } from "./saksregler";
import { BARN, BARN_MED_REGISTRERT_SAMHANDLER, BM, BP, barn, MYNDIG_BARN, parter } from "./saksregler-testdata";

describe("sakstypeForArbeidsfordeling", () => {
    it.each([
        { arbeidsfordeling: "EFS", forventet: "Ektefellebidrag" },
        { arbeidsfordeling: "OPS", forventet: "Oppfostringsbidrag" },
        { arbeidsfordeling: "FRS", forventet: "Farskap" },
        { arbeidsfordeling: "EEN", forventet: "Barnebidrag" },
        { arbeidsfordeling: undefined, forventet: "Barnebidrag" },
    ] as const)("$arbeidsfordeling gir $forventet", ({ arbeidsfordeling, forventet }) => {
        expect(sakstypeForArbeidsfordeling(arbeidsfordeling)).toBe(forventet);
    });
});

describe("valgfri reell mottaker ved opprettelse", () => {
    it.each(["Barnebidrag", "Farskap"] as const)("%s krever ident når en annen mottaker er valgt", (sakstype) => {
        const sak = parter({ bp: BP, bm: BM, barn: [{ ...MYNDIG_BARN, reellMottakerType: "annen" }] });

        expect(validerSak(sak, sakstype, "opprett")).toContainEqual({
            gjelder: "barn",
            indeks: 0,
            felt: "reellMottaker",
            melding: "Du må registrere reell mottaker",
        });
    });
});

describe.each(["opprett", "endre"] as const)("felles regler ved %s", (kontekst) => {
    it.each(["Barnebidrag", "Farskap", "Oppfostringsbidrag", "Ektefellebidrag"] as const)(
        "%s: samme person kan ikke være BP og BM",
        (sakstype) => {
            expect(validerSak(parter({ bp: BP, bm: BP }), sakstype, kontekst)).toContainEqual({
                gjelder: "BM",
                melding: "Samme person kan ikke være begge parter",
            });
        },
    );

    it.each(["Barnebidrag", "Farskap", "Oppfostringsbidrag", "Ektefellebidrag"] as const)(
        "%s: barnet kan ikke være BP",
        (sakstype) => {
            const sak = parter({ bp: BARN.ident, bm: BM, barn: [BARN_MED_REGISTRERT_SAMHANDLER] });
            expect(validerSak(sak, sakstype, kontekst)).toContainEqual({
                gjelder: "BP",
                melding: "Et barn kan ikke være forelder i saken",
            });
        },
    );

    it.each(["Barnebidrag", "Farskap", "Oppfostringsbidrag", "Ektefellebidrag"] as const)(
        "%s: barnet kan ikke være BM",
        (sakstype) => {
            const sak = parter({ bp: BP, bm: BARN.ident, barn: [BARN_MED_REGISTRERT_SAMHANDLER] });
            expect(validerSak(sak, sakstype, kontekst)).toContainEqual({
                gjelder: "BM",
                melding: "Et barn kan ikke være forelder i saken",
            });
        },
    );

    it("avviser bidragspliktig som eksplisitt reell mottaker", () => {
        const sak = parter({
            bp: BP,
            bm: BM,
            barn: [barn(BARN.ident, { reellMottakerType: "person", reellMottaker: BP })],
        });

        expect(validerSak(sak, "Barnebidrag", kontekst)).toEqual(
            expect.arrayContaining([expect.objectContaining({ gjelder: "barn", indeks: 0, felt: "reellMottaker" })]),
        );
    });

    it("avviser bidragsmottaker som eksplisitt reell mottaker", () => {
        const sak = parter({
            bp: BP,
            bm: BM,
            barn: [barn(BARN.ident, { reellMottakerType: "person", reellMottaker: BM })],
        });

        expect(validerSak(sak, "Barnebidrag", kontekst)).toEqual(
            expect.arrayContaining([expect.objectContaining({ gjelder: "barn", indeks: 0, felt: "reellMottaker" })]),
        );
    });

    it("tillater bidragsmottaker som standard uten eksplisitt reell mottaker", () => {
        const sak = parter({ bp: BP, bm: BM, barn: [BARN] });

        expect(validerSak(sak, "Barnebidrag", kontekst)).toEqual([]);
    });

    it("tillater en annen person som reell mottaker", () => {
        const sak = parter({
            bp: BP,
            bm: BM,
            barn: [barn(BARN.ident, { reellMottakerType: "person", reellMottaker: "annen-ident" })],
        });

        expect(validerSak(sak, "Barnebidrag", kontekst)).toEqual([]);
    });

    it("varsler om nytt barn over 24 år", () => {
        const sak = parter({ bp: BP, bm: BM, barn: [barn(BARN.ident, { alder: 25, navn: "Ola" })] });
        expect(finnSaksadvarsler(sak, "Barnebidrag", kontekst)).toEqual([
            { gjelder: "barnliste", melding: "Ola er 25 år, over maksalderen for barn på 24 år." },
        ]);
    });
});
