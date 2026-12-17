import { LocalAlert } from "@navikt/ds-react";

export default function BMUtenBarnAlert() {
    return (
        <LocalAlert status="warning" size="small" as="div" role="status">
            <LocalAlert.Header>
                <LocalAlert.Title as="div">
                    Du er i ferd med å opprette en sak uten barn. Barn kan legges til senere.
                </LocalAlert.Title>
            </LocalAlert.Header>
        </LocalAlert>
    );
}
