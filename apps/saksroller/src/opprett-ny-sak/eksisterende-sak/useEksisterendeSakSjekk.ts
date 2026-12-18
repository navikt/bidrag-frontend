import { useQueries } from "@tanstack/react-query";
import { useMemo } from "react";
import { hentSakForPersonQueryOptions, useHentSakForPerson } from "../../api/sak.api";
import { useSammePersonMedStatus } from "../../felles/person/useSammePerson.ts";
import type { ForelderPartRolle } from "../skjema/opprett-sak-schema";
import { beregnEksisterendeSakSjekk } from "./eksisterende-sak-utils.ts";

type Params = {
    partISaken: { ident: string; navn: string; erKjent: boolean | undefined; rolle: ForelderPartRolle | string };
    motpart: { ident: string; rolle: ForelderPartRolle | string; erKjent: boolean | undefined; navn: string };
    valgteBarn?: { ident: string; navn: string }[];
    erEktefellebidrag?: boolean;
};

export function useEksisterendeSakSjekk({ partISaken, motpart, valgteBarn, erEktefellebidrag }: Params) {
    const skalHente = !!partISaken?.ident?.trim() && typeof motpart?.erKjent === "boolean";
    const {
        data: sakForPartISaken,
        isLoading: lasterSaker,
        error,
    } = useHentSakForPerson(partISaken?.ident || "", skalHente);
    const barnTilSjekk = erEktefellebidrag ? [] : (valgteBarn ?? []);
    const barnesøk = useQueries({
        queries: barnTilSjekk.map(({ ident }) => ({ ...hentSakForPersonQueryOptions(ident), retry: false })),
    });
    const { sammePerson, laster: lasterIdenter } = useSammePersonMedStatus(
        skalHente ? [partISaken.ident, motpart?.erKjent ? motpart.ident : undefined] : [],
    );
    const {
        sammePerson: sammeBarn,
        laster: lasterBarnIdenter,
        harFeil: barnIdentOppslagFeilet,
    } = useSammePersonMedStatus(
        barnTilSjekk.map(({ ident }) => ident),
        { throwOnError: false },
    );
    // Sjekken venter også på identene, slik at en sak med en tidligere ident for partene ikke ser ut som ingen sak.
    const isLoading = lasterSaker || lasterIdenter || lasterBarnIdenter || barnesøk.some((søk) => søk.isLoading);
    const resultat = useMemo(
        () =>
            beregnEksisterendeSakSjekk({
                partISaken,
                motpart,
                erEktefellebidrag,
                skalHente,
                isLoading,
                error,
                sakForPartISaken,
                sammePerson,
            }),
        [partISaken, motpart, erEktefellebidrag, skalHente, isLoading, error, sakForPartISaken, sammePerson],
    );
    const barnesaker = barnTilSjekk.flatMap((barn, indeks) => {
        const saker = new Map(
            [...(sakForPartISaken ?? []), ...(barnesøk[indeks]?.data ?? [])]
                .filter(
                    (sak) =>
                        sak.saksnummer !== resultat.eksisterendeSak?.saksnummer &&
                        sak.roller.some((rolle) => rolle.type === "BA" && sammeBarn(rolle.fodselsnummer, barn.ident)),
                )
                .map((sak) => [sak.saksnummer, sak]),
        );
        return Array.from(saker.values(), (sak) => ({ barn, sak }));
    });
    return {
        ...resultat,
        barnesaker,
        barnOppslagFeilet: barnIdentOppslagFeilet || barnesøk.some((søk) => søk.isError),
        isLoading,
        harFeil: skalHente && Boolean(error),
    };
}
