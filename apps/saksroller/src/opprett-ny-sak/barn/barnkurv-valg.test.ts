import { describe, expect, it } from "vitest";
import type { Barnkurv, BarnMedAlder } from "../skjema/opprett-sak-schema";
import { begrensTilSisteIdent, beregnBarnkurvValg } from "./barnkurv-valg";

const barn = (ident: string, manuellLagtTil = false): BarnMedAlder => ({
    ident,
    navn: ident,
    alder: 10,
    erMyndig: false,
    manuellLagtTil,
});

const kurv = (id: string, barn: BarnMedAlder[]): Barnkurv => ({ id, barn }) as Barnkurv;

describe("beregnBarnkurvValg", () => {
    it("fjerner også manuelt tillagte barn fra andre flokker når brukeren bytter kurv", () => {
        const gammeltKurvBarn = barn("11111111111");
        const manueltBarn = barn("22222222222", true);
        const nyttKurvBarn = barn("33333333333");

        const resultat = beregnBarnkurvValg(
            [kurv("gammel", [gammeltKurvBarn]), kurv("ny", [nyttKurvBarn])],
            [gammeltKurvBarn, manueltBarn],
            [nyttKurvBarn.ident],
            "ny",
            true,
        );

        expect(resultat?.valgteBarn.map(({ ident }) => ident)).toEqual([nyttKurvBarn.ident]);
    });
    it("beholder eksisterende manuelle valg i andre sakstyper", () => {
        const manuelt = barn("22222222222", true);
        const nytt = barn("33333333333");
        const resultat = beregnBarnkurvValg([kurv("ny", [nytt])], [manuelt], [nytt.ident], "ny");
        expect(resultat?.valgteBarn.map(({ ident }) => ident)).toEqual([manuelt.ident, nytt.ident]);
    });
});

describe("begrensTilSisteIdent", () => {
    it("beholder låst barn når et nytt barn velges", () => {
        const låst = barn("11111111111");
        expect(begrensTilSisteIdent([låst.ident, "22222222222"], [låst], låst.ident)).toEqual([låst.ident]);
    });
});
