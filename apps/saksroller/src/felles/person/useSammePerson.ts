import { type KanoniskPersonidentitet, kanoniskPersonidentitetQuery } from "@bidrag/common";
import { type QueryObserverResult, useQueries } from "@tanstack/react-query";
import { useCallback } from "react";

/** Sann når [lagretIdent] og [annenIdent] tilhører samme person. */
export type SammePerson = (lagretIdent?: string | null, annenIdent?: string | null) => boolean;

export const eksaktSammePerson: SammePerson = (lagretIdent, annenIdent) => !!lagretIdent && lagretIdent === annenIdent;

const tilIdentiteter = (resultater: QueryObserverResult<KanoniskPersonidentitet | null>[]) =>
    resultater.flatMap((resultat) => (resultat.data ? [resultat.data] : []));

/**
 * Sjekk som finner en person uansett hvilken ident som er lagret, for eksempel når saken har en tidligere ident (DNR)
 * og PDL gir den gjeldende identen (FNR). Henter identene til personene i [identer] fra bidrag-person, så én av de to
 * identene i sjekken må tilhøre en av dem.
 * En feil fra bidrag-person sendes til nærmeste ErrorBoundary. Før identene er hentet, sammenlignes identene direkte.
 */
export function useSammePerson(identer: (string | null | undefined)[]): SammePerson {
    const unikeIdenter = [...new Set(identer.filter((ident): ident is string => !!ident))];
    const identiteter = useQueries({
        queries: unikeIdenter.map((ident) => ({ ...kanoniskPersonidentitetQuery(ident), throwOnError: true })),
        combine: tilIdentiteter,
    });
    return useCallback(
        (lagretIdent, annenIdent) =>
            eksaktSammePerson(lagretIdent, annenIdent) ||
            identiteter.some((identitet) => identitet.inneholder(lagretIdent) && identitet.inneholder(annenIdent)),
        [identiteter],
    );
}
