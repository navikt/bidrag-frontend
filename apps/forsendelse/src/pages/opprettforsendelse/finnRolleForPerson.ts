import { erSammePerson, type KanoniskPersonidentitet } from "@bidrag/common";

/** Rollen i saken til personen i [identitet], også når rollen er lagret på en annen ident til personen. */
export function finnRolleForPerson<T extends { ident?: string | null }>(
    roller: T[],
    identitet: KanoniskPersonidentitet | null | undefined,
): T | undefined {
    return roller.find((rolle) => erSammePerson(identitet, rolle.ident));
}
