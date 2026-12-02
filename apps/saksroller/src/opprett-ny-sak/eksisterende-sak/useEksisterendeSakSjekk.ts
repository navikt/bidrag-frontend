import { useMemo } from "react";
import { useHentSakForPerson } from "../../api/sak.api";
import { useSammePerson } from "../../felles/person/useSammePerson.ts";
import type { ForelderPartRolle } from "../skjema/opprett-sak-schema";
import { beregnEksisterendeSakSjekk } from "./eksisterende-sak-utils.ts";

type Params = {
    partISaken: { ident: string; navn: string; erKjent: boolean | undefined; rolle: ForelderPartRolle | string };
    motpart: { ident: string; rolle: ForelderPartRolle | string; erKjent: boolean | undefined; navn: string };
    erEktefellebidrag?: boolean;
};

export function useEksisterendeSakSjekk({ partISaken, motpart, erEktefellebidrag }: Params) {
    const skalHente = !!partISaken?.ident?.trim() && typeof motpart?.erKjent === "boolean";
    const { data: sakForPartISaken, isLoading, error } = useHentSakForPerson(partISaken?.ident || "", skalHente);
    const sammePerson = useSammePerson(
        skalHente ? [partISaken.ident, motpart?.erKjent ? motpart.ident : undefined] : [],
    );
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
    return { ...resultat, isLoading, harFeil: skalHente && Boolean(error) };
}
