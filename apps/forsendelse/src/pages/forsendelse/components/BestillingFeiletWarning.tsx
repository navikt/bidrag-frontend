import { BodyShort, LocalAlert } from "@navikt/ds-react";
import type { IDokument } from "../../../types/Dokument";

export default function BestillingFeiletWarning({dokumenter}: {
    dokumenter: IDokument[];
    isAdmin?: boolean;
}) {
    const blokkertAvBbm = dokumenter.filter((dokument) => dokument.bestillingHindretAv === "BBM_BESTILLING_DEAKTIVERT");

    if (blokkertAvBbm.length === 0) return null;

    return (
        <LocalAlert status="warning" size="small" as="div">
            <LocalAlert.Header>
                <LocalAlert.Title as="h4">Bestilling gjennom gammel løsning er skrudd av</LocalAlert.Title>
            </LocalAlert.Header>
            <LocalAlert.Content>
                <BodyShort size={"small"}>
                    Kunne ikke bestille dokumenter med status "Bestilling stoppet" fordi de er fattet gjennom gammel
                    løsning. Bestilling gjennom gammel løsning er skrudd av.
                </BodyShort>
            </LocalAlert.Content>
        </LocalAlert>
    );
}
