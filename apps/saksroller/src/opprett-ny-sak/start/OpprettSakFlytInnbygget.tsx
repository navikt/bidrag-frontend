import { beregnAlderForPerson } from "@bidrag/utils/personUtils";
import { InlineMessage, VStack } from "@navikt/ds-react";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
    hentForeldreinformasjonForBarnQueryOptions,
    useHentPersonMotpartBarnRelasjon,
    useInngangsperson,
} from "../../api/person.api";
import LasterSkeleton from "../skjema/LasterSkeleton";
import OpprettSakSkjema from "../skjema/OpprettSakSkjema";
import type { PartRolle } from "../skjema/opprett-sak-schema";
import { tilPartRolle } from "./inngang";
import ModalRolleVelger from "./ModalRolleVelger";
import type { NyOpprettSakFlytProps } from "./opprettSakModalContext";

/**
 * Flyten slik behandling og dokument viser den i en modal. Saken er alltid barnebidrag, og
 * personen modalen åpnes for kan ikke byttes. Uten kjent rolle velger saksbehandleren rollen
 * for denne personen først. Det er ikke mulig å søke opp en annen person.
 */
export default function OpprettSakFlytInnbygget(props: NyOpprettSakFlytProps) {
    const { ident, rolle, initialForelder } = props;
    return (
        <OpprettSakForPerson
            key={[ident, rolle, initialForelder?.ident, initialForelder?.rolle].join(":")}
            {...props}
        />
    );
}

function OpprettSakForPerson({
    ident,
    rolle,
    initialForelder,
    eierfogd,
    onOpprettet,
    onAvbryt,
}: NyOpprettSakFlytProps) {
    const { person, error } = useInngangsperson(ident);
    const [valgtRolle, setValgtRolle] = useState<PartRolle | null>(null);
    const inngang = useMemo(
        () => ({ ident, rolle, initialForelder, eierfogd }),
        [ident, rolle, initialForelder, eierfogd],
    );
    const startrolle = (person ? tilPartRolle(rolle, beregnAlderForPerson(person)) : null) ?? valgtRolle;
    const { venterPåForelder, forelder } = useMedsendtForelder(ident, initialForelder, startrolle);
    const start = useMemo(
        () =>
            person && startrolle && !venterPåForelder
                ? {
                      person,
                      rolle: startrolle,
                      sakstype: "BARNEBIDRAG" as const,
                      medsendtForelder:
                          initialForelder && forelder ? { person: forelder, rolle: initialForelder.rolle } : undefined,
                  }
                : null,
        [person, startrolle, initialForelder, forelder, venterPåForelder],
    );

    if (error) {
        return (
            <InlineMessage status="error" size="small">
                Kunne ikke hente personen saken skal opprettes for. Lukk vinduet og prøv igjen.
            </InlineMessage>
        );
    }
    if (!person || venterPåForelder) return <LasterSkeleton tekst="Henter person..." />;

    return (
        <VStack gap="space-24">
            {start ? (
                <OpprettSakSkjema
                    start={start}
                    låstIdent={ident}
                    inngang={inngang}
                    onOpprettet={onOpprettet}
                    onAvbryt={onAvbryt}
                />
            ) : (
                <ModalRolleVelger person={person} onVelg={setValgtRolle} />
            )}
        </VStack>
    );
}

function useMedsendtForelder(
    ident: string,
    initialForelder: NyOpprettSakFlytProps["initialForelder"],
    startrolle: PartRolle | null | undefined,
) {
    const erBarn = startrolle === "barn_under_18" || startrolle === "barn_over_18";
    const hentForeldre = !!initialForelder && erBarn;
    const hentMotparter = !!initialForelder && !!startrolle && !erBarn;
    const foreldre = useQuery({
        ...hentForeldreinformasjonForBarnQueryOptions(hentForeldre ? { ident } : null),
        enabled: hentForeldre,
    });
    const familie = useHentPersonMotpartBarnRelasjon(hentMotparter ? { ident } : null);
    const kandidater = erBarn
        ? foreldre.data
        : familie.data?.personensMotpartBarnRelasjon?.flatMap((relasjon) =>
              relasjon.motpart ? [relasjon.motpart] : [],
          );
    return {
        venterPåForelder: (hentForeldre && !foreldre.isFetched) || (hentMotparter && !familie.isFetched),
        forelder: kandidater?.find((kandidat) => kandidat.ident === initialForelder?.ident),
    };
}
