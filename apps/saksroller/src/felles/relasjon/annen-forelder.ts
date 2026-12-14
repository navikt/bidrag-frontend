import { eksaktSammePerson, type SammePerson } from "../person/useSammePerson";

/**
 * Sann når Folkeregisteret har en annen forelder til barnet enn valgt BP eller BM:
 * registrerte og valgte foreldre er til sammen flere enn to personer.
 * Én registrert forelder og ukjent motpart er ufullstendig relasjon, ikke annen forelder.
 * `sammePerson` teller en tidligere og en gjeldende ident for samme forelder som én person.
 */
export function harAnnenRegistrertForelder(
    registrerteForeldre: (string | null | undefined)[],
    valgteForeldre: (string | null | undefined)[],
    sammePerson: SammePerson = eksaktSammePerson,
): boolean {
    const personer: string[] = [];
    for (const ident of [...registrerteForeldre, ...valgteForeldre]) {
        if (ident && !personer.some((person) => sammePerson(person, ident) || sammePerson(ident, person))) {
            personer.push(ident);
        }
    }
    return personer.length > 2;
}
