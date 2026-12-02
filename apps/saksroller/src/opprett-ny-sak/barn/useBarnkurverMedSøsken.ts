import { useQueries } from "@tanstack/react-query";
import {
    hentForeldreinformasjonForBarnQueryOptions,
    hentPersonMotpartBarnRelasjonQueryOptions,
    InnloggingsFeilError,
} from "../../api/person.api";
import type { Barnkurv, BarnMedAlder } from "../skjema/opprett-sak-schema";
import { grupperBarnIKurver, slåSammenBarnkurver } from "./barnkurver";

export function useBarnkurverMedSøsken(barnkurver: Barnkurv[], valgteBarn: BarnMedAlder[], beholdValgteBarn = false) {
    const manueltValgteBarn = valgteBarn.filter((barn) => barn.manuellLagtTil);
    const manueltBarnPerIdent = new Map(manueltValgteBarn.map((barn) => [barn.ident, barn]));
    const foreldreSøk = useQueries({
        queries: manueltValgteBarn.map((barn) => hentForeldreinformasjonForBarnQueryOptions({ ident: barn.ident })),
    });
    const foreldre = [
        ...new Map(
            foreldreSøk
                .flatMap((søk) => søk.data ?? [])
                .flatMap((forelder) => (forelder.ident ? [[forelder.ident, forelder] as const] : [])),
        ).values(),
    ];
    const relasjonerSøk = useQueries({
        queries: foreldre.map((forelder) => hentPersonMotpartBarnRelasjonQueryOptions({ ident: forelder.ident })),
    });
    const relasjonerPerForelder = new Map(
        foreldre.map((forelder, index) => [
            forelder.ident,
            relasjonerSøk[index]?.data?.personensMotpartBarnRelasjon ?? [],
        ]),
    );
    const foreldreparPerBarn = manueltValgteBarn.map((_, index) =>
        [
            ...new Set(
                (foreldreSøk[index]?.data ?? []).flatMap((forelder) => (forelder.ident ? [forelder.ident] : [])),
            ),
        ].sort(),
    );
    const søskenkurver = manueltValgteBarn.flatMap((_, index) => {
        const foreldreForBarn = foreldreparPerBarn[index] ?? [];
        if (foreldreForBarn.length !== 2) return [];

        return foreldreForBarn.flatMap((ident) =>
            grupperBarnIKurver(
                (relasjonerPerForelder.get(ident) ?? []).filter((relasjon) =>
                    foreldreForBarn.includes(relasjon.motpart?.ident ?? ""),
                ),
                foreldre.find((forelder) => forelder.ident === ident),
            ),
        );
    });
    const kurverMedManuelleBarn: Barnkurv[] = [...søskenkurver];
    for (const [indeks, barn] of manueltValgteBarn.entries()) {
        const foreldreForBarn = foreldreparPerBarn[indeks] ?? [];
        if (foreldreForBarn.length !== 2) continue;
        const forelder = foreldre.find(({ ident }) => ident === foreldreForBarn[0]);
        const motpart = foreldre.find(({ ident }) => ident === foreldreForBarn[1]);
        if (!forelder || !motpart) continue;
        kurverMedManuelleBarn.push({
            id: foreldreForBarn.join("-"),
            forelder,
            motpart: {
                ident: motpart.ident,
                visningsnavn: motpart.visningsnavn,
                fødselsdato: motpart.fødselsdato ?? "",
            },
            forelderrolle: "FORELDER",
            barn: [barn],
        });
    }
    const grupperteManuelleBarn = new Set(kurverMedManuelleBarn.flatMap((kurv) => kurv.barn.map((barn) => barn.ident)));
    const synligeRegistrerte = new Set(
        manueltValgteBarn.length === 0 ? barnkurver.flatMap((kurv) => kurv.barn.map(({ ident }) => ident)) : [],
    );
    const ukjenteManuelleBarn = (beholdValgteBarn ? valgteBarn : manueltValgteBarn).filter(
        (barn) => !grupperteManuelleBarn.has(barn.ident) && !synligeRegistrerte.has(barn.ident),
    );
    if (ukjenteManuelleBarn.length > 0) {
        kurverMedManuelleBarn.push({
            id: "UKJENT",
            motpart: null,
            forelderrolle: "UKJENT",
            barn: ukjenteManuelleBarn,
        });
    }

    return {
        barnkurver: slåSammenBarnkurver(barnkurver, kurverMedManuelleBarn, manueltValgteBarn.length > 0).map(
            (kurv) => ({
                ...kurv,
                barn: kurv.barn.map((barn) => manueltBarnPerIdent.get(barn.ident) ?? barn),
            }),
        ),
        feil: [...foreldreSøk, ...relasjonerSøk].some((søk) => søk.isError),
        laster: [...foreldreSøk, ...relasjonerSøk].some((søk) => søk.isFetching),
        oppslagsfeil: relasjonerSøk.some((søk) => søk.isError && !(søk.error instanceof InnloggingsFeilError)),
        innloggingsfeil: relasjonerSøk.some((søk) => søk.error instanceof InnloggingsFeilError),
    };
}
