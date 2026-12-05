import { Alert } from "@navikt/ds-react";
import { Component, type ReactNode } from "react";
import { KanoniskPersonidentitetError } from "./KanoniskPersonidentitet";

type Props = { children?: ReactNode };
type State = { feil: Error | null };

/**
 * Viser en advarsel i stedet for innholdet når identene til en person ikke kan hentes, for eksempel når bidrag-person
 * ikke svarer. Da feiler bare denne delen av skjermbildet, ikke hele siden. Andre feil sendes videre til neste ErrorBoundary.
 *
 * Legg grensen utenfor komponenten som henter identene, siden henting med Suspense kaster feilen under rendring.
 */
export class IdentitetFeilgrense extends Component<Props, State> {
    override state: State = { feil: null };

    static getDerivedStateFromError(feil: Error): State {
        return { feil };
    }

    override render(): ReactNode {
        const { feil } = this.state;
        if (!feil) return this.props.children;
        if (!(feil instanceof KanoniskPersonidentitetError)) throw feil;
        return (
            <Alert variant="warning" size="small">
                {feil.message}
            </Alert>
        );
    }
}
