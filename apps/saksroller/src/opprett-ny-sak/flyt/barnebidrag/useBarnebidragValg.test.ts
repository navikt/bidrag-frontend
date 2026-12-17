import { TilgangsFeilError } from "@bidrag/api";
import type { PersonDto } from "@bidrag/api/PersonApi";
import { genererFnr } from "@bidrag/common/playwright/testing/fnrGenerator.ts";
import { QueryClient } from "@tanstack/react-query";
import type { UseFormReturn } from "react-hook-form";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InnloggingsFeilError } from "../../../api/person.api";
import type { BarnebidragSkjemaData, PartISaken } from "../../skjema/opprett-sak-schema";
import { useBarnebidragValg } from "./barnvalg/useBarnebidragValg";

const mocks = vi.hoisted(() => ({
    client: null as QueryClient | null,
    foreldre: new Map<string, PersonDto[] | Error | Promise<PersonDto[]>>(),
    søskenfeil: undefined as Error | undefined,
    start: { låstIdent: null as string | null, partISaken: undefined as PartISaken | undefined },
    form: undefined as UseFormReturn<BarnebidragSkjemaData> | undefined,
}));
vi.mock("react", async (original) => ({
    ...(await original<typeof import("react")>()),
    useRef: (current: unknown) => ({ current }),
    useState: (value: unknown) => [value, vi.fn()],
    useEffect: (effect: () => void) => effect(),
}));
vi.mock("@tanstack/react-query", async (original) => ({
    ...(await original<typeof import("@tanstack/react-query")>()),
    useQueryClient: () => mocks.client,
}));
vi.mock("../../skjema/OpprettSakStartContext", () => ({ useOpprettSakStart: () => mocks.start }));
vi.mock("react-hook-form", async (original) => ({
    ...(await original<typeof import("react-hook-form")>()),
    useFieldArray: () => ({
        replace: (barn: BarnebidragSkjemaData["valgteBarn"]) => mocks.form?.setValue("valgteBarn", barn),
    }),
}));
vi.mock("../../../api/person.api", () => ({
    InnloggingsFeilError: class extends Error {
        constructor() {
            super("Du er ikke logget inn, eller innloggingen har utløpt.");
        }
    },
    hentForeldreinformasjonForBarnQueryOptions: ({ ident }: { ident: string }) => ({
        queryKey: ["foreldre", ident],
        retry: false,
        queryFn: async () => {
            const svar = mocks.foreldre.get(ident) ?? [];
            if (svar instanceof Error) throw svar;
            return svar;
        },
    }),
    hentPersonMotpartBarnRelasjonQueryOptions: ({ ident }: { ident: string }) => ({
        queryKey: ["søsken", ident],
        retry: false,
        queryFn: async () => {
            if (mocks.søskenfeil) throw mocks.søskenfeil;
            return { personensMotpartBarnRelasjon: [] };
        },
    }),
}));

const far = { ident: genererFnr(), visningsnavn: "Test Far" };
const mor = { ident: genererFnr(), visningsnavn: "Test Mor" };
const annen = { ident: genererFnr(), visningsnavn: "Test Annen" };
const kandidat = { ident: genererFnr(), visningsnavn: "Test Kandidat", fødselsdato: "2017-01-01" };
const gammeltBarn = { ident: genererFnr(), navn: "Test Gammelt Barn", alder: 8, erMyndig: false };

function oppsett(sakstype: "Barnebidrag" | "Oppfostringsbidrag" = "Barnebidrag") {
    let data: BarnebidragSkjemaData = {
        kategori: "Nasjonal",
        valgteBarn: [gammeltBarn],
        roller: [
            { type: "BP", ident: far.ident, navn: far.visningsnavn, erKjent: true },
            { type: "BM", ident: mor.ident, navn: mor.visningsnavn, erKjent: true },
        ],
    };
    const abonnement: (() => void)[] = [];
    const form = {
        watch: (felt: keyof BarnebidragSkjemaData | (() => void)) => {
            if (typeof felt === "function") {
                abonnement.push(felt);
                return { unsubscribe: () => {} };
            }
            return data[felt];
        },
        getValues: (felt?: keyof BarnebidragSkjemaData) => (felt ? data[felt] : data),
        setValue: (felt: keyof BarnebidragSkjemaData, value: unknown) => {
            data = { ...data, [felt]: value };
            for (const callback of abonnement) callback();
        },
        formState: { isSubmitted: false },
    } as unknown as UseFormReturn<BarnebidragSkjemaData>;
    mocks.form = form;
    return { form, valg: useBarnebidragValg(form, [], false, [], sakstype) };
}

beforeEach(() => {
    mocks.client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    mocks.foreldre.clear();
    mocks.søskenfeil = undefined;
    mocks.start = { låstIdent: null, partISaken: undefined };
});

describe("tillegging før valgtsettet endres", () => {
    it("setter myndig barn som mottaker ved manuelt søk uten å endre eksisterende valg", async () => {
        const myndigBarn = { ...kandidat, fødselsdato: "2002-01-01" };
        mocks.foreldre.set(myndigBarn.ident, [far, mor]);
        mocks.foreldre.set(gammeltBarn.ident, [far, mor]);
        const { form, valg } = oppsett();

        await valg.onLeggTilBarn(myndigBarn, new AbortController().signal);

        expect(form.getValues("valgteBarn")).toEqual([
            gammeltBarn,
            expect.objectContaining({
                ident: myndigBarn.ident,
                reellMottakerType: "barnet_selv",
                reellMottaker: myndigBarn.ident,
            }),
        ]);
    });

    it("Barnebidrag tillater flere helsøsken selv om BM ikke inngår i saken", async () => {
        mocks.foreldre.set(kandidat.ident, [far, mor]);
        mocks.foreldre.set(gammeltBarn.ident, [far, mor]);
        const { form, valg } = oppsett("Barnebidrag");
        form.setValue("roller", [
            { type: "BP", ident: far.ident, navn: far.visningsnavn, erKjent: true },
            { type: "BM", ident: "", navn: "", erKjent: false },
        ]);
        await valg.onLeggTilBarn(kandidat, new AbortController().signal);
        expect(form.getValues("valgteBarn")).toHaveLength(2);
        expect(form.getValues("roller")[1]?.erKjent).toBe(undefined);
        expect(valg.kontrollerValg()).toBe(true);
    });
    it("Barnebidrag tillater flere barn med samme kjente forelder når den andre er ukjent", () => {
        const nyttBarn = { ident: kandidat.ident, navn: kandidat.visningsnavn, alder: 8, erMyndig: false };
        mocks.client?.setQueryData(["foreldre", gammeltBarn.ident], [far]);
        mocks.client?.setQueryData(["foreldre", nyttBarn.ident], [far]);
        const { form, valg } = oppsett("Barnebidrag");
        form.setValue("valgteBarn", [gammeltBarn, nyttBarn]);
        form.setValue("roller", [
            { type: "BP", ident: far.ident, navn: far.visningsnavn, erKjent: true },
            { type: "BM", ident: "", navn: "", erKjent: false },
        ]);
        expect(valg.kontrollerValg()).toBe(true);
    });
    it("Barnebidrag avviser barn med ulike registrerte foreldre når den andre forelderen er ukjent", () => {
        const nyttBarn = { ident: kandidat.ident, navn: kandidat.visningsnavn, alder: 8, erMyndig: false };
        mocks.client?.setQueryData(["foreldre", gammeltBarn.ident], [far]);
        mocks.client?.setQueryData(["foreldre", nyttBarn.ident], [annen]);
        const { form, valg } = oppsett("Barnebidrag");
        form.setValue("valgteBarn", [gammeltBarn, nyttBarn]);
        form.setValue("roller", [
            { type: "BP", ident: far.ident, navn: far.visningsnavn, erKjent: true },
            { type: "BM", ident: "", navn: "", erKjent: false },
        ]);
        expect(valg.kontrollerValg()).toBe(false);
    });
    it("oppfostringsbidrag erstatter helsøsken med manuelt lagt til barn når begge foreldre er kjent", async () => {
        mocks.foreldre.set(kandidat.ident, [far, mor]);
        mocks.foreldre.set(gammeltBarn.ident, [far, mor]);
        const { form, valg } = oppsett("Oppfostringsbidrag");
        await valg.onLeggTilBarn(kandidat, new AbortController().signal);
        expect(form.getValues("valgteBarn").map(({ ident }) => ident)).toEqual([kandidat.ident]);
        expect(valg.kontrollerValg()).toBe(true);
    });
    it("oppfostringsbidrag erstatter helsøsken med manuelt lagt til barn når BM er ukjent", async () => {
        mocks.foreldre.set(kandidat.ident, [far, mor]);
        mocks.foreldre.set(gammeltBarn.ident, [far, mor]);
        const { form, valg } = oppsett("Oppfostringsbidrag");
        form.setValue("roller", [
            { type: "BP", ident: far.ident, navn: far.visningsnavn, erKjent: true },
            { type: "BM", ident: "", navn: "", erKjent: false },
        ]);
        await valg.onLeggTilBarn(kandidat, new AbortController().signal);
        expect(form.getValues("valgteBarn").map(({ ident }) => ident)).toEqual([kandidat.ident]);
        expect(form.getValues("roller")[1]?.erKjent).toBe(false);
        expect(valg.kontrollerValg()).toBe(true);
    });
    it("oppfostringsbidrag stopper innsending av flere barn med samme kjente forelder når den andre er ukjent", () => {
        const nyttBarn = { ident: kandidat.ident, navn: kandidat.visningsnavn, alder: 8, erMyndig: false };
        mocks.client?.setQueryData(["foreldre", gammeltBarn.ident], [far]);
        mocks.client?.setQueryData(["foreldre", nyttBarn.ident], [far]);
        const { form, valg } = oppsett("Oppfostringsbidrag");
        form.setValue("valgteBarn", [gammeltBarn, nyttBarn]);
        form.setValue("roller", [
            { type: "BP", ident: far.ident, navn: far.visningsnavn, erKjent: true },
            { type: "BM", ident: "", navn: "", erKjent: false },
        ]);
        expect(valg.kontrollerValg()).toBe(false);
    });
    it("oppfostringsbidrag beholder kjent BP når registrerte relasjoner mangler", async () => {
        const { form, valg } = oppsett("Oppfostringsbidrag");
        form.setValue("roller", [
            { type: "BP", ident: far.ident, navn: far.visningsnavn, erKjent: true },
            { type: "BM", ident: "", navn: "", erKjent: false },
        ]);
        await valg.onLeggTilBarn(kandidat, new AbortController().signal);
        expect(form.getValues("roller")[0]?.ident).toBe(far.ident);
        expect(form.getValues("valgteBarn").map(({ ident }) => ident)).toEqual([kandidat.ident]);
    });
    it("kan kontrollere eksisterende valg på nytt etter 401 uten å legge til kandidaten", async () => {
        mocks.foreldre.set(kandidat.ident, new InnloggingsFeilError());
        const { form, valg } = oppsett();
        const før = form.getValues();
        await expect(valg.onLeggTilBarn(kandidat, new AbortController().signal)).rejects.toThrow(/ikke logget inn/);
        expect(valg.kontrollerValg()).toBe(false);
        mocks.foreldre.set(gammeltBarn.ident, [far, mor]);
        await valg.kontrollerPåNytt();
        expect(valg.kontrollerValg()).toBe(true);
        expect(form.getValues()).toEqual(før);
    });
    for (const feiltype of ["500", "timeout", "401"]) {
        it(`beholder eksisterende barn og foreldre ved ${feiltype}`, async () => {
            mocks.foreldre.set(
                kandidat.ident,
                feiltype === "401"
                    ? new InnloggingsFeilError()
                    : Object.assign(new Error(feiltype), { isAxiosError: true }),
            );
            const { form, valg } = oppsett();
            const før = form.getValues();
            await expect(valg.onLeggTilBarn(kandidat, new AbortController().signal)).rejects.toThrow(
                feiltype === "401" ? /ikke logget inn/ : /tidligere valg er beholdt/,
            );
            expect(form.getValues()).toEqual(før);
        });
    }
    it("beholder eksisterende valg også når nødvendig søskenoppslag feiler", async () => {
        mocks.foreldre.set(kandidat.ident, [far, mor]);
        mocks.søskenfeil = Object.assign(new Error("500"), { isAxiosError: true });
        const { form, valg } = oppsett();
        const før = form.getValues();
        await expect(valg.onLeggTilBarn(kandidat, new AbortController().signal)).rejects.toThrow(
            /tidligere valg er beholdt/,
        );
        expect(form.getValues()).toEqual(før);
    });
    it("lar uventede feil fra skjemaskriving boble opp", async () => {
        mocks.foreldre.set(kandidat.ident, [far, mor]);
        const { form, valg } = oppsett();
        const skrivefeil = new Error("Skjemaskriving feilet");
        const setValue = form.setValue;
        form.setValue = ((felt: keyof BarnebidragSkjemaData, verdi: unknown) => {
            if (felt === "valgteBarn") throw skrivefeil;
            Reflect.apply(setValue, form, [felt, verdi]);
        }) as typeof form.setValue;

        await expect(valg.onLeggTilBarn(kandidat, new AbortController().signal)).rejects.toBe(skrivefeil);
    });
    it("erstatter annen flokk og tømmer bare uforenlig forelder", async () => {
        mocks.foreldre.set(kandidat.ident, [far, annen]);
        mocks.foreldre.set(gammeltBarn.ident, [far, mor]);
        const { form, valg } = oppsett();
        expect(await valg.onLeggTilBarn(kandidat, new AbortController().signal)).toBe(true);
        expect(form.getValues("valgteBarn").map(({ ident }) => ident)).toEqual([kandidat.ident]);
        expect(form.getValues("roller").find(({ type }) => type === "BP")?.ident).toBe(far.ident);
        expect(form.getValues("roller").find(({ type }) => type === "BM")?.erKjent).toBeUndefined();
    });
    it("beholder dokumentert helsøsken", async () => {
        mocks.foreldre.set(kandidat.ident, [far, mor]);
        mocks.foreldre.set(gammeltBarn.ident, [mor, far]);
        const { form, valg } = oppsett();
        await valg.onLeggTilBarn(kandidat, new AbortController().signal);
        expect(form.getValues("valgteBarn").map(({ ident }) => ident)).toEqual([gammeltBarn.ident, kandidat.ident]);
    });
    it("avviser registrerte foreldre som utelukker låst startforelder", async () => {
        mocks.start = {
            låstIdent: far.ident,
            partISaken: { ident: far.ident, navn: far.visningsnavn, rolle: "bidragspliktig" },
        };
        mocks.foreldre.set(kandidat.ident, [mor, annen]);
        const { form, valg } = oppsett();
        const før = form.getValues();
        await expect(valg.onLeggTilBarn(kandidat, new AbortController().signal)).rejects.toThrow(/låste startpersonen/);
        expect(form.getValues()).toEqual(før);
    });
    it("beholder låst forelder ved tomt svar og erstatter tidligere barn uten søskenbevis", async () => {
        mocks.start = {
            låstIdent: far.ident,
            partISaken: { ident: far.ident, navn: far.visningsnavn, rolle: "bidragspliktig" },
        };
        const { form, valg } = oppsett();
        await valg.onLeggTilBarn(kandidat, new AbortController().signal);
        expect(form.getValues("roller")[0]?.ident).toBe(far.ident);
        expect(form.getValues("valgteBarn").map(({ ident }) => ident)).toEqual([kandidat.ident]);
    });
    it("beholder 403 som feiltilstand for den eksisterende bekreftelsesveien", async () => {
        mocks.foreldre.set(kandidat.ident, new TilgangsFeilError("Forelder kan ikke vises"));
        const { form, valg } = oppsett();
        await valg.onLeggTilBarn(kandidat, new AbortController().signal);
        expect(form.getValues("valgteBarn").map(({ ident }) => ident)).toEqual([kandidat.ident]);
        expect(mocks.client?.getQueryState(["foreldre", kandidat.ident])?.status).toBe("error");
    });
    for (const avbryt of [true, false]) {
        it(
            avbryt ? "forkaster svar etter Avbryt" : "forkaster svar også når forelderen byttes bort og tilbake",
            async () => {
                let svar: (foreldre: PersonDto[]) => void = () => {};
                mocks.foreldre.set(
                    kandidat.ident,
                    new Promise((resolve) => {
                        svar = resolve;
                    }),
                );
                const { form, valg } = oppsett();
                const før = form.getValues();
                const controller = new AbortController();
                const resultat = valg.onLeggTilBarn(kandidat, controller.signal);
                if (avbryt) controller.abort();
                else {
                    form.setValue("roller", []);
                    form.setValue("roller", før.roller);
                }
                svar([far, mor]);
                expect(await resultat).toBe(false);
                expect(form.getValues()).toEqual(før);
            },
        );
    }
    it("sperrer siste kontroll mens et oppslag henter på nytt med cached data", async () => {
        const { form, valg } = oppsett();
        form.setValue("valgteBarn", [gammeltBarn]);
        mocks.client?.setQueryData(["foreldre", gammeltBarn.ident], [far, mor]);
        let svar: (foreldre: PersonDto[]) => void = () => {};
        const henting = mocks.client?.fetchQuery({
            queryKey: ["foreldre", gammeltBarn.ident],
            queryFn: () =>
                new Promise<PersonDto[]>((resolve) => {
                    svar = resolve;
                }),
        });
        expect(valg.kontrollerValg()).toBe(false);
        svar([far, mor]);
        await henting;
        expect(valg.kontrollerValg()).toBe(true);
    });
});
