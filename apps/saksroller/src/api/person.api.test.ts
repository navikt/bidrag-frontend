import { TilgangsFeilError } from "@bidrag/api";
import { genererFnr } from "@bidrag/common/playwright/testing/fnrGenerator.ts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InnloggingsFeilError } from "./innloggingsfeil.ts";
import { hentForeldreinformasjonForBarnQueryOptions } from "./person.api.ts";

const mocks = vi.hoisted(() => ({
    hentForelderBarnRelasjon1: vi.fn(),
    hentPersonPost: vi.fn(),
}));

vi.mock("@bidrag/api", () => ({
    BIDRAG_PERSON_API: {
        forelderbarnrelasjon: { hentForelderBarnRelasjon1: mocks.hentForelderBarnRelasjon1 },
        informasjon: { hentPersonPost: mocks.hentPersonPost },
    },
    TilgangsFeilError: class TilgangsFeilError extends Error {},
}));

vi.mock("@bidrag/common", () => ({
    SecureLoggerService: { info: vi.fn(() => Promise.resolve()), warn: vi.fn(() => Promise.resolve()) },
    StringUtils: { isEmpty: (value: string) => !value },
}));

vi.mock("@tanstack/react-query", () => ({
    useQuery: vi.fn(),
    useSuspenseQueries: vi.fn(),
    useSuspenseQuery: vi.fn(),
}));

vi.mock("./sak.api", () => ({
    QueryKeys: {
        hentPersoninfo: (ident: string) => ["hent_personinfo", ident],
    },
}));

const statusFeil = (status: number) => ({ response: { status } });

beforeEach(() => {
    mocks.hentForelderBarnRelasjon1.mockReset();
    mocks.hentPersonPost.mockReset();
});

describe("hentForeldreinformasjonForBarnQueryOptions", () => {
    it("lar feil fra relasjonsoppslaget fortsette som sperrende feil", async () => {
        const feil = statusFeil(403);
        mocks.hentForelderBarnRelasjon1.mockRejectedValue(feil);

        await expect(hentForeldreinformasjonForBarnQueryOptions({ ident: genererFnr() }).queryFn()).rejects.toBe(feil);
    });

    it("klassifiserer 401 fra relasjonsoppslaget som innloggingsfeil", async () => {
        mocks.hentForelderBarnRelasjon1.mockRejectedValue(statusFeil(401));

        await expect(
            hentForeldreinformasjonForBarnQueryOptions({ ident: genererFnr() }).queryFn(),
        ).rejects.toBeInstanceOf(InnloggingsFeilError);
    });

    it("klassifiserer manglende tilgang til foreldreinformasjon som skjult forelder", async () => {
        const barnIdent = genererFnr();
        const forelderIdent = genererFnr();
        mocks.hentForelderBarnRelasjon1.mockResolvedValue({
            data: {
                forelderBarnRelasjon: [{ minRolleForPerson: "BARN", relatertPersonsIdent: forelderIdent }],
            },
        });
        mocks.hentPersonPost.mockRejectedValue(statusFeil(403));

        await expect(hentForeldreinformasjonForBarnQueryOptions({ ident: barnIdent }).queryFn()).rejects.toBeInstanceOf(
            TilgangsFeilError,
        );
    });
});
