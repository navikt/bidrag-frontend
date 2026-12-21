import type { MotpartBarnRelasjon } from "@bidrag/api/PersonApi";
import { erUnderMaksAlder } from "../../../felles/barn/barn-regler";
import { grupperBarnIKurver } from "../../barn/barnkurver";
import type { Barnkurv, ForelderPart } from "../../skjema/opprett-sak-schema";

export function barnkurverForForeldre(
    relasjoner: MotpartBarnRelasjon[],
    bidragspliktig: Pick<ForelderPart, "ident" | "erKjent">,
    bidragsmottaker: Pick<ForelderPart, "ident" | "erKjent">,
    forelder: Barnkurv["forelder"],
): Barnkurv[] {
    const bp = bidragspliktig.ident;
    const bm = bidragsmottaker.ident;
    if (!bp && !bm) return [];
    const aktuelleRelasjoner =
        bidragspliktig.erKjent === false || bidragsmottaker.erKjent === false
            ? relasjoner.filter((relasjon) => !relasjon.motpart)
            : relasjoner;
    const kurver =
        bp && bm
            ? [utledFellesBarn(aktuelleRelasjoner, bm)].filter((kurv) => kurv !== null)
            : utledBarnkurverForForelder(aktuelleRelasjoner);
    return grupperBarnIKurver(kurver, forelder);
}

/** Kurvene der forelderen har barn med ukjent annen forelder. */
export function barnkurverMedUkjentForelder(
    relasjoner: MotpartBarnRelasjon[],
    forelder: Barnkurv["forelder"],
): Barnkurv[] {
    return grupperBarnIKurver(utledBarnkurverForForelder(relasjoner.filter((relasjon) => !relasjon.motpart)), forelder);
}

function slåSammenUnikeBarn(eksisterende: MotpartBarnRelasjon["fellesBarn"], nye: MotpartBarnRelasjon["fellesBarn"]) {
    const identer = new Set(eksisterende.map((barn) => barn.ident));
    return [
        ...eksisterende,
        ...nye.filter((barn) => {
            if (identer.has(barn.ident)) return false;
            identer.add(barn.ident);
            return true;
        }),
    ];
}

/**
 * 🔴 Barn BP har sammen med valgt BM, som valgbare barn i saken. Bare relasjonen med BM brukes,
 * så barn fra andre forhold vises aldri. Barn som er lagt til manuelt, vises også her når de
 * er felles barn, sammen med søsknene sine.
 */
export function utledFellesBarn(
    relasjonerTilBp: MotpartBarnRelasjon[] | undefined,
    bidragsmottakerIdent: string | undefined,
): MotpartBarnRelasjon | null {
    const relasjon = relasjonerTilBp?.find((r) => !!bidragsmottakerIdent && r.motpart?.ident === bidragsmottakerIdent);
    const fellesBarn = relasjon?.fellesBarn.filter(erUnderMaksAlder) ?? [];
    return relasjon && fellesBarn.length > 0 ? { ...relasjon, fellesBarn } : null;
}

/** Barnkurver for en forelder: bare barn opp til og med 24 år, slått sammen per motpart og forelderrolle. */
export function utledBarnkurverForForelder(relasjoner: MotpartBarnRelasjon[]): MotpartBarnRelasjon[] {
    const barnkurver: MotpartBarnRelasjon[] = [];
    for (const relasjon of relasjoner) {
        const fellesBarn = relasjon.fellesBarn.filter(erUnderMaksAlder);
        if (fellesBarn.length === 0) continue;
        const eksisterende = barnkurver.find(
            (r) =>
                r.motpart?.ident === relasjon.motpart?.ident &&
                r.forelderrolleMotpart === relasjon.forelderrolleMotpart,
        );
        if (eksisterende) eksisterende.fellesBarn = slåSammenUnikeBarn(eksisterende.fellesBarn, fellesBarn);
        else barnkurver.push({ ...relasjon, fellesBarn: slåSammenUnikeBarn([], fellesBarn) });
    }
    return barnkurver;
}
