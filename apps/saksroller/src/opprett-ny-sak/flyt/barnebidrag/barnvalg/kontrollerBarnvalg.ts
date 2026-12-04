import { TilgangsFeilError } from "@bidrag/api";
import type { PersonDto } from "@bidrag/api/PersonApi";
import type { QueryClient, QueryState } from "@tanstack/react-query";
import type { MutableRefObject } from "react";
import type { UseFormReturn } from "react-hook-form";
import {
    hentForeldreinformasjonForBarnQueryOptions,
    hentPersonMotpartBarnRelasjonQueryOptions,
    InnloggingsFeilError,
} from "../../../../api/person.api";
import type { BarnebidragSkjemaData, PartISaken } from "../../../skjema/opprett-sak-schema";
import { harEnSøskenflokk, harLåstStartperson } from "../barnebidrag-valg";

type Parametere = {
    form: UseFormReturn<BarnebidragSkjemaData>;
    queryClient: QueryClient;
    innloggingsfeil: MutableRefObject<boolean>;
    tillegging: MutableRefObject<symbol | null>;
    partISaken: PartISaken | undefined;
    låstIdent: string | null;
    erOppfostringsbidrag: boolean;
};

const VENTER_PÅ_RELASJONER = "Relasjonene kontrolleres. Vent til oppslaget er ferdig.";

type Oppslagsstatus = QueryState<unknown, Error> | undefined;

type Foreldreoppslag = QueryState<PersonDto[], Error> | undefined;

export function kontrollerBarnvalg(parametere: Parametere): string | undefined {
    const { form, queryClient, innloggingsfeil, tillegging } = parametere;
    if (innloggingsfeil.current) return new InnloggingsFeilError().message;
    if (tillegging.current) return "Barnet kontrolleres. Vent til oppslaget er ferdig.";

    const states = form
        .getValues("valgteBarn")
        .map(({ ident }) =>
            queryClient.getQueryState<PersonDto[], Error>(
                hentForeldreinformasjonForBarnQueryOptions({ ident }).queryKey,
            ),
        );
    const foreldrefeil = kontrollerForeldreoppslag(states);
    if (foreldrefeil) return foreldrefeil;

    const relasjoner = states
        .flatMap((state) => (state?.status === "success" ? (state.data ?? []) : []))
        .map(({ ident }) =>
            queryClient.getQueryState<unknown, Error>(hentPersonMotpartBarnRelasjonQueryOptions({ ident }).queryKey),
        );
    return kontrollerRelasjonsoppslag(relasjoner) ?? kontrollerValgregler(parametere, states);
}

function kontrollerForeldreoppslag(states: Foreldreoppslag[]): string | undefined {
    if (states.some((state) => !state || state.fetchStatus === "fetching" || state.status === "pending"))
        return VENTER_PÅ_RELASJONER;
    return feilmeldingForOppslag(
        states.find((state) => state?.status === "error" && !(state.error instanceof TilgangsFeilError)),
    );
}

function feilmeldingForOppslag(state: Oppslagsstatus): string | undefined {
    if (!state) return undefined;
    return state.error instanceof InnloggingsFeilError
        ? state.error.message
        : "Kunne ikke kontrollere relasjonene. Prøv igjen senere.";
}

function kontrollerRelasjonsoppslag(relasjoner: Oppslagsstatus[]): string | undefined {
    if (relasjoner.some((state) => state?.fetchStatus === "fetching")) return VENTER_PÅ_RELASJONER;
    return feilmeldingForOppslag(relasjoner.find((state) => state?.status === "error"));
}

function kontrollerValgregler(
    { form, partISaken, låstIdent, erOppfostringsbidrag }: Parametere,
    states: Foreldreoppslag[],
): string | undefined {
    const roller = form.getValues("roller");
    const barn = form.getValues("valgteBarn");
    if (!harLåstStartperson(roller, barn, partISaken, låstIdent))
        return "Den låste startpersonen må fortsatt være med i saken.";
    const søskenflokker = states.map((state) =>
        state?.status === "success" ? (state.data?.map(({ ident }) => ident) ?? []) : [],
    );
    if (!harEnSøskenflokk(barn, søskenflokker)) return "Velg barn fra bare én registrert søskenflokk.";
    const harUkjentForelder = roller.some((rolle) => rolle.erKjent === false);
    if (!erOppfostringsbidrag && harUkjentForelder && barn.length > 1)
        return "Du kan bare velge ett barn når en forelder er ukjent.";
    return undefined;
}
