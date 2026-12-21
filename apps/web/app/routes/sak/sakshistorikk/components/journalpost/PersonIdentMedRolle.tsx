import type { AktorDto } from "@bidrag/api/BidragDokumentApi";
import type { RolleDto } from "@bidrag/api/SakApi";
import { erSammePerson, PersonNavnIdent, useKanoniskPersonidentitet } from "@bidrag/common";
import { HStack } from "@navikt/ds-react";

interface Props {
    gjelderAktor?: AktorDto | null;
    sakRoller: RolleDto[];
}

export default function PersonIdentMedRolle({ gjelderAktor, sakRoller }: Props) {
    // Rollen i saken kan være lagret på en annen ident til personen enn journalposten.
    const identitet = useKanoniskPersonidentitet(gjelderAktor?.ident);
    if (!gjelderAktor) return null;
    const rolle = sakRoller.find((r) => erSammePerson(identitet, r.fodselsnummer));

    return (
        <HStack gap="space-2" align="center" wrap={false}>
            {rolle?.type}
            <PersonNavnIdent variant="ident" ident={gjelderAktor.ident} />
        </HStack>
    );
}
