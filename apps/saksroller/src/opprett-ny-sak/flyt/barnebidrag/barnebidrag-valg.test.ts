import { describe, expect, it } from "vitest";
import type { BarnebidragForelderRolle, BarnMedAlder, PartISaken } from "../../skjema/opprett-sak-schema";
import {
    beholdBarnEtterForeldrevalg,
    foreldreEtterBarn,
    harLåstStartperson,
    harMotstridendeForeldre,
    nullstillUkjenteForeldreUtenBarn,
    passerMedForeldre,
    utelukkerLåstForelder,
} from "./barnebidrag-valg";

const roller: BarnebidragForelderRolle[] = [
    { type: "BP", ident: "far", navn: "Far", erKjent: true },
    { type: "BM", ident: "mor", navn: "Mor", erKjent: true },
];
const barn = (ident: string): BarnMedAlder => ({ ident, navn: ident, alder: 8, erMyndig: false });

describe("én søskenflokk og låst startperson", () => {
    it("nullstiller ukjent BP når siste barn fjernes, men beholder kjent BM", () => {
        const ukjent = [
            { type: "BP" as const, ident: "", navn: "", erKjent: false },
            { ...roller[1], type: "BM" as const },
        ];
        const resultat = nullstillUkjenteForeldreUtenBarn(ukjent, [], [], null);
        expect(resultat[0]?.erKjent).toBeUndefined();
        expect(resultat[1]).toEqual(ukjent[1]);
    });
    it("nullstiller ukjent BP også når et kjent kurvbarn fortsatt er valgt", () => {
        const ukjent = [
            { type: "BP" as const, ident: "", navn: "", erKjent: false },
            { ...roller[1], type: "BM" as const },
        ];
        const valgt = barn("a");
        const resultat = nullstillUkjenteForeldreUtenBarn(
            ukjent,
            [valgt],
            [
                {
                    id: "kjent",
                    forelder: { ident: "mor" },
                    motpart: { ident: "far", visningsnavn: "Far", fødselsdato: "" },
                    forelderrolle: "FAR",
                    barn: [valgt],
                },
            ],
            null,
        );
        expect(resultat[0]?.erKjent).toBeUndefined();
        expect(resultat[1]).toEqual(ukjent[1]);
    });
    it("beholder ukjent når et barn med ukjent motpart er valgt, ikke når det bare vises", () => {
        const ukjent = [
            { type: "BP" as const, ident: "", navn: "", erKjent: false },
            { ...roller[1], type: "BM" as const },
        ];
        const valgt = barn("a");
        const kurv = { id: "ukjent", motpart: null, forelderrolle: "UKJENT" as const, barn: [valgt] };
        expect(nullstillUkjenteForeldreUtenBarn(ukjent, [valgt], [kurv], null)).toBe(ukjent);
        expect(nullstillUkjenteForeldreUtenBarn(ukjent, [], [kurv], null)[0]?.erKjent).toBeUndefined();
    });
    it("skiller motstridende foreldreroller fra ukjent relasjon", () => {
        const far = { ident: "far", visningsnavn: "Far", forelderrolle: "FAR" as const };
        const mor = { ident: "mor", visningsnavn: "Mor", forelderrolle: "MOR" as const };
        const annenMor = { ident: "annen", visningsnavn: "Annen", forelderrolle: "MOR" as const };

        expect(
            harMotstridendeForeldre([
                [far, mor],
                [mor, far],
            ]),
        ).toBe(false);
        expect(
            harMotstridendeForeldre([
                [far, mor],
                [far, annenMor],
            ]),
        ).toBe(true);
        expect(harMotstridendeForeldre([[mor], [annenMor]])).toBe(true);
        expect(harMotstridendeForeldre([[far], [mor]])).toBe(false);
        expect(harMotstridendeForeldre([[], [mor]])).toBe(false);
        expect(harMotstridendeForeldre([[{ ...far, ident: "" }], [far]])).toBe(false);
        expect(harMotstridendeForeldre([[{ ...far, forelderrolle: "FORELDER" }], [mor]])).toBe(false);
    });
    it("oppdager ulike foreldre når begge foreldrene til det første barnet er kjent", () => {
        const far = { ident: "far", visningsnavn: "Far", forelderrolle: "FAR" as const };
        const mor = { ident: "mor", visningsnavn: "Mor", forelderrolle: "MOR" as const };
        const annen = { ident: "annen", visningsnavn: "Annen", forelderrolle: "FORELDER" as const };

        expect(harMotstridendeForeldre([[far, mor], [annen]])).toBe(true);
    });
    it("oppdager ulike foreldre når begge foreldrene til det andre barnet er kjent", () => {
        const far = { ident: "far", visningsnavn: "Far", forelderrolle: "FAR" as const };
        const mor = { ident: "mor", visningsnavn: "Mor", forelderrolle: "MOR" as const };
        const annen = { ident: "annen", visningsnavn: "Annen", forelderrolle: "FORELDER" as const };

        expect(harMotstridendeForeldre([[annen], [far, mor]])).toBe(true);
    });
    it("avviser andre registrerte foreldre, men tolker ikke tomt svar som avvisning", () => {
        expect(utelukkerLåstForelder(["annen", "mor"], "far")).toBe(true);
        expect(utelukkerLåstForelder(["far", "mor"], "far")).toBe(false);
        expect(utelukkerLåstForelder([], "far")).toBe(false);
        expect(utelukkerLåstForelder(["mor"], "far")).toBe(false);
    });
    it("beholder passende foreldre og låst forelder uten å autofylle nye roller", () => {
        const resultat = foreldreEtterBarn(roller, ["far", "annen"]);
        expect(resultat[0]).toEqual(roller[0]);
        expect(resultat[1]).toEqual({ type: "BM", ident: "", navn: "", erKjent: undefined });
        expect(foreldreEtterBarn(roller, [], "mor")[1]).toEqual(roller[1]);
    });
    it("fjerner uforenlige barn, men lar manglende relasjon kontrolleres med bekreftelse", () => {
        expect(passerMedForeldre(["far", "mor"], roller)).toBe(true);
        expect(passerMedForeldre(["annen", "mor"], roller)).toBe(false);
        expect(passerMedForeldre([], roller)).toBe(true);
    });
    it("beholder alle passende barn når en forelder er ukjent", () => {
        const ukjent = [
            { type: "BP" as const, ident: "far", navn: "Far", erKjent: true },
            { type: "BM" as const, ident: "", navn: "", erKjent: false },
        ];
        const valgteBarn = [barn("a"), barn("b"), barn("c")];
        const foreldre = [["far", "mor"], ["far"], []];
        expect(
            beholdBarnEtterForeldrevalg(valgteBarn, foreldre, ukjent, null, false).map(({ ident }) => ident),
        ).toEqual(["b", "c"]);
    });
    it("beholder låst barn og barn med ufullstendig relasjon når en forelder er ukjent", () => {
        const ukjent = [
            { type: "BP" as const, ident: "far", navn: "Far", erKjent: true },
            { type: "BM" as const, ident: "", navn: "", erKjent: false },
        ];
        const valgteBarn = [barn("a"), barn("b"), barn("c")];
        const foreldre = [["far", "mor"], ["far"], []];
        expect(beholdBarnEtterForeldrevalg(valgteBarn, foreldre, ukjent, "b", false).map(({ ident }) => ident)).toEqual(
            ["b", "c"],
        );
    });
    it("beholder låst barn, men fjerner kjent halvsøsken når den andre forelderen er ukjent", () => {
        const ukjent = [
            { type: "BP" as const, ident: "far", navn: "Far", erKjent: true },
            { type: "BM" as const, ident: "", navn: "", erKjent: false },
        ];
        const valgteBarn = [barn("halvsøsken"), barn("låst")];
        const foreldre = [
            ["far", "mor1"],
            ["far", "mor2"],
        ];
        expect(
            beholdBarnEtterForeldrevalg(valgteBarn, foreldre, ukjent, "låst", false).map(({ ident }) => ident),
        ).toEqual(["låst"]);
    });
    it("bruker bare BP-forelderen for oppfostringsbidrag", () => {
        const rollerMedUkjentBM = [
            { type: "BP" as const, ident: "far", navn: "Far", erKjent: true },
            { type: "BM" as const, ident: "", navn: "", erKjent: false },
        ];
        expect(
            beholdBarnEtterForeldrevalg(
                [barn("a"), barn("b")],
                [
                    ["far", "mor"],
                    ["far", "mor"],
                ],
                rollerMedUkjentBM,
                null,
                true,
            ).map(({ ident }) => ident),
        ).toEqual(["a", "b"]);
    });
    it("kontrollerer både låst ident og foreldrerolle ved innsending", () => {
        const start: PartISaken = { ident: "mor", navn: "Mor", rolle: "bidragsmottaker" };
        expect(harLåstStartperson(roller, [], start, "mor")).toBe(true);
        expect(
            harLåstStartperson(
                [
                    { type: "BP", ident: "mor", navn: "Mor", erKjent: true },
                    { type: "BM", ident: "annen", navn: "Annen", erKjent: true },
                ],
                [],
                start,
                "mor",
            ),
        ).toBe(false);
        expect(harLåstStartperson(roller, [barn("a")], { ident: "a", navn: "A", rolle: "barn_under_18" }, "a")).toBe(
            true,
        );
        expect(harLåstStartperson(roller, [], { ident: "a", navn: "A", rolle: "barn_under_18" }, "a")).toBe(false);
    });
});
