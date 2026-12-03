import { TilgangsFeilError } from "@bidrag/api";
import { useQueries } from "@tanstack/react-query";
import { useFormContext } from "react-hook-form";
import {
    hentForeldreinformasjonForBarnQueryOptions,
    InnloggingsFeilError,
    useHentPersonMotpartBarnRelasjon,
} from "../../../api/person.api";
import { grupperBarnIKurver } from "../../barn/barnkurver";
import { useBarnkurverMedSøsken } from "../../barn/useBarnkurverMedSøsken";
import type { FarskapsSkjemaSchemaData } from "../../skjema/opprett-sak-schema";
import { rolleSomPart } from "../barnebidrag/barnebidrag-roller";
import { useBarnebidragValg } from "../barnebidrag/barnvalg/useBarnebidragValg";
import { useBarnebidragRelasjonsregler } from "../barnebidrag/useBarnebidragRelasjoner";

export function useOppfostringsbidragKontroll() {
    const form = useFormContext<FarskapsSkjemaSchemaData>();
    const barn = form.watch("valgteBarn");
    const bp = rolleSomPart(form.watch("roller"), "BP");
    const foreldre = useQueries({
        queries: barn.map(({ ident }) => hentForeldreinformasjonForBarnQueryOptions({ ident })),
    });
    const foreldreTilBarn = barn.map((barn, indeks) => ({
        barn,
        foreldre: foreldre[indeks]?.isError ? [] : foreldre[indeks]?.data,
    }));
    const familie = useHentPersonMotpartBarnRelasjon(bp.ident ? { ident: bp.ident } : null);
    const kurver = grupperBarnIKurver(familie.data?.personensMotpartBarnRelasjon ?? [], {
        ident: bp.ident,
        visningsnavn: bp.navn,
    });
    const søsken = useBarnkurverMedSøsken(kurver, barn, true);
    const lasterForeldre = foreldre.some((query) => query.isFetching);
    const valg = useBarnebidragValg(form, foreldreTilBarn, lasterForeldre, søsken.barnkurver, "Oppfostringsbidrag");
    const skjultForelder = barn.filter((_, indeks) => foreldre[indeks]?.error instanceof TilgangsFeilError);
    const innloggingsfeil = barn
        .filter((_, indeks) => foreldre[indeks]?.error instanceof InnloggingsFeilError)
        .map(({ ident }) => ident);
    const oppslagsfeil = barn
        .filter(
            (_, indeks) =>
                foreldre[indeks]?.isError &&
                !(foreldre[indeks]?.error instanceof TilgangsFeilError) &&
                !(foreldre[indeks]?.error instanceof InnloggingsFeilError),
        )
        .map(({ ident }) => ident);
    const familieInnlogging = !!bp.ident && familie.error instanceof InnloggingsFeilError;
    const familieOppslagsfeil = !!bp.ident && familie.isError && !familieInnlogging;
    const feilIdenter = barn.length > 0 ? barn.map(({ ident }) => ident) : ["familieoppslag"];
    const kontroll = useBarnebidragRelasjonsregler({
        foreldreTilBarn,
        bidragspliktig: bp,
        bidragsmottaker: { ident: "", navn: "", erKjent: false },
        barnMedSkjultForelder: skjultForelder,
        barnMedOppslagsfeil: søsken.oppslagsfeil || familieOppslagsfeil ? feilIdenter : oppslagsfeil,
        barnMedInnloggingsfeil: søsken.innloggingsfeil || familieInnlogging ? feilIdenter : innloggingsfeil,
    });
    return {
        ...kontroll,
        valg,
        skjultForelder,
        lasterRelasjoner: lasterForeldre || søsken.laster || valg.leggerTil || (!!bp.ident && familie.isFetching),
        kanFortsette: () => {
            const bekreftet = kontroll.relasjonsregler.kanFortsette();
            return valg.kontrollerValg() && bekreftet;
        },
    };
}
