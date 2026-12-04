import { BIDRAG_PERSON_API, TilgangsFeilError } from "@bidrag/api";
import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
    erSammePerson,
    KanoniskPersonidentitet,
    KanoniskPersonidentitetError,
    kanoniskPersonidentitetQuery,
} from "./KanoniskPersonidentitet";

vi.mock("@bidrag/api", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@bidrag/api")>()),
    BIDRAG_PERSON_API: { personidenter: { hentePersonidenter: vi.fn() } },
}));

const hentePersonidenter = vi.mocked(BIDRAG_PERSON_API.personidenter.hentePersonidenter);
const dnr = "41017512345";
const fnr = "01017512345";

const nyQueryClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

describe("KanoniskPersonidentitet.builder", () => {
    beforeEach(() => hentePersonidenter.mockReset());

    it("finner alle identene til personen, og den gjeldende identen", async () => {
        hentePersonidenter.mockResolvedValue({
            data: [
                { ident: fnr, historisk: false, gruppe: "FOLKEREGISTERIDENT" },
                { ident: dnr, historisk: true, gruppe: "FOLKEREGISTERIDENT" },
            ],
        } as never);

        const identitet = await KanoniskPersonidentitet.builder(nyQueryClient()).ident(dnr).build();

        expect(identitet.gjeldende).toBe(fnr);
        expect(erSammePerson(identitet, fnr)).toBe(true);
        expect(erSammePerson(identitet, dnr)).toBe(true);
        expect(erSammePerson(identitet, "01017512399")).toBe(false);
    });

    it("kaster en feil når PDL ikke kjenner identen, og bruker den gitte identen bare når kalleren ber om det", async () => {
        hentePersonidenter.mockResolvedValue({ data: [] } as never);

        await expect(KanoniskPersonidentitet.builder(nyQueryClient()).ident(fnr).build()).rejects.toBeInstanceOf(
            KanoniskPersonidentitetError,
        );
        const identitet = await KanoniskPersonidentitet.builder(nyQueryClient())
            .ident(fnr)
            .brukGittIdentHvisBidragPersonFeiler()
            .build();
        expect([...identitet.alle]).toEqual([fnr]);
    });

    it("lagrer ikke en feil fra bidrag-person i cachen", async () => {
        const queryClient = nyQueryClient();
        hentePersonidenter.mockRejectedValueOnce(new Error("bidrag-person svarer ikke"));
        await expect(KanoniskPersonidentitet.builder(queryClient).ident(fnr).build()).rejects.toBeInstanceOf(
            KanoniskPersonidentitetError,
        );

        hentePersonidenter.mockResolvedValueOnce({
            data: [{ ident: fnr, historisk: false, gruppe: "FOLKEREGISTERIDENT" }],
        } as never);
        const identitet = await KanoniskPersonidentitet.builder(queryClient).ident(fnr).build();

        expect(identitet.gjeldende).toBe(fnr);
        expect(hentePersonidenter).toHaveBeenCalledTimes(2);
    });

    it("gir en feil med tekst til saksbehandleren når bidrag-person feiler", async () => {
        hentePersonidenter.mockRejectedValueOnce(new Error("bidrag-person svarer ikke"));

        const feil = await nyQueryClient()
            .fetchQuery(kanoniskPersonidentitetQuery(fnr))
            .catch((error: unknown) => error);

        expect(feil).toBeInstanceOf(KanoniskPersonidentitetError);
        expect((feil as Error).message).toBe(
            "Kunne ikke hente identene til personen fra bidrag-person. Prøv igjen senere.",
        );
    });

    it("sender en tilgangsfeil videre som den er", async () => {
        hentePersonidenter.mockRejectedValueOnce(new TilgangsFeilError("Du har ikke tilgang"));

        const feil = await nyQueryClient()
            .fetchQuery(kanoniskPersonidentitetQuery(fnr))
            .catch((error: unknown) => error);

        expect(feil).toBeInstanceOf(TilgangsFeilError);
    });

    it("slår ikke opp en samhandler-ID i bidrag-person", async () => {
        const samhandlerId = "80000012345";

        const identitet = await KanoniskPersonidentitet.builder(nyQueryClient()).ident(samhandlerId).build();

        expect(erSammePerson(identitet, samhandlerId)).toBe(true);
        expect(hentePersonidenter).not.toHaveBeenCalled();
    });
});
