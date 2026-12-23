import { LocalAlert } from "@navikt/ds-react";

export default function KanIkkeOppretteSakAlert() {
    return (
        <LocalAlert status="error" size="small" as="div">
            <LocalAlert.Header>
                <LocalAlert.Title>Mangler tilgang til å opprette sak</LocalAlert.Title>
            </LocalAlert.Header>
            <LocalAlert.Content>
                Du har ikke tilgang til å opprette sak uten bidragsmottaker. Vennligst registrer bidragsmottaker eller
                kontakt support for å få tilgang.
            </LocalAlert.Content>
        </LocalAlert>
    );
}
