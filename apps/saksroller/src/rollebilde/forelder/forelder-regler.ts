import type { PersonDto } from "@bidrag/api/PersonApi";
import { eksaktSammePerson, type SammePerson } from "../../felles/person/useSammePerson";
import { erSammeForelder } from "../../felles/saksregler";
import type { Rolle } from "../../felles/sakvisning-schema";

type RolleIdent = { type: string; fodselsnummer?: string | null };

export function erNyForeldrerolle(
    roller: RolleIdent[],
    type: "BP" | "BM",
    ident: string,
    sammePerson: SammePerson = eksaktSammePerson,
): boolean {
    return !!ident && !roller.some((rolle) => rolle.type === type && sammePerson(rolle.fodselsnummer, ident));
}

export function fjernForeldrerolle<T extends RolleIdent>(
    roller: T[],
    type: "BP" | "BM",
    ident: string | undefined,
): T[] {
    return roller.filter((rolle) => rolle.type !== type || rolle.fodselsnummer !== ident);
}

export function finnDuplikatForelderFeil(roller: Rolle[], rolleType: "BP" | "BM", person: PersonDto): string | null {
    const denAndreForelderenType = rolleType === "BM" ? "BP" : "BM";
    const denAndreForelderen = roller.find((rolle) => rolle.type === denAndreForelderenType);
    return finnFeilHvisDenAndreForelderen(person, rolleType, denAndreForelderen?.fodselsnummer);
}

/** Feilmelding når personen allerede er valgt som den andre forelderen, ellers `null`. */
export function finnFeilHvisDenAndreForelderen(
    person: PersonDto,
    rolleType: "BP" | "BM",
    denAndreForelderensIdent: string | undefined,
): string | null {
    if (!erSammeForelder(person.ident, denAndreForelderensIdent)) {
        return null;
    }

    const personInfo = person.visningsnavn
        ? `${person.visningsnavn} (${person.ident})`
        : person.ident
          ? `Denne personen (${person.ident})`
          : "Denne personen";
    const denAndreForelderenRolle = rolleType === "BM" ? "bidragspliktig" : "bidragsmottaker";

    return `${personInfo} er allerede registrert som ${denAndreForelderenRolle} og kan ikke legges til på nytt.`;
}
