import { TilgangsFeilError } from "@bidrag/api";
import type { PersonDto } from "@bidrag/api/PersonApi";
import type { QueryClient } from "@tanstack/react-query";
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

export function kontrollerBarnvalg({
    form,
    queryClient,
    innloggingsfeil,
    tillegging,
    partISaken,
    låstIdent,
    erOppfostringsbidrag,
}: Parametere): string | undefined {
    const roller = form.getValues("roller");
    const barn = form.getValues("valgteBarn");
    if (innloggingsfeil.current) return new InnloggingsFeilError().message;
    if (tillegging.current) return "Barnet kontrolleres. Vent til oppslaget er ferdig.";

    const states = barn.map(({ ident }) =>
        queryClient.getQueryState<PersonDto[], Error>(hentForeldreinformasjonForBarnQueryOptions({ ident }).queryKey),
    );
    if (states.some((state) => !state || state.fetchStatus === "fetching" || state.status === "pending"))
        return "Relasjonene kontrolleres. Vent til oppslaget er ferdig.";

    const feilState = states.find((state) => state?.status === "error" && !(state.error instanceof TilgangsFeilError));
    if (feilState)
        return feilState.error instanceof InnloggingsFeilError
            ? feilState.error.message
            : "Kunne ikke kontrollere relasjonene. Prøv igjen senere.";

    const foreldre = states.flatMap((state) => (state?.status === "success" ? (state.data ?? []) : []));
    const relasjoner = foreldre.map(({ ident }) =>
        queryClient.getQueryState<unknown, Error>(hentPersonMotpartBarnRelasjonQueryOptions({ ident }).queryKey),
    );
    if (relasjoner.some((state) => state?.fetchStatus === "fetching"))
        return "Relasjonene kontrolleres. Vent til oppslaget er ferdig.";

    const relasjonsfeil = relasjoner.find((state) => state?.status === "error");
    if (relasjonsfeil)
        return relasjonsfeil.error instanceof InnloggingsFeilError
            ? relasjonsfeil.error.message
            : "Kunne ikke kontrollere relasjonene. Prøv igjen senere.";

    return !harLåstStartperson(roller, barn, partISaken, låstIdent)
        ? "Den låste startpersonen må fortsatt være med i saken."
        : !harEnSøskenflokk(
                barn,
                states.map((state) =>
                    state?.status === "success" ? (state.data?.map(({ ident }) => ident) ?? []) : [],
                ),
            )
          ? "Velg barn fra bare én registrert søskenflokk."
          : !erOppfostringsbidrag && roller.some((rolle) => rolle.erKjent === false) && barn.length > 1
            ? "Du kan bare velge ett barn når en forelder er ukjent."
            : undefined;
}
