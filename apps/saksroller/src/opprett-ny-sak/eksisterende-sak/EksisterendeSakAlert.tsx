import type { BidragssakDto } from "@bidrag/api/SakApi";
import { ExternalLinkIcon } from "@navikt/aksel-icons";
import { Alert, BodyShort, Heading, Link } from "@navikt/ds-react";
import { useEffect, useRef } from "react";
import { gåTilBisys } from "../../felles/bisys-lenker";

type Props = {
    eksisterendeSak: BidragssakDto;
    partISakenNavn: string;
    motpartNavn?: string;
    etterForsøk?: boolean;
};

export default function EksisterendeSakAlert({
    eksisterendeSak,
    partISakenNavn,
    motpartNavn,
    etterForsøk = false,
}: Props) {
    const alertRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (alertRef.current) {
            alertRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
            alertRef.current.focus();
        }
    }, []);

    return (
        <Alert variant="error" size="small" role="alert" ref={alertRef} tabIndex={-1} data-eksisterende-sak-varsel>
            <Heading level="3" size="xsmall" spacing>
                {etterForsøk ? "Saken kan ikke opprettes" : "Eksisterende sak funnet"}
            </Heading>
            <BodyShort size="small" spacing>
                Det finnes allerede en sak (saksnr:{" "}
                <Link
                    data-color="accent"
                    aria-label={`Åpne sak ${eksisterendeSak.saksnummer} i Bisys`}
                    href="#"
                    onClick={(e) => {
                        e.preventDefault();
                        gåTilBisys("sak", eksisterendeSak.saksnummer, true);
                    }}
                >
                    <span className="saksnr">{eksisterendeSak.saksnummer}</span> <ExternalLinkIcon aria-hidden />
                </Link>
                ) mellom <strong className="personnavn">{partISakenNavn}</strong> og{" "}
                <strong className="personnavn">{motpartNavn || "ukjent motpart"}</strong>. Du kan ikke opprette en ny
                sak med de samme personene som BP og BM. Åpne den eksisterende saken for å kontrollere rollene.
            </BodyShort>
            {eksisterendeSak.roller.some((rolle) => rolle.type === "BA") && (
                <BodyShort size="small">
                    Sjekken gjelder BP og BM, ikke om det valgte barnet allerede er registrert i saken.
                </BodyShort>
            )}
        </Alert>
    );
}
