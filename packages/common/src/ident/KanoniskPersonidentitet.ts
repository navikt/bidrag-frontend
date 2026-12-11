import { BIDRAG_PERSON_API, TilgangsFeilError } from "@bidrag/api";
import type { PersonidentDto } from "@bidrag/api/PersonApi";
import { type QueryClient, queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { withQueryErrorHandlingV2 } from "../query/withQueryErrorHandling";

/**
 * Alle identer (FNR, DNR, NPID, også historiske) som tilhører én person.
 *
 * Bruk denne når data skal finnes uavhengig av hvilken ident dataene ble lagret med, eller hvilken
 * ident det spørres med. Opprett den med builderen, som henter identene fra bidrag-person.
 */
export class KanoniskPersonidentitet {
    /** Personens gjeldende ident. */
    readonly gjeldende: string;
    readonly npid: ReadonlySet<string>;
    /** Alle identene til personen, gjeldende ident inkludert. */
    readonly alle: ReadonlySet<string>;

    constructor(gjeldende: string, folkeregisteridenter: string[] = [], npid: string[] = []) {
        this.gjeldende = gjeldende;
        this.npid = new Set(npid);
        this.alle = new Set([...folkeregisteridenter, ...npid, gjeldende]);
    }

    /** Sann når [ident] er en av identene til personen. */
    inneholder(ident?: string | null): boolean {
        return !!ident && this.alle.has(ident);
    }

    /** Identitet som bare kjenner den gitte identen. */
    static kunGittIdent(ident: string): KanoniskPersonidentitet {
        return new KanoniskPersonidentitet(ident);
    }

    /** Eksempel: `await KanoniskPersonidentitet.builder(queryClient).ident(ident).build()`. */
    static builder(queryClient: QueryClient): KanoniskPersonidentitetBuilder {
        return new KanoniskPersonidentitetBuilder(queryClient);
    }
}

const FEIL_I_BIDRAG_PERSON = "Kunne ikke hente identene til personen fra bidrag-person. Prøv igjen senere.";
const IDENT_UKJENT_I_PDL = "PDL kjenner ikke identen, så identene til personen kan ikke hentes.";

/** Feil når identene til en person ikke kan hentes. Meldingen kan vises til saksbehandleren. */
export class KanoniskPersonidentitetError extends Error {
    constructor(message: string, cause?: unknown) {
        super(message, { cause });
        this.name = "KanoniskPersonidentitetError";
    }
}

/** Identer som ikke er personidenter (for eksempel samhandler-ID eller organisasjonsnummer), slås ikke opp i bidrag-person. */
function erPersonident(ident: string): boolean {
    return /^\d{11}$/.test(ident) && !/^[89]/.test(ident);
}

function tilIdentitet(gittIdent: string, personidenter: PersonidentDto[]): KanoniskPersonidentitet {
    const folkeregisteridenter = personidenter.filter((it) => it.gruppe === "FOLKEREGISTERIDENT");
    const npid = personidenter.filter((it) => it.gruppe === "NPID");
    const gjeldende =
        folkeregisteridenter.find((it) => !it.historisk)?.ident ?? npid.find((it) => !it.historisk)?.ident ?? gittIdent;
    return new KanoniskPersonidentitet(
        gjeldende,
        folkeregisteridenter.map((it) => it.ident),
        npid.map((it) => it.ident),
    );
}

/**
 * Henter identene til personen fra bidrag-person. Feiler når bidrag-person feiler eller PDL ikke kjenner identen.
 * En feil blir ikke lagret i cachen, så neste oppslag prøver på nytt.
 */
export function kanoniskPersonidentitetQuery(ident?: string | null) {
    return queryOptions({
        queryKey: ["kanoniskPersonidentitet", ident],
        queryFn: async (): Promise<KanoniskPersonidentitet | null> => {
            if (!ident) return null;
            if (!erPersonident(ident)) return KanoniskPersonidentitet.kunGittIdent(ident);
            const personidenter = await withQueryErrorHandlingV2(
                "kanoniskPersonidentitet",
                async () => {
                    const { data } = await BIDRAG_PERSON_API.personidenter.hentePersonidenter({
                        ident,
                        grupper: ["FOLKEREGISTERIDENT", "NPID"],
                        inkludereHistoriske: true,
                    });
                    return data;
                },
                { notFoundValue: [] },
            ).catch((error: unknown) => {
                // En tilgangsfeil håndteres som andre tilgangsfeil i appene, og pakkes derfor ikke inn.
                if (error instanceof TilgangsFeilError) throw error;
                throw new KanoniskPersonidentitetError(FEIL_I_BIDRAG_PERSON, error);
            });
            if (personidenter.length === 0) {
                throw new KanoniskPersonidentitetError(IDENT_UKJENT_I_PDL);
            }
            return tilIdentitet(ident, personidenter);
        },
        staleTime: 10 * 60 * 1000,
    });
}

/**
 * Kaster en feil når bidrag-person feiler eller PDL ikke kjenner identen.
 * Et oppslag som bare bruker den gitte identen, kan gå glipp av data som er lagret under personens andre identer, uten at noen merker det.
 * Bruk [brukGittIdentHvisBidragPersonFeiler] bare når det er riktig for kalleren, og skriv en kommentar ved kallet som sier hvorfor.
 */
export class KanoniskPersonidentitetBuilder {
    private gittIdent?: string;
    private brukGittIdent = false;

    constructor(private readonly queryClient: QueryClient) {}

    ident(ident: string): this {
        this.gittIdent = ident;
        return this;
    }

    /** Lag en identitet med bare den gitte identen, i stedet for å kaste en feil, når bidrag-person feiler eller PDL ikke kjenner identen. */
    brukGittIdentHvisBidragPersonFeiler(): this {
        this.brukGittIdent = true;
        return this;
    }

    async build(): Promise<KanoniskPersonidentitet> {
        const ident = this.gittIdent;
        if (!ident) throw new KanoniskPersonidentitetError("Builderen trenger en ident");
        try {
            return (await this.queryClient.fetchQuery(kanoniskPersonidentitetQuery(ident))) as KanoniskPersonidentitet;
        } catch (error) {
            if (!this.brukGittIdent) {
                throw error instanceof KanoniskPersonidentitetError
                    ? error
                    : new KanoniskPersonidentitetError(
                          "Kunne ikke hente identene til personen fra bidrag-person",
                          error,
                      );
            }
            console.warn("Kunne ikke hente identene til personen. Bruker bare den gitte identen.", error);
            return KanoniskPersonidentitet.kunGittIdent(ident);
        }
    }
}

/**
 * Identiteten til personen med [ident], for bruk i en komponent. Venter med Suspense, og sender en feil til nærmeste ErrorBoundary.
 * Gir `null` når [ident] mangler.
 */
export function useKanoniskPersonidentitet(ident?: string | null): KanoniskPersonidentitet | null {
    return useSuspenseQuery(kanoniskPersonidentitetQuery(ident)).data;
}

/** Sann når [annenIdent] tilhører personen i [identitet]. */
export function erSammePerson(
    identitet: KanoniskPersonidentitet | null | undefined,
    annenIdent?: string | null,
): boolean {
    return !!identitet && identitet.inneholder(annenIdent);
}
