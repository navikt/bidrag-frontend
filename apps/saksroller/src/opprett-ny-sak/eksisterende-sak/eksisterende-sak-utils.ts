import { TilgangsFeilError } from "@bidrag/api";
import type { BidragssakDto } from "@bidrag/api/SakApi";
import { eksaktSammePerson, type SammePerson } from "../../felles/person/useSammePerson.ts";

type Grunnlag = {
    partISaken: { ident: string; navn: string; rolle: string };
    motpart: { ident: string; rolle: string; erKjent: boolean | undefined };
    erEktefellebidrag?: boolean;
    skalHente: boolean;
    isLoading: boolean;
    error: unknown;
    sakForPartISaken: BidragssakDto[] | undefined;
    /** Finner partene i saken også når saken har en tidligere ident for dem. */
    sammePerson?: SammePerson;
};

export type SakerUtenMotpart = { saker: BidragssakDto[]; partRolle: "BP" | "BM" };

type Resultat = {
    harEksisterendeSak: boolean;
    eksisterendeSak: BidragssakDto | null;
    statusmelding: { type: "error" | "warning"; melding: string } | null;
    sakerUtenMotpart?: SakerUtenMotpart;
};

export function beregnEksisterendeSakSjekk({
    partISaken,
    motpart,
    erEktefellebidrag,
    skalHente,
    isLoading,
    error,
    sakForPartISaken,
    sammePerson = eksaktSammePerson,
}: Grunnlag): Resultat {
    const ingenTreff = { harEksisterendeSak: false, eksisterendeSak: null, statusmelding: null };
    if (!skalHente) return ingenTreff;
    if (error) {
        return {
            ...ingenTreff,
            statusmelding:
                error instanceof TilgangsFeilError
                    ? { type: "error", melding: error.message }
                    : { type: "warning", melding: "Feil ved henting av eksisterende sak. Kontakt support." },
        };
    }
    if (isLoading || !sakForPartISaken?.length) return ingenTreff;

    const partRolle = partISaken.rolle === "bidragspliktig" ? "BP" : "BM";
    const motpartRolle = motpart.rolle === "bidragspliktig" ? "BP" : "BM";
    if (motpart.erKjent === false) {
        const saker = sakForPartISaken.filter(
            (sak) =>
                sak.roller.some(
                    (rolle) => sammePerson(rolle.fodselsnummer, partISaken.ident) && rolle.type === partRolle,
                ) && !sak.roller.some((rolle) => rolle.type === motpartRolle),
        );
        if (!saker.length) return ingenTreff;
        return {
            ...ingenTreff,
            sakerUtenMotpart: { saker, partRolle },
        };
    }

    const funnetSak = sakForPartISaken.find((sak) => {
        const harBeggeRoller =
            sak.roller.some(
                (rolle) => sammePerson(rolle.fodselsnummer, partISaken.ident) && rolle.type === partRolle,
            ) &&
            sak.roller.some((rolle) => sammePerson(rolle.fodselsnummer, motpart.ident) && rolle.type === motpartRolle);
        const harBarn = sak.roller.some((rolle) => rolle.type === "BA");
        return harBeggeRoller && (sak.arbeidsfordeling === "EEN" || (erEktefellebidrag && !harBarn));
    });
    return funnetSak ? { harEksisterendeSak: true, eksisterendeSak: funnetSak, statusmelding: null } : ingenTreff;
}
