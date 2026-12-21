import type { BidragssakDto } from "@bidrag/api/SakApi";
import { MaskerSensitivInfo } from "@bidrag/common";
import { ExternalLinkIcon } from "@navikt/aksel-icons";
import { BodyShort, Link, LocalAlert, VStack } from "@navikt/ds-react";
import { Fragment, useEffect, useRef } from "react";
import { useLocation } from "react-router";
import { bisysSakUrl } from "../../felles/bisys-lenker";
import type { SakerUtenMotpart } from "./eksisterende-sak-utils";

export type EksisterendeSakStatusProps = {
    statusmelding: { type: "error" | "warning"; melding: string } | null;
    sakerUtenMotpart?: SakerUtenMotpart;
    eksisterendeSak: BidragssakDto | null;
    barnOppslagFeilet?: boolean;
    barnesaker: { barn: { ident: string; navn: string }; sak: BidragssakDto }[];
    partISakenNavn: string;
    motpartNavn?: string;
};

export default function EksisterendeSakStatus({
    statusmelding,
    sakerUtenMotpart,
    eksisterendeSak,
    barnOppslagFeilet,
    barnesaker,
    partISakenNavn,
    motpartNavn,
    autoFokus,
}: EksisterendeSakStatusProps & { autoFokus?: boolean }) {
    return (
        <>
            {statusmelding && (
                <LocalAlert as="div" size="small" status={statusmelding.type}>
                    <LocalAlert.Header>
                        <LocalAlert.Title>Kunne ikke kontrollere eksisterende saker</LocalAlert.Title>
                    </LocalAlert.Header>
                    <LocalAlert.Content>
                        <MaskerSensitivInfo>{statusmelding.melding}</MaskerSensitivInfo>
                    </LocalAlert.Content>
                </LocalAlert>
            )}
            {sakerUtenMotpart && (
                <LocalAlert as="div" size="small" status="warning">
                    <LocalAlert.Header>
                        <LocalAlert.Title>Kontroll av eksisterende sak</LocalAlert.Title>
                    </LocalAlert.Header>
                    <LocalAlert.Content>
                        <MaskerSensitivInfo>
                            Det finnes allerede {sakerUtenMotpart.saker.length === 1 ? "sak" : "sakene"}{" "}
                            {sakerUtenMotpart.saker.map((sak, indeks) => (
                                <Fragment key={sak.saksnummer}>
                                    {indeks > 0 && ", "}
                                    {sak.begrensetTilgang ? sak.saksnummer : <SaksnummerLenke eksisterendeSak={sak} />}
                                </Fragment>
                            ))}{" "}
                            hvor {partISakenNavn} er registrert som {sakerUtenMotpart.partRolle} uten motpart. Vurder om
                            denne nye saken skal opprettes.
                        </MaskerSensitivInfo>
                    </LocalAlert.Content>
                </LocalAlert>
            )}
            {barnOppslagFeilet && (
                <LocalAlert as="div" size="small" status="warning">
                    <LocalAlert.Header>
                        <LocalAlert.Title>
                            Kunne ikke kontrollere eksisterende saker for alle valgte barn.
                        </LocalAlert.Title>
                    </LocalAlert.Header>
                </LocalAlert>
            )}
            {eksisterendeSak && (
                <EksisterendeSakAlert
                    eksisterendeSak={eksisterendeSak}
                    partISakenNavn={partISakenNavn}
                    motpartNavn={motpartNavn}
                    autoFokus={autoFokus}
                />
            )}
            {barnesaker.length > 0 && <BarnFinnesISakAlert barnesaker={barnesaker} />}
        </>
    );
}

function EksisterendeSakAlert({
    eksisterendeSak,
    partISakenNavn,
    motpartNavn,
    autoFokus = true,
}: {
    eksisterendeSak: BidragssakDto;
    partISakenNavn: string;
    motpartNavn?: string;
    autoFokus?: boolean;
}) {
    const alertRef = useRef<HTMLDivElement>(null);
    const fokuserVedMontering = useRef(autoFokus);

    useEffect(() => {
        if (fokuserVedMontering.current) {
            alertRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
            alertRef.current?.focus();
        }
    }, []);

    return (
        <LocalAlert status="error" size="small" as="div" ref={alertRef} tabIndex={-1}>
            <LocalAlert.Header>
                <LocalAlert.Title>Eksisterende sak funnet</LocalAlert.Title>
            </LocalAlert.Header>
            <LocalAlert.Content>
                <BodyShort size="small">
                    Det finnes allerede en sak (saksnr: <SaksnummerLenke eksisterendeSak={eksisterendeSak} />) mellom{" "}
                    <strong className="personnavn">{partISakenNavn}</strong> og{" "}
                    <strong className="personnavn">{motpartNavn || "ukjent motpart"}</strong>. Du kan ikke opprette en
                    ny sak med de samme personene som BP og BM. Åpne den eksisterende saken for å kontrollere rollene.
                </BodyShort>
            </LocalAlert.Content>
        </LocalAlert>
    );
}

function BarnFinnesISakAlert({ barnesaker }: Pick<EksisterendeSakStatusProps, "barnesaker">) {
    const sakerPerBarn = new Map<string, { navn: string; saker: BidragssakDto[] }>();
    for (const { barn, sak } of barnesaker) {
        const gruppe = sakerPerBarn.get(barn.ident);
        if (gruppe) {
            gruppe.saker.push(sak);
        } else {
            sakerPerBarn.set(barn.ident, { navn: barn.navn, saker: [sak] });
        }
    }

    return (
        <LocalAlert status="warning" size="small" as="div">
            <LocalAlert.Header>
                <LocalAlert.Title>
                    {barnesaker.length === 1 ? "Barnet finnes i en annen sak" : "Barn i eksisterende saker"}
                </LocalAlert.Title>
            </LocalAlert.Header>
            <LocalAlert.Content>
                <VStack gap="space-8">
                    {Array.from(sakerPerBarn, ([ident, { navn, saker }]) => (
                        <BodyShort size="small" key={ident}>
                            <strong className="personnavn">{navn}</strong>:{" "}
                            {saker.map((sak, indeks) => (
                                <Fragment key={sak.saksnummer}>
                                    {indeks > 0 && ", "}
                                    {sak.begrensetTilgang ? (
                                        <>
                                            <span className="saksnr">{sak.saksnummer}</span> (begrenset tilgang)
                                        </>
                                    ) : (
                                        <SaksnummerLenke eksisterendeSak={sak} />
                                    )}
                                </Fragment>
                            ))}
                        </BodyShort>
                    ))}
                    {barnesaker.some(({ sak }) => !sak.begrensetTilgang) && (
                        <BodyShort size="small">Kontroller rollene i sakene du har tilgang til.</BodyShort>
                    )}
                </VStack>
            </LocalAlert.Content>
        </LocalAlert>
    );
}

function SaksnummerLenke({ eksisterendeSak }: { eksisterendeSak: BidragssakDto }) {
    const { search } = useLocation();

    return (
        <Link
            data-color="accent"
            aria-label={`Åpne sak ${eksisterendeSak.saksnummer} i Bisys`}
            href={bisysSakUrl("sak", eksisterendeSak.saksnummer, search)}
            target="_blank"
            rel="noopener"
        >
            <span className="saksnr">{eksisterendeSak.saksnummer}</span>
            <ExternalLinkIcon aria-hidden />
        </Link>
    );
}
