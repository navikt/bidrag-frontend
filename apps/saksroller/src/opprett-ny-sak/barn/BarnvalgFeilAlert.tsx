import { LocalAlert } from "@navikt/ds-react";
import { InnloggingsFeilError } from "../../api/innloggingsfeil";

type Props = {
    melding?: string;
    harInnloggingsfeil: boolean;
};

export default function BarnvalgFeilAlert({ melding, harInnloggingsfeil }: Props) {
    if (!melding) return null;

    let tittel = "Kontroller barn";
    if (melding === new InnloggingsFeilError().message) {
        if (harInnloggingsfeil) return null;
        tittel = "Innloggingen er ikke gyldig";
    }

    return (
        <LocalAlert status="error" size="small" as="div">
            <LocalAlert.Header>
                <LocalAlert.Title>{tittel}</LocalAlert.Title>
            </LocalAlert.Header>
            <LocalAlert.Content>{melding}</LocalAlert.Content>
        </LocalAlert>
    );
}
