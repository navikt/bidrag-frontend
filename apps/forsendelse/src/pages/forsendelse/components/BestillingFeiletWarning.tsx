import { BodyShort, List, LocalAlert } from "@navikt/ds-react";
import type { IDokument } from "../../../types/Dokument";

export default function BestillingFeiletWarning({
    dokumenter,
    isAdmin = false,
}: {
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
                    Kunne ikke bestille dokumenter med status "Bestilling stoppet" fordi de er fattet gjennom gammel løsning. Bestilling
                    gjennom gammel løsning er skrudd av.
                </BodyShort>
                {isAdmin && <List size={"small"}>
                    {blokkertAvBbm.map((dokument) => (
                        <List.Item key={dokument.dokumentreferanse}>
                            {dokument.tittel}
                            {dokument.bestillingsløsning && (
                                <span className="ml-2 text-ax-text-neutral-subtle">
                                    ({dokument.bestillingsløsning !== "BBM" ? "Ny løsning" : "BBM"})
                                </span>
                            )}
                        </List.Item>
                    ))}
                </List>}
            </LocalAlert.Content>
        </LocalAlert>
    );
}
