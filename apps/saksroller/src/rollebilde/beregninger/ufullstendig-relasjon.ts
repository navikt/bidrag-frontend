import type { ForelderBarnRelasjonDto } from "@bidrag/api/PersonApi";
import { eksaktSammePerson, type SammePerson } from "../../felles/person/useSammePerson.ts";

export function registrerteForeldre(relasjon: ForelderBarnRelasjonDto): (string | null | undefined)[] {
    return relasjon.forelderBarnRelasjon
        .filter((i) => i.minRolleForPerson === "BARN")
        .map((i) => i.relatertPersonsIdent);
}

/**
 * Sann når barnet ikke har registrert både bidragsmottaker og bidragspliktig som foreldre.
 * `sammePerson` finner forelderen også når saken har en tidligere ident for forelderen.
 */
export function harUfullstendigRelasjon(
    relasjon: ForelderBarnRelasjonDto,
    bidragsmottaker: string,
    bidragspliktig: string,
    sammePerson: SammePerson = eksaktSammePerson,
): boolean {
    const foreldre = registrerteForeldre(relasjon);
    const erForelder = (ident: string) => foreldre.some((forelder) => sammePerson(ident, forelder));
    return foreldre.length < 2 || !erForelder(bidragsmottaker) || !erForelder(bidragspliktig);
}
