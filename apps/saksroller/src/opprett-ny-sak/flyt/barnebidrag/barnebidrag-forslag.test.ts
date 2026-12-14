import type { PersonDto } from "@bidrag/api/PersonApi";
import { describe, expect, it } from "vitest";
import { kjentOgUkjentBarnkurv, testpersoner } from "../../../../playwright/opprett-ny-sak/fixtures";
import { filtrerBortValgteForeldre } from "../../parter/part-utils";
import type { BarnebidragForelderRolle } from "../../skjema/opprett-sak-schema";
import { barnkurverForForeldre, utledBarnkurverForForelder, utledFellesBarn } from "./barnebidrag-barnkurver";
import { barnMedAnnenForelder, barnMedUfullstendigRelasjon, utledForelderforslag } from "./barnebidrag-forelderforslag";
import { harMotpartMedUlikeForelderroller } from "./barnebidrag-relasjonsvalidering";
import { rollerEtterValg } from "./barnebidrag-roller";
import { finnTilgjengeligeForeldre } from "./useBarnebidragRelasjoner";

const person = (ident: string, visningsnavn = ident): PersonDto => ({ ident, visningsnavn }) as PersonDto;
const far = person("11111111111", "Far");
const mor = person("22222222222", "Mor");
const annen = person("33333333333", "Annen");
const barn = { ident: "44444444444", navn: "Barn" };

describe("utledForelderforslag", () => {
    it("start fra barn: begge registrerte foreldre er forslag", () => {
        expect(utledForelderforslag({ foreldreTilBarn: [{ barn, foreldre: [far, mor] }] })).toEqual({
            forslag: [far, mor],
            feil: undefined,
        });
    });

    describe("filtrerBortValgteForeldre", () => {
        it("fjerner foreldre som allerede er valgt i et annet kort", () => {
            expect(filtrerBortValgteForeldre([far, mor, annen], [{ ident: far.ident }, { ident: undefined }])).toEqual([
                mor,
                annen,
            ]);
        });
    });

    it("feil ved mer enn to foreldre", () => {
        expect(utledForelderforslag({ foreldreTilBarn: [{ barn, foreldre: [far, mor, annen] }] }).feil).toMatch(
            /flere enn 2 registrerte foreldre/,
        );
    });
});

describe("🔴 barnMedAnnenForelder", () => {
    it("gir barn der registrerte og valgte foreldre er flere enn to personer", () => {
        expect(barnMedAnnenForelder([{ barn, foreldre: [mor, annen] }], [far.ident, mor.ident])).toEqual([barn]);
        expect(barnMedAnnenForelder([{ barn, foreldre: [mor, annen] }], [far.ident, undefined])).toEqual([barn]);
        expect(barnMedAnnenForelder([{ barn, foreldre: [annen] }], [far.ident, mor.ident])).toEqual([barn]);
    });

    it("gir ikke barn med manglende relasjon uten en annen registrert forelder", () => {
        expect(barnMedAnnenForelder([{ barn, foreldre: [mor] }], [far.ident, mor.ident])).toEqual([]);
        expect(barnMedAnnenForelder([{ barn, foreldre: [far, mor] }], [far.ident, undefined])).toEqual([]);
        expect(barnMedAnnenForelder([{ barn, foreldre: [annen] }], [far.ident, undefined])).toEqual([]);
        expect(barnMedAnnenForelder([{ barn, foreldre: [] }], [far.ident, mor.ident])).toEqual([]);
        expect(barnMedAnnenForelder([{ barn, foreldre: undefined }], [far.ident, mor.ident])).toEqual([]);
    });
});

describe("barnMedUfullstendigRelasjon", () => {
    it("er ukjent mens foreldreinfo lastes", () => {
        expect(barnMedUfullstendigRelasjon([{ barn, foreldre: undefined }], far.ident, mor.ident)).toBeUndefined();
    });

    it("gir barn som mangler en kjent forelder som registrert forelder", () => {
        const annetBarn = { ident: "55555555555", navn: "Annet barn" };
        expect(
            barnMedUfullstendigRelasjon(
                [
                    { barn, foreldre: [far, mor] },
                    { barn: annetBarn, foreldre: [far] },
                ],
                far.ident,
                mor.ident,
            ),
        ).toEqual([annetBarn]);
        expect(barnMedUfullstendigRelasjon([{ barn, foreldre: [far, mor] }], far.ident, undefined)).toEqual([]);
        expect(barnMedUfullstendigRelasjon([{ barn, foreldre: [mor] }], far.ident, undefined)).toEqual([barn]);
    });
});

describe("barnkurverForForeldre", () => {
    const kjent = { ident: testpersoner.bidragspliktig.ident, erKjent: true };
    const ikkeValgt = { ident: "", erKjent: undefined };
    const ukjent = { ident: "", erKjent: false };
    const forelder = { ident: kjent.ident, visningsnavn: testpersoner.bidragspliktig.visningsnavn };

    for (const kjentRolle of ["BP", "BM"]) {
        const beregn = (motpart: typeof ikkeValgt | typeof ukjent) =>
            barnkurverForForeldre(
                kjentOgUkjentBarnkurv,
                kjentRolle === "BP" ? kjent : motpart,
                kjentRolle === "BM" ? kjent : motpart,
                forelder,
            );

        it(`beholder både kjent og ukjent kurv når ${kjentRolle} er kjent og andre forelder ikke er valgt`, () => {
            expect(beregn(ikkeValgt).map((kurv) => kurv.motpart?.ident ?? null)).toEqual([
                testpersoner.bidragsmottaker.ident,
                null,
            ]);
        });

        it(`viser bare ukjent kurv når ${kjentRolle} er kjent og andre forelder er uttrykkelig ukjent`, () => {
            const kurver = beregn(ukjent);
            expect(kurver).toHaveLength(1);
            expect(kurver[0]?.motpart).toBeNull();
            expect(kurver[0]?.barn.map((barn) => barn.ident)).toEqual([
                testpersoner.barnUnder18NummerTo.ident,
                testpersoner.barnOver18.ident,
            ]);
        });
    }

    it("beholder filtreringen til et kjent foreldrepar", () => {
        const kurver = barnkurverForForeldre(
            kjentOgUkjentBarnkurv,
            kjent,
            {
                ident: testpersoner.bidragsmottaker.ident,
                erKjent: true,
            },
            forelder,
        );
        expect(kurver).toHaveLength(1);
        expect(kurver[0]?.barn.map((barn) => barn.ident)).toEqual([testpersoner.barnUnder18.ident]);
    });
});

describe("utledFellesBarn", () => {
    const søsken = { ident: "55555555555", visningsnavn: "Søsken", fødselsdato: "2016-01-01" };
    const halvsøsken = { ident: "66666666666", visningsnavn: "Halvsøsken", fødselsdato: "2016-01-01" };
    const voksen = { ident: "77777777777", visningsnavn: "Voksen", fødselsdato: "1990-01-01" };
    const relasjoner = [
        { motpart: mor, fellesBarn: [{ ...barn, visningsnavn: "Barn", fødselsdato: "2015-01-01" }, søsken, voksen] },
        { motpart: annen, fellesBarn: [halvsøsken] },
    ] as never;

    it("gir bare barn med valgt BM, under maksalder", () => {
        expect(utledFellesBarn(relasjoner, mor.ident)?.fellesBarn.map((b) => b.ident)).toEqual([
            barn.ident,
            søsken.ident,
        ]);
    });

    it("gir ingenting uten kjent BM eller felles barn", () => {
        expect(utledFellesBarn(relasjoner, undefined)).toBeNull();
        expect(utledFellesBarn(relasjoner, far.ident)).toBeNull();
    });
});

describe("rollerEtterValg", () => {
    it("er en no-op når samme person velges i samme gjeldende rolle", () => {
        const roller: BarnebidragForelderRolle[] = [
            { type: "BP", ident: far.ident, navn: far.visningsnavn, erKjent: true },
        ];
        expect(rollerEtterValg(roller, "bidragspliktig", far)).toBe(roller);
    });
    it("behandler samme ident i en annen rolle eller etter bortvalg som et nytt valg", () => {
        const roller: BarnebidragForelderRolle[] = [
            { type: "BM", ident: far.ident, navn: far.visningsnavn, erKjent: true },
            { type: "BP", ident: "", navn: "", erKjent: undefined },
        ];
        expect(rollerEtterValg(roller, "bidragspliktig", far)).not.toBe(roller);
        const tomme: BarnebidragForelderRolle[] = [{ type: "BP", ident: "", navn: "", erKjent: undefined }];
        expect(rollerEtterValg(tomme, "bidragspliktig", far)).not.toBe(tomme);
    });
    const ikkeValgt = { ident: "", navn: "", erKjent: undefined };
    const part = (p: PersonDto) => ({
        ident: p.ident,
        navn: p.visningsnavn,
        erKjent: true,
        diskresjonskode: undefined,
    });

    it("velger bare forelderen saksbehandleren har valgt", () => {
        const nye = rollerEtterValg(
            [
                { ...ikkeValgt, type: "BP" },
                { ...ikkeValgt, type: "BM" },
            ],
            "bidragspliktig",
            far,
        );
        expect(nye).toEqual([
            { ...part(far), type: "BP" },
            { ...ikkeValgt, type: "BM" },
        ]);
    });

    it("bytter roller når personen står i det andre kortet", () => {
        const nye = rollerEtterValg(
            [
                { ...part(far), type: "BP" },
                { ...part(mor), type: "BM" },
            ],
            "bidragspliktig",
            mor,
        );
        expect(nye).toEqual([
            { ...part(mor), type: "BP" },
            { ...part(far), type: "BM" },
        ]);
    });

    it("endrer ikke et utfylt kort", () => {
        const nye = rollerEtterValg(
            [
                { ...part(far), type: "BP" },
                { ...ikkeValgt, type: "BM" },
            ],
            "bidragsmottaker",
            mor,
        );
        expect(nye.find((rolle) => rolle.type === "BP")).toEqual({ ...part(far), type: "BP" });
    });

    it("beholder et ukjent kort", () => {
        const ukjent = { ...ikkeValgt, erKjent: false };
        const nye = rollerEtterValg(
            [
                { ...ikkeValgt, type: "BP" },
                { ...ukjent, type: "BM" },
            ],
            "bidragspliktig",
            far,
        );
        expect(nye.find((rolle) => rolle.type === "BM")).toEqual({ ...ukjent, type: "BM" });
    });
});

describe("finnTilgjengeligeForeldre", () => {
    it("husker ikke foreldre som ikke lenger er aktuelle", () => {
        expect(finnTilgjengeligeForeldre([far, mor], [])).toEqual([far, mor]);
        expect(finnTilgjengeligeForeldre([mor], [])).toEqual([mor]);
    });

    it("tar med allerede valgte foreldre uten duplikater", () => {
        expect(
            finnTilgjengeligeForeldre(
                [far],
                [
                    { ident: far.ident, navn: far.visningsnavn, erKjent: true },
                    { ident: mor.ident, navn: mor.visningsnavn, erKjent: true },
                ],
            ).map((person) => person.ident),
        ).toEqual([far.ident, mor.ident]);
    });
});

describe("utledBarnkurverForForelder", () => {
    const barnMedAlder = (ident: string, fødselsdato: string) => ({ ...person(ident), fødselsdato }) as PersonDto;
    const ungtBarn = barnMedAlder("55555555555", "2015-01-01");
    const voksen = barnMedAlder("66666666666", "1990-01-01");

    it("slår sammen kurver med samme motpart og rolle, fjerner duplikater og barn over 24 år", () => {
        expect(
            utledBarnkurverForForelder([
                { motpart: mor, forelderrolleMotpart: "MOR", fellesBarn: [ungtBarn, voksen, ungtBarn] },
                { motpart: mor, forelderrolleMotpart: "MOR", fellesBarn: [ungtBarn] },
                { motpart: annen, forelderrolleMotpart: "MOR", fellesBarn: [voksen] },
            ]),
        ).toEqual([{ motpart: mor, forelderrolleMotpart: "MOR", fellesBarn: [ungtBarn] }]);
    });
});

describe("harMotpartMedUlikeForelderroller", () => {
    it("oppdager samme motpart med ulike forelderroller", () => {
        expect(
            harMotpartMedUlikeForelderroller([
                { motpart: mor, forelderrolleMotpart: "MOR", fellesBarn: [] },
                { motpart: mor, forelderrolleMotpart: "FAR", fellesBarn: [] },
            ]),
        ).toBe(true);
    });
});
