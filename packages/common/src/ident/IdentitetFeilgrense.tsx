import { Alert, BodyShort, Button, VStack } from "@navikt/ds-react";
import { useQueryErrorResetBoundary } from "@tanstack/react-query";
import { Component, type ReactNode } from "react";
import { KanoniskPersonidentitetError } from "./KanoniskPersonidentitet";

type Props = {
    children?: ReactNode;
    /** Nullstiller grensen når verdien endres, for eksempel saksnummeret når brukeren går til en annen sak. */
    nullstillNår?: unknown;
};
type InnholdProps = Props & { nullstillSpørringer: () => void };
type State = { feil: Error | null };

/**
 * Viser en advarsel i stedet for innholdet når identene til en person ikke kan hentes, for eksempel når bidrag-person
 * ikke svarer. Da feiler bare denne delen av skjermbildet, ikke hele siden. Andre feil sendes videre til neste ErrorBoundary.
 *
 * Legg grensen utenfor komponenten som henter identene, siden henting med Suspense kaster feilen under rendring.
 * «Prøv igjen» og en ny verdi i [nullstillNår] nullstiller feilen i React Query, slik at identene hentes på nytt.
 */
export function IdentitetFeilgrense({ children, nullstillNår }: Props) {
    const { reset } = useQueryErrorResetBoundary();
    return (
        <IdentitetFeilgrenseInnhold nullstillNår={nullstillNår} nullstillSpørringer={reset}>
            {children}
        </IdentitetFeilgrenseInnhold>
    );
}

export class IdentitetFeilgrenseInnhold extends Component<InnholdProps, State> {
    override state: State = { feil: null };

    static getDerivedStateFromError(feil: Error): State {
        return { feil };
    }

    override componentDidUpdate(forrige: InnholdProps): void {
        if (this.state.feil && !Object.is(forrige.nullstillNår, this.props.nullstillNår)) this.prøvIgjen();
    }

    prøvIgjen = (): void => {
        this.props.nullstillSpørringer();
        this.setState({ feil: null });
    };

    override render(): ReactNode {
        const { feil } = this.state;
        if (!feil) return this.props.children;
        if (!(feil instanceof KanoniskPersonidentitetError)) throw feil;
        return (
            <Alert variant="warning" size="small">
                <VStack gap="space-8" align="start">
                    <BodyShort size="small">{feil.message}</BodyShort>
                    <Button size="xsmall" variant="secondary" onClick={this.prøvIgjen}>
                        Prøv igjen
                    </Button>
                </VStack>
            </Alert>
        );
    }
}
