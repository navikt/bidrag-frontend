import type { MotpartBarnRelasjon, PersonDto } from "@bidrag/api/PersonApi";
import { erUnderMaksAlder } from "../../felles/barn/barn-regler.ts";
import { eksaktSammePerson, type SammePerson } from "../../felles/person/useSammePerson.ts";

type MotpartBarnRelasjonDto = { personensMotpartBarnRelasjon?: MotpartBarnRelasjon[] };

export function beregnSakForslag({
    motpartRelasjon,
    barnListe,
    barnIdenter,
    ukjentForelder,
    andreForelderIdent,
    sammePerson = eksaktSammePerson,
}: {
    motpartRelasjon: MotpartBarnRelasjonDto;
    barnListe: { fodselsnummer?: string }[];
    barnIdenter: (string | undefined)[];
    ukjentForelder: boolean;
    andreForelderIdent: string | undefined;
    /** Finner barna og den andre forelderen i saken også når saken har en tidligere ident for dem. */
    sammePerson?: SammePerson;
}): { muligeAndreForeldre: PersonDto[]; muligeBarnPerMotpart: Map<string, PersonDto[]> } {
    const relasjoner = motpartRelasjon.personensMotpartBarnRelasjon ?? [];
    const barnMap = new Map<string, PersonDto[]>();
    const muligeAndreForeldre: PersonDto[] = [];
    const erBarnISaken = (ident: string) => barnIdenter.some((barnIdent) => sammePerson(barnIdent, ident));
    const leggTil = (relasjonerSomSkalLeggesTil: MotpartBarnRelasjon[], filtrerBortBarnISaken: boolean) =>
        relasjonerSomSkalLeggesTil.forEach((rel) => {
            if (rel.motpart) {
                muligeAndreForeldre.push(rel.motpart);
                barnMap.set(
                    rel.motpart.ident,
                    filtrerBortBarnISaken ? rel.fellesBarn.filter((barn) => !erBarnISaken(barn.ident)) : rel.fellesBarn,
                );
            }
        });

    if (ukjentForelder) {
        leggTil(
            barnListe.length === 0
                ? relasjoner
                : relasjoner.filter((rel) => rel.fellesBarn.some((barn) => erBarnISaken(barn.ident))),
            barnListe.length > 0,
        );
    } else if (andreForelderIdent && barnListe.length > 0) {
        const relasjon = relasjoner.find((rel) => sammePerson(andreForelderIdent, rel.motpart?.ident));
        if (relasjon)
            barnMap.set(
                andreForelderIdent,
                relasjon.fellesBarn.filter((barn) => !erBarnISaken(barn.ident)),
            );
    }

    const muligeBarnPerMotpart = new Map(
        Array.from(barnMap.entries())
            .map(([ident, barn]): [string, PersonDto[]] => [ident, barn.filter(erUnderMaksAlder)])
            .filter(([, barn]) => barn.length > 0),
    );
    return { muligeAndreForeldre, muligeBarnPerMotpart };
}
