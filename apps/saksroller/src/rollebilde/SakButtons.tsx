import { FloppydiskIcon } from "@navikt/aksel-icons";
import { Button, HStack, InlineMessage, LocalAlert } from "@navikt/ds-react";
import { type RefObject, useEffect, useRef, useState } from "react";

import { gåTilBisys } from "../felles/bisys-lenker";

type Lagrehandling = "nySoknad" | "gaaTilSak" | "bliVaerende";

export type SakButtonsProps = {
    saksnummer: string;
    onSubmit: () => Promise<string>;
    onRefetch: () => Promise<unknown>;
    feilmelding?: string | null;
    valideringsFeil?: string | null;
    krevBekreftelse: () => boolean;
    harEndringer: boolean;
    harÅpneRedigeringer: boolean;
    lasterRelasjoner?: boolean;
    suksessmelding?: string | null;
    statusRef?: RefObject<HTMLDivElement | null>;
    statusResetKey: number;
};

function useSakLagring({
    saksnummer,
    onSubmit,
    onRefetch,
    krevBekreftelse,
    harEndringer,
    harÅpneRedigeringer,
    lasterRelasjoner,
    statusResetKey,
}: Pick<
    SakButtonsProps,
    | "saksnummer"
    | "onSubmit"
    | "onRefetch"
    | "krevBekreftelse"
    | "harEndringer"
    | "harÅpneRedigeringer"
    | "lasterRelasjoner"
    | "statusResetKey"
>) {
    const [sistForsøktUtenEndringer, settSistForsøktUtenEndringer] = useState<number | null>(null);
    const [avvistForsøk, settAvvistForsøk] = useState<{
        statusResetKey: number;
        nummer: number;
        åpenRedigering: boolean;
    } | null>(null);
    const [lagrer, setLagrer] = useState(false);
    const visAvvistForsøk = (åpenRedigering = false) =>
        settAvvistForsøk((forrige) => ({ statusResetKey, nummer: (forrige?.nummer ?? 0) + 1, åpenRedigering }));

    const lagrehandlinger: Record<Lagrehandling, () => Promise<void>> = {
        nySoknad: async () => gåTilBisys("soknad", await onSubmit()),
        gaaTilSak: async () => gåTilBisys("sak", await onSubmit()),
        bliVaerende: async () => {
            await onSubmit();
            await onRefetch();
        },
    };

    const lagre = async (handling: Lagrehandling) => {
        if (lagrer || lasterRelasjoner) return;
        setLagrer(true);
        try {
            await lagrehandlinger[handling]();
            settAvvistForsøk(null);
        } catch {
            visAvvistForsøk();
            return;
        } finally {
            setLagrer(false);
        }
    };

    const velgLagrehandling = (handling: Lagrehandling) => {
        if (lagrer || lasterRelasjoner) return;
        if (harÅpneRedigeringer && handling !== "bliVaerende") {
            visAvvistForsøk(true);
            return;
        }
        if (!harEndringer) {
            if (handling === "nySoknad") return gåTilBisys("soknad", saksnummer);
            if (handling === "gaaTilSak") return gåTilBisys("sak", saksnummer);
            settSistForsøktUtenEndringer(statusResetKey);
        } else if (krevBekreftelse()) {
            void lagre(handling);
        } else {
            visAvvistForsøk();
        }
    };

    return {
        lagrer,
        ingenEndringer: !harEndringer && sistForsøktUtenEndringer === statusResetKey,
        avvistForsøk: avvistForsøk?.statusResetKey === statusResetKey ? avvistForsøk.nummer : 0,
        åpenRedigering: avvistForsøk?.statusResetKey === statusResetKey && avvistForsøk.åpenRedigering,
        velgLagrehandling,
    };
}

export default function SakButtons({
    saksnummer,
    onSubmit,
    onRefetch,
    feilmelding,
    valideringsFeil,
    krevBekreftelse,
    harEndringer,
    harÅpneRedigeringer,
    lasterRelasjoner,
    suksessmelding,
    statusRef,
    statusResetKey,
}: SakButtonsProps) {
    const { lagrer, ingenEndringer, avvistForsøk, åpenRedigering, velgLagrehandling } = useSakLagring({
        saksnummer,
        onSubmit,
        onRefetch,
        krevBekreftelse,
        harEndringer,
        harÅpneRedigeringer,
        lasterRelasjoner,
        statusResetKey,
    });

    return (
        <>
            <Statusmeldinger
                suksessmelding={suksessmelding}
                visIngenEndringer={ingenEndringer}
                feilmelding={feilmelding}
                valideringsFeil={valideringsFeil}
                statusRef={statusRef}
                avvistForsøk={avvistForsøk}
                åpenRedigering={åpenRedigering}
            />

            <HStack justify="end" gap="space-8">
                <Button
                    type="button"
                    variant="tertiary"
                    size="xsmall"
                    title="Lagre og gå til ny søknad skjermbildet"
                    icon={<FloppydiskIcon title="lagre" fontSize="1.5rem" />}
                    disabled={lasterRelasjoner || lagrer}
                    onClick={() => velgLagrehandling("nySoknad")}
                >
                    Lagre og ny søknad
                </Button>
                <Button
                    type="button"
                    variant="tertiary"
                    size="xsmall"
                    title="Lagre og gå tilbake til sak"
                    icon={<FloppydiskIcon title="lagre" fontSize="1.5rem" />}
                    disabled={lasterRelasjoner || lagrer}
                    onClick={() => velgLagrehandling("gaaTilSak")}
                >
                    Lagre og gå til sak
                </Button>
                <Button
                    type="button"
                    size="xsmall"
                    icon={<FloppydiskIcon title="lagre" fontSize="1.5rem" />}
                    disabled={lasterRelasjoner || lagrer}
                    onClick={() => velgLagrehandling("bliVaerende")}
                >
                    Lagre
                </Button>
            </HStack>
        </>
    );
}

function Statusmeldinger({
    suksessmelding,
    visIngenEndringer,
    feilmelding,
    valideringsFeil,
    statusRef,
    avvistForsøk,
    åpenRedigering,
}: {
    suksessmelding?: string | null;
    visIngenEndringer: boolean;
    feilmelding?: string | null;
    valideringsFeil?: string | null;
    statusRef?: RefObject<HTMLDivElement | null>;
    avvistForsøk: number;
    åpenRedigering: boolean;
}) {
    const feilRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (avvistForsøk) {
            feilRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
            feilRef.current?.focus();
        }
    }, [avvistForsøk]);

    return (
        <>
            {suksessmelding && (
                <div ref={statusRef} tabIndex={-1}>
                    <LocalAlert status="success">
                        <LocalAlert.Header>
                            <LocalAlert.Title>{suksessmelding}</LocalAlert.Title>
                        </LocalAlert.Header>
                    </LocalAlert>
                </div>
            )}
            {visIngenEndringer && <InlineMessage status="info">Ingen endringer å lagre.</InlineMessage>}
            {feilmelding && (
                <LocalAlert status="error">
                    <LocalAlert.Header>
                        <LocalAlert.Title>{feilmelding}</LocalAlert.Title>
                    </LocalAlert.Header>
                </LocalAlert>
            )}
            {valideringsFeil && (
                <LocalAlert status="error" as="div">
                    <LocalAlert.Header>
                        <LocalAlert.Title>{valideringsFeil}</LocalAlert.Title>
                    </LocalAlert.Header>
                </LocalAlert>
            )}
            {avvistForsøk > 0 && (
                <LocalAlert
                    status={åpenRedigering ? "warning" : "error"}
                    as="div"
                    ref={feilRef}
                    tabIndex={-1}
                    data-testid="lagringsfeil"
                >
                    <LocalAlert.Content>
                        {åpenRedigering
                            ? "Fullfør eller avbryt redigeringen før du går videre."
                            : "Saken kan ikke lagres. Se feilene over."}
                    </LocalAlert.Content>
                </LocalAlert>
            )}
        </>
    );
}
