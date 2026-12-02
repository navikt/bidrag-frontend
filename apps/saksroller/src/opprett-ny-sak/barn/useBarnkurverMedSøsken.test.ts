import { genererFnr } from "@bidrag/common/playwright/testing/fnrGenerator.ts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { beregnBarnkurvValg } from "./barnkurv-valg";
import { useBarnkurverMedSøsken } from "./useBarnkurverMedSøsken";

const mocks = vi.hoisted(() => ({ useQueries: vi.fn() }));
vi.mock("@tanstack/react-query", () => ({ useQueries: mocks.useQueries }));
vi.mock("../../api/person.api", () => ({
    hentForeldreinformasjonForBarnQueryOptions: (request: unknown) => ({ request }),
    hentPersonMotpartBarnRelasjonQueryOptions: (request: unknown) => ({ request }),
    InnloggingsFeilError: class extends Error {},
}));

const far = { ident: genererFnr(), visningsnavn: "Test Far", fødselsdato: "1980-01-01" };
const mor = { ident: genererFnr(), visningsnavn: "Test Mor", fødselsdato: "1980-01-01" };
const eldre = { ident: genererFnr(), visningsnavn: "Test Eldre", fødselsdato: "1990-01-01" };
const yngre = { ident: genererFnr(), visningsnavn: "Test Yngre", fødselsdato: "2017-01-01" };
const valgt = {
    ident: eldre.ident,
    navn: eldre.visningsnavn,
    fødselsdato: eldre.fødselsdato,
    alder: 36,
    erMyndig: true,
    manuellLagtTil: true,
    reellMottaker: mor.ident,
    reellMottakerErVerge: true,
};

beforeEach(() => mocks.useQueries.mockReset());
describe("manuelt valgt person over 24", () => {
    it("ligger sammen med helsøsken selv når forelderens forslag bare har yngre barn", () => {
        mocks.useQueries.mockReturnValueOnce([{ data: [far, mor], isFetching: false }]).mockReturnValueOnce([
            { data: { personensMotpartBarnRelasjon: [{ motpart: mor, fellesBarn: [yngre] }] }, isFetching: false },
            { data: { personensMotpartBarnRelasjon: [{ motpart: far, fellesBarn: [yngre] }] }, isFetching: false },
        ]);
        const resultat = useBarnkurverMedSøsken([], [valgt], true);
        expect(resultat.barnkurver).toHaveLength(1);
        const kurv = resultat.barnkurver[0];
        if (!kurv) throw new Error("Forventet én kurv");
        expect(kurv.motpart).not.toBeNull();
        expect(kurv.barn.map(({ ident }) => ident).sort()).toEqual([eldre.ident, yngre.ident].sort());
        const nyeValg = beregnBarnkurvValg(resultat.barnkurver, [valgt], [eldre.ident, yngre.ident], kurv.id, true);
        expect(nyeValg?.valgteBarn[0]).toEqual(valgt);
        expect(nyeValg?.valgteBarn).toHaveLength(2);
    });
    it("tolker ikke tomt foreldreoppslag som dokumenterte helsøsken", () => {
        mocks.useQueries.mockReturnValueOnce([{ data: [], isFetching: false }]).mockReturnValueOnce([]);
        const resultat = useBarnkurverMedSøsken([], [valgt], true);
        expect(resultat.barnkurver).toHaveLength(1);
        expect(resultat.barnkurver[0]?.motpart).toBeNull();
    });
    it("husker ikke personen etter bortvalg", () => {
        mocks.useQueries.mockReturnValue([]);
        expect(useBarnkurverMedSøsken([], [], true).barnkurver).toEqual([]);
        expect(mocks.useQueries.mock.calls.every(([options]) => options.queries.length === 0)).toBe(true);
    });
});
