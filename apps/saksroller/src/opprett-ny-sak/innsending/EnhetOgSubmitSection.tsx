import { InlineMessage, VStack } from "@navikt/ds-react";
import { useInnsendingsvisning } from "../skjema/Innsendingsvisning";
import { useOpprettSakStart } from "../skjema/OpprettSakStartContext";
import EnhetInfoAlert from "./EnhetInfoAlert";
import KanIkkeOppretteSakAlert from "./KanIkkeOppretteSakAlert";
import SubmitButtons from "./SubmitButtons";

export interface EnhetOgSubmitSectionProps {
    enhet: string | null;
    enhetNavn: string | null;
    isLoadingEnhet: boolean;
    enhetError: Error | null;
    blocked: boolean;
    isLoading?: boolean;
    submitError: Error | null;
    saksnummer: string | null;
    harEksisterendeSak?: boolean;
    manglerTilgangUtenBm?: boolean;
}

/**
 * Kombinert seksjon for enhetinformasjon og submit-knapper.
 * Brukes på slutten av alle opprett-sak flow for konsistent visning.
 */
export default function EnhetOgSubmitSection({
    enhet,
    enhetNavn,
    isLoadingEnhet,
    enhetError,
    blocked,
    isLoading,
    submitError,
    saksnummer,
    harEksisterendeSak,
    manglerTilgangUtenBm = false,
}: EnhetOgSubmitSectionProps) {
    const eierfogd = useOpprettSakStart().inngang?.eierfogd;
    const { visBareFeil } = useInnsendingsvisning();
    const avvikerFraEierfogd = !isLoadingEnhet && !!enhet && !!eierfogd && enhet !== eierfogd;

    return (
        <VStack gap="space-12">
            {!visBareFeil && manglerTilgangUtenBm && <KanIkkeOppretteSakAlert />}
            {!visBareFeil && (
                <EnhetInfoAlert enhet={enhet} enhetNavn={enhetNavn} isLoading={isLoadingEnhet} error={enhetError} />
            )}
            {!visBareFeil && avvikerFraEierfogd && (
                <InlineMessage status="warning" size="small">
                    Arbeidsfordelingen gir en annen enhet enn {eierfogd}. Saken sendes til enheten over.
                </InlineMessage>
            )}

            <SubmitButtons
                blocked={blocked}
                isLoading={isLoading}
                error={submitError}
                saksnummer={saksnummer}
                harEksisterendeSak={harEksisterendeSak}
            />
        </VStack>
    );
}
