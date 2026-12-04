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
import type { BarnMedAlder, FarskapsSkjemaSchemaData, ForelderPart } from "../../skjema/opprett-sak-schema";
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
    const { søsken, familie } = useSøskenTilBidragspliktig(bp, barn);
    const lasterForeldre = foreldre.some((query) => query.isFetching);
    const valg = useBarnebidragValg(form, foreldreTilBarn, lasterForeldre, søsken.barnkurver, "Oppfostringsbidrag");
    const { skjultForelder, innloggingsfeil, oppslagsfeil } = klassifiserForeldreoppslag(barn, foreldre);
    const feilIdenter = barn.length > 0 ? barn.map(({ ident }) => ident) : ["familieoppslag"];
    const kontroll = useBarnebidragRelasjonsregler({
        foreldreTilBarn,
        bidragspliktig: bp,
        bidragsmottaker: { ident: "", navn: "", erKjent: false },
        barnMedSkjultForelder: skjultForelder,
        barnMedOppslagsfeil: familie.oppslagsfeil ? feilIdenter : oppslagsfeil,
        barnMedInnloggingsfeil: familie.innloggingsfeil ? feilIdenter : innloggingsfeil,
    });
    return {
        ...kontroll,
        valg,
        skjultForelder,
        lasterRelasjoner: lasterForeldre || familie.laster || valg.leggerTil,
        kanFortsette: () => {
            const bekreftet = kontroll.relasjonsregler.kanFortsette();
            return valg.kontrollerValg() && bekreftet;
        },
    };
}

function useSøskenTilBidragspliktig(bp: ForelderPart, barn: BarnMedAlder[]) {
    const familie = useHentPersonMotpartBarnRelasjon(bp.ident ? { ident: bp.ident } : null);
    const kurver = grupperBarnIKurver(familie.data?.personensMotpartBarnRelasjon ?? [], {
        ident: bp.ident,
        visningsnavn: bp.navn,
    });
    const søsken = useBarnkurverMedSøsken(kurver, barn, true);
    const harBp = !!bp.ident;
    const familieInnlogging = harBp && familie.error instanceof InnloggingsFeilError;
    const familieOppslagsfeil = harBp && familie.isError && !familieInnlogging;
    return {
        søsken,
        familie: {
            innloggingsfeil: søsken.innloggingsfeil || familieInnlogging,
            oppslagsfeil: søsken.oppslagsfeil || familieOppslagsfeil,
            laster: søsken.laster || (harBp && familie.isFetching),
        },
    };
}

type Foreldreoppslag = { isError: boolean; error: Error | null } | undefined;

function klassifiserForeldreoppslag<B extends { ident: string }>(barn: B[], foreldre: Foreldreoppslag[]) {
    const identerDer = (erFeil: (oppslag: Foreldreoppslag) => boolean) =>
        barn.filter((_, indeks) => erFeil(foreldre[indeks])).map(({ ident }) => ident);
    return {
        skjultForelder: barn.filter((_, indeks) => foreldre[indeks]?.error instanceof TilgangsFeilError),
        innloggingsfeil: identerDer((oppslag) => oppslag?.error instanceof InnloggingsFeilError),
        oppslagsfeil: identerDer(erOppslagsfeil),
    };
}

function erOppslagsfeil(oppslag: Foreldreoppslag): boolean {
    return (
        !!oppslag?.isError &&
        !(oppslag.error instanceof TilgangsFeilError) &&
        !(oppslag.error instanceof InnloggingsFeilError)
    );
}
