import { TilgangsFeilError } from "@bidrag/api";
import { LocalAlert, VStack } from "@navikt/ds-react";
import axios, { type AxiosError } from "axios";
import { type MouseEvent, type RefObject, useEffect, useEffectEvent, useRef } from "react";
import { useFormContext } from "react-hook-form";
import { useNavigate } from "react-router";
import { gåTilBisys } from "../../felles/bisys-lenker";
import { useInnsendingsvisning } from "../skjema/Innsendingsvisning";
import { useOpprettSakStart } from "../skjema/OpprettSakStartContext";
import { useNyOpprettSakModal } from "../start/opprettSakModalContext";
import OpprettSakSideknapper, { type Redirectmål } from "./OpprettSakSideknapper";

type Props = {
    blocked?: boolean;
    isLoading?: boolean;
    error?: AxiosError<string> | TilgangsFeilError | null;
    saksnummer?: string | null;
    venterPåOppslag?: boolean;
};

export function feilmeldingTekst(error: Error | null | undefined) {
    if (error instanceof TilgangsFeilError) return error.message;
    if (axios.isAxiosError<string>(error) && typeof error.response?.data === "string") {
        return error.response.data;
    }
    return "Kunne ikke opprette sak";
}

function useRedirectEtterOpprettelse(saksnummer: string | null | undefined, redirectmål: RefObject<Redirectmål>) {
    const navigate = useNavigate();
    const { onOpprettet } = useOpprettSakStart();
    const gåVidere = useEffectEvent((saksnummer: string) => {
        if (onOpprettet) {
            onOpprettet(saksnummer);
        } else if (redirectmål.current === "sak") {
            gåTilBisys("sak", saksnummer);
        } else if (redirectmål.current === "soknad") {
            gåTilBisys("soknad", saksnummer);
        } else {
            void navigate(`/sak/${encodeURIComponent(saksnummer)}/saksroller`, { replace: true });
        }
    });

    useEffect(() => {
        if (saksnummer) gåVidere(saksnummer);
    }, [saksnummer]);
}

function useSubmitHandling({ blocked = false, isLoading = false, saksnummer }: Props) {
    const afterSubmitRedirect = useRef<Redirectmål>(null);
    const form = useFormContext();
    const { onAvbryt, onOpprettet } = useOpprettSakStart();
    const modal = useNyOpprettSakModal();
    const { visForsøk } = useInnsendingsvisning();

    useRedirectEtterOpprettelse(saksnummer, afterSubmitRedirect);

    const velgHandling = (event: MouseEvent<HTMLButtonElement>, handling: Redirectmål) => {
        if (isLoading || saksnummer) {
            event.preventDefault();
            return;
        }
        if (blocked) {
            visForsøk();
            event.preventDefault();
            void form.trigger();
            return;
        }
        visForsøk();
        afterSubmitRedirect.current = handling;
    };

    useModalSubmit(modal?.setSubmit, isLoading, saksnummer, velgHandling);

    return { afterSubmitRedirect, velgHandling, onAvbryt, onOpprettet, modal };
}

function useModalSubmit(
    setSubmit: NonNullable<ReturnType<typeof useNyOpprettSakModal>>["setSubmit"] | undefined,
    isLoading: boolean,
    saksnummer: Props["saksnummer"],
    velgHandling: (event: MouseEvent<HTMLButtonElement>, handling: Redirectmål) => void,
) {
    const velgHandlingRef = useRef(velgHandling);
    velgHandlingRef.current = velgHandling;
    useEffect(() => {
        if (!setSubmit) return;
        if (saksnummer) {
            setSubmit(null);
            return;
        }
        setSubmit({ isLoading, onClick: (event) => velgHandlingRef.current(event, null) });
        return () => setSubmit(null);
    }, [setSubmit, isLoading, saksnummer]);
}

export default function SubmitButtons({
    blocked = false,
    isLoading = false,
    error,
    saksnummer,
    venterPåOppslag,
}: Props) {
    const errorRef = useRef<HTMLDivElement>(null);
    const { visOppsummering, forsøksnummer } = useInnsendingsvisning();
    const { afterSubmitRedirect, velgHandling, onAvbryt, onOpprettet, modal } = useSubmitHandling({
        blocked,
        isLoading,
        saksnummer,
    });

    useEffect(
        function visInnsendingsfeil() {
            if (visOppsummering && errorRef.current) {
                errorRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
                errorRef.current.focus();
            }
        },
        [visOppsummering, forsøksnummer],
    );

    return (
        <VStack gap="space-8">
            {error && (
                <LocalAlert status="error" size="small" as="div">
                    <LocalAlert.Header>
                        <LocalAlert.Title>Feil ved oppretting</LocalAlert.Title>
                    </LocalAlert.Header>
                    <LocalAlert.Content>{feilmeldingTekst(error)}</LocalAlert.Content>
                </LocalAlert>
            )}
            {visOppsummering && (
                <LocalAlert
                    status="error"
                    size="small"
                    as="div"
                    ref={errorRef}
                    tabIndex={-1}
                    data-testid="innsendingsfeil"
                >
                    <LocalAlert.Header>
                        <LocalAlert.Title>
                            {venterPåOppslag
                                ? "Saken kan ikke opprettes ennå. Vent til oppslagene er ferdige."
                                : "Saken kan ikke opprettes. Se feilene over."}
                        </LocalAlert.Title>
                    </LocalAlert.Header>
                </LocalAlert>
            )}
            {saksnummer ? (
                <LocalAlert status="success" size="small" as="div" role="status">
                    <LocalAlert.Header>
                        <LocalAlert.Title>
                            {!onOpprettet && afterSubmitRedirect.current !== null
                                ? `Sak opprettet med saksnummer ${saksnummer}. Omdirigerer...`
                                : `Sak opprettet med saksnummer ${saksnummer}.`}
                        </LocalAlert.Title>
                    </LocalAlert.Header>
                </LocalAlert>
            ) : modal ? null : (
                <OpprettSakSideknapper
                    isLoading={isLoading}
                    onVelg={velgHandling}
                    onAvbryt={onAvbryt}
                    harOnOpprettet={Boolean(onOpprettet)}
                />
            )}
        </VStack>
    );
}
