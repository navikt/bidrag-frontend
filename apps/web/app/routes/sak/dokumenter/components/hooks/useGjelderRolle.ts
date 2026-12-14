import type { RolleDto } from "@bidrag/api/SakApi";
import { erSammePerson, kanoniskPersonidentitetQuery } from "@bidrag/common";
import { useQuery } from "@tanstack/react-query";

function hentIdentFraRolle(rolle: RolleDto): string | undefined {
    if ("fodselsnummer" in rolle && typeof rolle.fodselsnummer === "string") return rolle.fodselsnummer;
    if ("aktorId" in rolle && typeof rolle.aktorId === "string") return rolle.aktorId;
    if ("ident" in rolle && typeof rolle.ident === "string") return rolle.ident;
    return undefined;
}

/**
 * Rollen i saken til personen som journalposten gjelder. Rollen kan være lagret på en annen ident til personen enn
 * journalposten. Identene hentes bare når ingen rolle har nøyaktig samme ident, så en sak med mange journalposter
 * gjør få oppslag. Feiler oppslaget, vises journalposten uten rolle, slik at resten av dokumenttreet fortsatt vises.
 */
export function useGjelderRolle(gjelderIdent: string | undefined, sakRoller: RolleDto[]): RolleDto | undefined {
    const eksaktRolle = gjelderIdent ? sakRoller.find((rolle) => hentIdentFraRolle(rolle) === gjelderIdent) : undefined;
    const { data: identitet } = useQuery({
        ...kanoniskPersonidentitetQuery(gjelderIdent),
        enabled: !eksaktRolle && !!gjelderIdent,
        throwOnError: false,
    });
    return eksaktRolle ?? sakRoller.find((rolle) => erSammePerson(identitet, hentIdentFraRolle(rolle)));
}
