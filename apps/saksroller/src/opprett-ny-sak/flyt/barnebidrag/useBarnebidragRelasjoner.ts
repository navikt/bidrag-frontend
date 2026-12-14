import type { PersonDto } from "@bidrag/api/PersonApi";
import { useRelasjonsregler } from "../../../felles/relasjon/useRelasjonsregler";
import type { ForelderPart } from "../../skjema/opprett-sak-schema";
import { barnMedAnnenForelder, barnMedUfullstendigRelasjon, type ForeldreTilBarn } from "./barnebidrag-forelderforslag";

type Barn = ForeldreTilBarn["barn"];

export function finnTilgjengeligeForeldre(kandidater: PersonDto[], valgte: ForelderPart[]): PersonDto[] {
    const valgteSomPersoner = valgte.flatMap((part): PersonDto[] =>
        part.erKjent && part.ident && part.navn
            ? [{ ident: part.ident, visningsnavn: part.navn, diskresjonskode: part.diskresjonskode }]
            : [],
    );
    return [...kandidater, ...valgteSomPersoner].filter(
        (person, index, alle) => alle.findIndex((annen) => annen.ident === person.ident) === index,
    );
}

export function useBarnebidragRelasjonsregler({
    foreldreTilBarn,
    bidragspliktig,
    bidragsmottaker,
    barnMedSkjultForelder,
    barnMedOppslagsfeil,
    barnMedInnloggingsfeil = [],
}: {
    foreldreTilBarn: ForeldreTilBarn[];
    bidragspliktig: ForelderPart;
    bidragsmottaker: ForelderPart;
    barnMedSkjultForelder: Barn[];
    barnMedOppslagsfeil: string[];
    barnMedInnloggingsfeil?: string[];
}) {
    const foreldreTilBarnUtenFeil = foreldreTilBarn.filter(
        ({ barn }) => !barnMedOppslagsfeil.includes(barn.ident) && !barnMedInnloggingsfeil.includes(barn.ident),
    );
    const annenForelder = barnMedAnnenForelder(foreldreTilBarnUtenFeil, [bidragspliktig.ident, bidragsmottaker.ident]);
    const ufullstendigRelasjon = (
        barnMedUfullstendigRelasjon(foreldreTilBarnUtenFeil, bidragspliktig.ident, bidragsmottaker.ident) ?? []
    ).filter(
        (barn) =>
            !annenForelder.some((annet) => annet.ident === barn.ident) &&
            !barnMedSkjultForelder.some((skjult) => skjult.ident === barn.ident),
    );
    const relasjonsregler = useRelasjonsregler({
        ufullstendige: ufullstendigRelasjon.map((barn) => barn.ident),
        annenForelder: annenForelder.map((barn) => barn.ident),
        oppslagsfeil: barnMedOppslagsfeil,
        innloggingsfeil: barnMedInnloggingsfeil,
        foreldre: [bidragspliktig.ident, bidragsmottaker.ident],
        skjultForelder: barnMedSkjultForelder.map((barn) => barn.ident),
    });

    return { relasjonsregler, ufullstendigRelasjon, annenForelder };
}
